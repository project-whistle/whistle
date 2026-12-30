import Foundation
import XCTest
@testable import WhistleAPI

private let event = """
{"data":{"id":"00000000-0000-4000-8000-000000000002","level":"need_help","status":"active",
"started_at":"2026-12-30T10:00:00.123Z","ended_at":null,"revision":2,"radius_mi":0.5,
"responder_count":1,"viewer":"owner","approx_location":{"cell_id":"g:22500:45000",
"lat":0.002,"lng":0.002,"precision_m":450},"exact_location":{"lat":0,"lng":0,
"accuracy_m":15,"captured_at":"2026-12-30T10:00:00Z"},"location_status":"fresh",
"responded":false,"notification_state":"queued","upload_state":"none",
"approach":[{"from":"NW","distance_mi":1.2,"count":1}]}}
"""

private actor Counter {
    private var count = 0
    func increment() { count += 1 }
    func total() -> Int { count }
}

final class ClientTests: XCTestCase {
    private func stub(_ body: String, status: Int = 200, headers: [String: String] = [:],
                      path: String = "events/active", calls: Counter? = nil) -> WhistleClient {
        WhistleClient(port: 9876) { request in
            await calls?.increment()
            XCTAssertEqual(request.url?.absoluteString, "http://127.0.0.1:9876/v1/\(path)")
            XCTAssertEqual(request.httpMethod, "GET")
            XCTAssertNil(request.httpBody)
            XCTAssertEqual(request.value(forHTTPHeaderField: "Accept"), "application/json")
            XCTAssertEqual(request.value(forHTTPHeaderField: "Cache-Control"), "no-store")
            XCTAssertEqual(request.value(forHTTPHeaderField: "Authorization"),
                           path == "health" ? nil : "Bearer synthetic")
            let response = HTTPURLResponse(url: request.url!, statusCode: status,
                                           httpVersion: nil, headerFields: headers)!
            return (Data(body.utf8), response)
        }
    }

