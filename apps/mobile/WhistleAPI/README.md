# WhistleAPI · INFRA-006-F0

Dependency-free Swift package for the local synthetic mock only. Requires Swift 5.9+,
iOS 16+ or macOS 13+. From the repository root run

```sh
cd apps/mobile/WhistleAPI
swift test
```

Tests inject in-memory responses and require no server. To exercise the default
transport, run the [PR #1 mock](https://github.com/project-whistle/whistle/tree/0d58dae825b8f0ed3130dd677ffecbbf2cbde95f/server)
in a separate checkout following its README. Supply a short-lived synthetic token
from that checkout's fixture issuer. Never use real credentials or locations.

```swift
import WhistleAPI

func readFixture(token: String) async throws -> (Health, Account, ActiveEvent?) {
    let client = WhistleClient() // 127.0.0.1:8786
    let health = try await client.health()
    let account = try await client.me(token: token)
    let event = try await client.activeEvent(token: token)
    return (health, account, event)
}
```

Only the port is configurable. The built-in ephemeral URLSession refuses redirects,
disables cache, cookies and credential storage, and sends no bearer on health.
For tests pass `WhistleClient(port: 9876, transport: stub)` where `stub` is a
`@Sendable (URLRequest) async throws -> (Data, URLResponse)` closure.
An injected closure receives the authorization header and replaces all session
safeguards. Use a trusted in-memory stub. Never forward requests or log credentials,
bodies or coordinates. Keep event data in memory only and discard it on loss of access.

## Contract and limits

- [API 0.1](https://github.com/colliexiao-cmyk/global-infra/blob/main/INFRA-006/API.md)
  with owner fields from unmerged backend commit `0d58dae825b8f0ed3130dd677ffecbbf2cbde95f`.
  No backend dependency at build time. Timestamps retain the mock's ISO strings.
- Only explicit `data: null` on active means no event. An event with unavailable
  location is still active. Invalid success payloads throw `APIError.invalidData`.
- Non-200 responses preserve status, optional decoded error and raw Retry-After
  even if the error body is malformed. Network errors carry a URL error code.
  Cancellation throws CancellationError. No refresh, retry, polling or logging.
- No UI, writes, real authentication, delivery, location acquisition or deployment.

## Verification

2026-12-30, Apple Swift 6.4.4 on arm64 macOS. XCTest passed 13/13 with zero
failures. Library sources passed iOS 16 arm64 SDK type checking. A separate
loopback smoke run against the pinned mock passed health, me, active with
synthetic location, no active event and 401. A local 302 test recorded zero
requests at the redirect target. No simulator or device runtime tests.
