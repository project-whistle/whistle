import CommonCrypto
import ExpoModulesCore

/// PBKDF2 with HMAC-SHA256 from the system's own library. Takes a fraction of a second on purpose.
public class SlowHashModule: Module {
  private static let rounds: UInt32 = 600_000

  public func definition() -> ModuleDefinition {
    Name("SlowHash")

    // Runs off the main thread.
    AsyncFunction("derive") { (secret: String, salt: String) -> String in
      let salt = Array(salt.utf8)
      var key = [UInt8](repeating: 0, count: 32)
      let status = CCKeyDerivationPBKDF(
        CCPBKDFAlgorithm(kCCPBKDF2), secret, secret.utf8.count, salt, salt.count,
        CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256), Self.rounds, &key, key.count)
      guard status == kCCSuccess else { throw SlowHashException() }
      return key.map { String(format: "%02x", $0) }.joined()
    }
  }
}

internal final class SlowHashException: Exception, @unchecked Sendable {
  override var reason: String { "The hash cannot be computed" }
}