    func testHealthWithoutCredentials() async throws {
        let client = stub(#"{"data":{"status":"ok","api_version":"0.1","environment":"mock"}}"#, path: "health")
        let health = try await client.health()
        XCTAssertEqual(health.apiVersion, "0.1")
    }

    func testAccount() async throws {
        let client = stub("""
        {"data":{"id":"00000000-0000-4000-8000-000000000001","phone_verified":false,
        "policy_version":"mock-0.1","settings":{"locale":"en","receive_alerts":true,
        "mode":"B","friend_radius_mi":5,"silent":false,"has_disarm":true,"has_decoy":true,"version":1}}}
        """, path: "me")
        let account = try await client.me(token: "synthetic")
        XCTAssertEqual(account.settings.mode, .B)
        XCTAssertTrue(account.settings.hasDisarm)
        XCTAssertFalse(account.phoneVerified)
        XCTAssertEqual(account.policyVersion, "mock-0.1")
    }

    func testActiveOwner() async throws {
        let value = try await stub(event).activeEvent(token: "synthetic")
        let active = try XCTUnwrap(value)
        XCTAssertEqual(active.level, .needHelp)
        XCTAssertEqual(active.approach.first?.from, .NW)
        XCTAssertEqual(active.approxLocation?.precisionM, 450)
        XCTAssertEqual(active.exactLocation?.accuracyM, 15)
        XCTAssertEqual(active.notificationState, .queued)
        XCTAssertNil(active.endedAt)
    }

    func testActiveWithoutLocation() async throws {
        let body = """
        {"data":{"id":"00000000-0000-4000-8000-000000000002","level":"help_now","status":"active",
        "started_at":"2026-12-30T10:00:00.123Z","ended_at":null,"revision":1,"radius_mi":null,
        "responder_count":0,"viewer":"owner","approx_location":null,"exact_location":null,
        "location_status":"unavailable","responded":false,"notification_state":"unconfirmed",
        "upload_state":"none","approach":[]}}
        """
        let value = try await stub(body).activeEvent(token: "synthetic")
        let active = try XCTUnwrap(value)
        XCTAssertEqual(active.locationStatus, .unavailable)
        XCTAssertNil(active.exactLocation)
        XCTAssertNil(active.radiusMi)
    }

    func testRedirectDelegateRejectsNewRequest() async throws {
        let url = URL(string: "http://127.0.0.1:8786/v1/me")!
        let response = HTTPURLResponse(url: url, statusCode: 302, httpVersion: nil, headerFields: nil)!
        let delegate = NoRedirect()
        let session = URLSession(configuration: .ephemeral)
        defer { session.invalidateAndCancel() }
        delegate.urlSession(
            session, task: session.dataTask(with: url),
            willPerformHTTPRedirection: response, newRequest: URLRequest(url: url)
        ) { decision in XCTAssertNil(decision) }
        XCTAssertTrue(delegate.responds(to: NSSelectorFromString(
            "URLSession:task:willPerformHTTPRedirection:newRequest:completionHandler:"
        )))
    }

    func testExplicitNull() async throws {
        let value = try await stub(#"{"data":null}"#).activeEvent(token: "synthetic")
        XCTAssertNil(value)
    }

    func testInvalidBodyOrProjection() async throws {
        let invalid = ["{", "{}", #"{"data":{}}"#,
                       event.replacingOccurrences(of: "owner", with: "friend"),
                       event.replacingOccurrences(of: "2026-12-30", with: "invalid"),
                       event.replacingOccurrences(of: #""lat":0,"#, with: #""lat":91,"#),
                       event.replacingOccurrences(of: #""ended_at":null,"#, with: "")]
        for body in invalid {
            do {
                _ = try await stub(body).activeEvent(token: "synthetic")
                XCTFail("Invalid event accepted")
            } catch let error as APIError { XCTAssertEqual(error, .invalidData) }
        }
    }

    func testHTTPFailuresDoNotRetry() async throws {
        for (status, code) in [(401, "AUTH_REQUIRED"), (429, "RATE_LIMITED"), (503, "STORAGE_UNAVAILABLE")] {
            let calls = Counter()
            let key = "error." + code.lowercased()
            let body = """
            {"error":{"code":"\(code)","retryable":\(status != 401),"message_key":"\(key)"},"trace_id":"trace"}
            """
            let headers = status == 429 ? ["retry-after": "60"] : [:]
            let client = stub(body, status: status, headers: headers, calls: calls)
            do {
                _ = try await client.activeEvent(token: "synthetic")
                XCTFail("HTTP failure accepted")
            } catch APIError.http(let actual, let failure, let retryAfter) {
                XCTAssertEqual(actual, status)
                XCTAssertEqual(failure?.traceId, "trace")
                XCTAssertEqual(failure?.error.code, code)
                XCTAssertEqual(failure?.error.messageKey, key)
                XCTAssertEqual(failure?.error.retryable, status != 401)
                XCTAssertEqual(retryAfter, headers["retry-after"])
            }
            let count = await calls.total()
            XCTAssertEqual(count, 1)
        }
    }

    func testMalformedHTTPFailurePreservesStatus() async throws {
        do {
            _ = try await stub("bad", status: 503).activeEvent(token: "synthetic")
            XCTFail()
        } catch let error as APIError {
            XCTAssertEqual(error, .http(status: 503, failure: nil, retryAfter: nil))
        }
    }

    func testInvalidCredentialsDoNotReachTransport() async throws {
        let client = WhistleClient { _ in XCTFail(); throw URLError(.unknown) }
        for token in ["", "a\r\nb", "a b"] {
            do {
                _ = try await client.me(token: token)
                XCTFail()
            } catch let error as APIError { XCTAssertEqual(error, .invalidToken) }
        }
    }

    func testNetworkFailure() async throws {
        let client = WhistleClient { _ in throw URLError(.timedOut) }
        do {
            _ = try await client.health()
            XCTFail()
        } catch let error as APIError { XCTAssertEqual(error, .network(.timedOut)) }
    }

    func testURLCancellation() async throws {
        let client = WhistleClient { _ in throw URLError(.cancelled) }
        do {
            _ = try await client.health()
            XCTFail()
        } catch is CancellationError {}
    }

    func testInFlightCancellation() async throws {
        let started = expectation(description: "transport started")
        let client = WhistleClient { _ in
            started.fulfill()
            try await Task.sleep(nanoseconds: 5_000_000_000)
            throw URLError(.timedOut)
        }
        let task = Task { try await client.health() }
        await fulfillment(of: [started], timeout: 2)
        task.cancel()
        do {
            _ = try await task.value
            XCTFail()
        } catch is CancellationError {}
    }
}
