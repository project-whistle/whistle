import Foundation

public struct ServerError: Decodable, Sendable, Equatable {
    public struct Detail: Decodable, Sendable, Equatable {
        public let code: String
        public let retryable: Bool
        public let messageKey: String
    }

    public let error: Detail
    public let traceId: String
}

public enum APIError: Error, Equatable {
    case invalidToken
    case network(URLError.Code)
    case invalidResponse
    case http(status: Int, failure: ServerError?, retryAfter: String?)
    case invalidData
}

public struct WhistleClient: Sendable {
    public typealias Transport = @Sendable (URLRequest) async throws -> (Data, URLResponse)
    private let base: URL
    private let send: Transport

    public init(port: UInt16 = 8786, transport: Transport? = nil) {
        base = URL(string: "http://127.0.0.1:\(port)/v1")!
        if let transport {
            send = transport
        } else {
            let config = URLSessionConfiguration.ephemeral
            config.urlCache = nil
            config.httpCookieStorage = nil
            config.urlCredentialStorage = nil
            config.connectionProxyDictionary = [:]
            let session = URLSession(configuration: config)
            send = { try await session.data(for: $0, delegate: NoRedirect()) }
        }
    }

    public func health() async throws -> Health {
        let result: Health = try await get("health")
        guard result.status == "ok", result.apiVersion == "0.1", result.environment == "mock"
        else { throw APIError.invalidData }
        return result
    }

    public func me(token: String) async throws -> Account {
        let account: Account = try await get("me", token: token)
        guard (0.5...5).contains(account.settings.friendRadiusMi), account.settings.version > 0
        else { throw APIError.invalidData }
        return account
    }

    public func activeEvent(token: String) async throws -> ActiveEvent? {
        try await get("events/active", token: token)
    }

    private func get<Value: Decodable>(_ path: String, token: String? = nil) async throws -> Value {
        try Task.checkCancellation()
        var request = URLRequest(url: base.appendingPathComponent(path))
        request.httpMethod = "GET"
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue("no-store", forHTTPHeaderField: "Cache-Control")
        if let token {
            guard !token.isEmpty, token.utf8.allSatisfy({ (33...126).contains($0) })
            else { throw APIError.invalidToken }
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }

        let result: (Data, URLResponse)
        do {
            result = try await send(request)
        } catch {
            let code = (error as? URLError)?.code
            if Task.isCancelled || error is CancellationError || code == .cancelled {
                throw CancellationError()
            }
            throw APIError.network(code ?? .unknown)
        }
        try Task.checkCancellation()
        guard let response = result.1 as? HTTPURLResponse else { throw APIError.invalidResponse }
        let decoder = JSONDecoder()
        decoder.keyDecodingStrategy = .convertFromSnakeCase
        guard response.statusCode == 200 else {
            throw APIError.http(
                status: response.statusCode,
                failure: try? decoder.decode(ServerError.self, from: result.0),
                retryAfter: response.value(forHTTPHeaderField: "Retry-After")
            )
        }
        do {
            return try decoder.decode(Envelope<Value>.self, from: result.0).data
        } catch {
            throw APIError.invalidData
        }
    }
}

// Generic data keeps the key mandatory even when Value itself permits null.
private struct Envelope<Value: Decodable>: Decodable {
    let data: Value
}

final class NoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(
        _ session: URLSession, task: URLSessionTask,
        willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
        completionHandler: @escaping @Sendable (URLRequest?) -> Void
    ) {
        completionHandler(nil)
    }
}
