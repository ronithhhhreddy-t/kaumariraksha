// PinVerifier — checks PINs against the SAME PBKDF2-SHA-256 records the phone and web app create
// ({salt, verifySalt, hash, iterations}, base64). The phone sends only these hash records to the watch
// (never the PIN). Throttling and the "SOS PIN never locks out" rule match packages/core/src/pins.ts.
import Foundation
import CommonCrypto

public struct PinRecord: Codable, Equatable {
  public var salt: String; public var verifySalt: String; public var hash: String; public var iterations: Int
  public init(salt: String, verifySalt: String, hash: String, iterations: Int) { self.salt = salt; self.verifySalt = verifySalt; self.hash = hash; self.iterations = iterations }
  enum CodingKeys: String, CodingKey { case salt, verifySalt, hash, iterations }
  public init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: CodingKeys.self)
    salt = try c.decode(String.self, forKey: .salt); verifySalt = try c.decode(String.self, forKey: .verifySalt); hash = try c.decode(String.self, forKey: .hash)
    // JavaScript numbers can arrive as 250000.0
    if let i = try? c.decode(Int.self, forKey: .iterations) { iterations = i } else { iterations = Int(try c.decode(Double.self, forKey: .iterations)) }
  }
}
public struct PinGuard: Codable, Equatable { public var fails: Int = 0; public var until: Double = 0; public init(fails: Int = 0, until: Double = 0) { self.fails = fails; self.until = until } }
public enum PinResult: String { case real, duress, wrong, locked, nopin }

public enum PinVerifier {
  public static let freeTries = 5
  public static let maxLockMs = 3_600_000.0

  public static func pbkdf2(_ password: String, salt: Data, iterations: Int, length: Int = 32) -> Data {
    var out = Data(count: length)
    let pw = Array(password.utf8).map { Int8(bitPattern: $0) }
    _ = out.withUnsafeMutableBytes { o in
      salt.withUnsafeBytes { s in
        CCKeyDerivationPBKDF(CCPBKDFAlgorithm(kCCPBKDF2), pw, pw.count, s.bindMemory(to: UInt8.self).baseAddress, salt.count,
                             CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256), UInt32(iterations), o.bindMemory(to: UInt8.self).baseAddress, length)
      }
    }
    return out
  }

  /// Constant-time comparison.
  static func equal(_ a: Data, _ b: Data) -> Bool {
    var diff = UInt8(truncatingIfNeeded: a.count ^ b.count)
    for i in 0..<max(a.count, b.count) { diff |= (i < a.count ? a[a.startIndex + i] : 0) ^ (i < b.count ? b[b.startIndex + i] : 0) }
    return diff == 0
  }

  public static func check(_ pin: String, _ rec: PinRecord?) -> Bool {
    guard let rec, !pin.isEmpty, let vs = Data(base64Encoded: rec.verifySalt), let want = Data(base64Encoded: rec.hash) else { return false }
    return equal(pbkdf2(pin, salt: vs, iterations: rec.iterations), want)
  }

  public static func lockedFor(_ g: PinGuard, now: Double) -> Double { max(0, g.until - now) }
  public static func recordFailure(_ g: PinGuard, now: Double) -> PinGuard {
    let fails = g.fails + 1
    let until = fails >= freeTries ? now + min(maxLockMs, 30_000 * pow(2, Double(fails - freeTries))) : 0
    return PinGuard(fails: fails, until: until)
  }

  /// Duress first and always (never locks out); during a lock-out the normal PIN is not even checked.
  public static func verify(_ pin: String, real: PinRecord?, duress: PinRecord?, guard g: PinGuard, now: Double) -> (PinResult, PinGuard) {
    guard let real else { return (.nopin, g) }
    let locked = lockedFor(g, now: now) > 0
    if let duress, check(pin, duress) { return (.duress, locked ? g : PinGuard()) }
    if locked { return (.locked, g) }
    if check(pin, real) { return (.real, PinGuard()) }
    return (.wrong, recordFailure(g, now: now))
  }
}
