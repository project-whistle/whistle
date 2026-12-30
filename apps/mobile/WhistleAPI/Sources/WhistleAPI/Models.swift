import Foundation

public struct Health: Decodable, Sendable {
    public let status: String
    public let apiVersion: String
    public let environment: String
}

public struct Account: Decodable, Sendable {
    public let id: UUID
    public let settings: Settings
    public let phoneVerified: Bool
    public let policyVersion: String
}

public struct Settings: Decodable, Sendable {
    public enum Locale: String, Decodable, Sendable { case zh, en }
    public enum Mode: String, Decodable, Sendable { case A, B, AB }

    public let locale: Locale
    public let receiveAlerts: Bool
    public let mode: Mode
    public let friendRadiusMi: Double
    public let silent: Bool
    public let hasDisarm: Bool
    public let hasDecoy: Bool
    public let version: Int
}

public struct ApproxLocation: Decodable, Sendable {
    public let cellId: String
    public let lat: Double
    public let lng: Double
    public let precisionM: Double
}

public struct ExactLocation: Decodable, Sendable {
    public let lat: Double
    public let lng: Double
    public let accuracyM: Double
    public let capturedAt: String
}

public struct Approach: Decodable, Sendable {
    public enum Direction: String, Decodable, Sendable { case N, NE, E, SE, S, SW, W, NW }
    public let from: Direction
    public let distanceMi: Double
    public let count: Int
}

/// Only the active owner's projection returned by /events/active.
public struct ActiveEvent: Decodable, Sendable {
    public enum Level: String, Decodable, Sendable {
        case needHelp = "need_help", helpNow = "help_now"
    }
    public enum Status: String, Decodable, Sendable { case active }
    public enum Viewer: String, Decodable, Sendable { case owner }
    public enum LocationStatus: String, Decodable, Sendable { case fresh, stale, unavailable }
    public enum NotificationState: String, Decodable, Sendable {
        case queued, partial, accepted, unconfirmed
    }
    public enum UploadState: String, Decodable, Sendable {
        case none, pending, partial, verified, unavailable
    }

    public let id: UUID
    public let level: Level
    public let status: Status
    public let startedAt: String
    public let endedAt: String?
    public let revision: Int
    public let radiusMi: Double?
    public let responderCount: Int
    public let viewer: Viewer
    public let approxLocation: ApproxLocation?
    public let exactLocation: ExactLocation?
    public let locationStatus: LocationStatus
    public let responded: Bool
    public let notificationState: NotificationState
    public let uploadState: UploadState
    public let approach: [Approach]

    private enum CodingKeys: CodingKey {
        case id, level, status, startedAt, endedAt, revision, radiusMi, responderCount, viewer
        case approxLocation, exactLocation, locationStatus, responded, notificationState, uploadState, approach
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(UUID.self, forKey: .id)
        level = try c.decode(Level.self, forKey: .level)
        status = try c.decode(Status.self, forKey: .status)
        startedAt = try c.decode(String.self, forKey: .startedAt)
        endedAt = try c.decode(String?.self, forKey: .endedAt)
        revision = try c.decode(Int.self, forKey: .revision)
        radiusMi = try c.decode(Double?.self, forKey: .radiusMi)
        responderCount = try c.decode(Int.self, forKey: .responderCount)
        viewer = try c.decode(Viewer.self, forKey: .viewer)
        approxLocation = try c.decode(ApproxLocation?.self, forKey: .approxLocation)
        exactLocation = try c.decode(ExactLocation?.self, forKey: .exactLocation)
        locationStatus = try c.decode(LocationStatus.self, forKey: .locationStatus)
        responded = try c.decode(Bool.self, forKey: .responded)
        notificationState = try c.decode(NotificationState.self, forKey: .notificationState)
        uploadState = try c.decode(UploadState.self, forKey: .uploadState)
        approach = try c.decode([Approach].self, forKey: .approach)

        guard endedAt == nil, validTimestamp(startedAt), revision > 0, responderCount >= 0,
              radiusMi.map({ (0.5...5).contains($0) }) ?? true,
              approach.allSatisfy({ $0.count > 0 && (0...100).contains($0.distanceMi) }),
              (locationStatus == .fresh) == (exactLocation != nil),
              (exactLocation == nil) == (approxLocation == nil)
        else { throw APIError.invalidData }
        if let exactLocation, let approxLocation {
            guard (-90...90).contains(exactLocation.lat), (-180...180).contains(exactLocation.lng),
                  (-90...90).contains(approxLocation.lat), (-180...180).contains(approxLocation.lng),
                  exactLocation.accuracyM > 0, approxLocation.precisionM > 0,
                  !approxLocation.cellId.isEmpty, validTimestamp(exactLocation.capturedAt)
            else { throw APIError.invalidData }
        }
    }
}

private func validTimestamp(_ value: String) -> Bool {
    let formatter = ISO8601DateFormatter()
    if formatter.date(from: value) != nil { return true }
    formatter.formatOptions.insert(.withFractionalSeconds)
    return formatter.date(from: value) != nil
}
