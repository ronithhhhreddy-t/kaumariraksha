// SosMessageBuilder — same GSM-7, single-SMS (≤ 160 chars) text as packages/core/src/sms.ts, so a message
// built on the watch (e.g. for the backend when the phone is gone) is identical to the phone's.
import Foundation

public struct SosFix: Codable, Equatable { public var lat: Double; public var lng: Double; public var acc: Double?; public init(lat: Double, lng: Double, acc: Double? = nil) { self.lat = lat; self.lng = lng; self.acc = acc } }

public enum SosMessageBuilder {
  static let gsmBasic = "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà"
  static let gsmExt = "^{}\\[~]|€\u{0C}"

  public static func isGsm7(_ s: String) -> Bool { s.allSatisfy { gsmBasic.contains($0) || gsmExt.contains($0) } }
  public static func gsm7Length(_ s: String) -> Int { s.reduce(0) { $0 + (gsmExt.contains($1) ? 2 : 1) } }
  public static func segments(_ s: String) -> (encoding: String, segments: Int) {
    if isGsm7(s) { let u = gsm7Length(s); return ("GSM-7", u <= 160 ? 1 : Int(ceil(Double(u) / 153))) }
    let u = s.unicodeScalars.reduce(0) { $0 + ($1.value > 0xFFFF ? 2 : 1) }
    return ("UCS-2", u <= 70 ? 1 : Int(ceil(Double(u) / 67)))
  }

  /// Same as the TS version: decompose, keep only [A-Za-z0-9 .'-] (accents and Indic letters drop out).
  public static func asciiName(_ name: String) -> String {
    let allowed = CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .'-")
    let kept = name.decomposedStringWithCompatibilityMapping.unicodeScalars.filter { allowed.contains($0) }
    let s = String(String.UnicodeScalarView(kept)).trimmingCharacters(in: .whitespaces)
    return s.isEmpty ? "MOTHER001 user" : s
  }

  static func f5(_ v: Double) -> String { String(format: "%.5f", v) }
  static func f4(_ v: Double) -> String { String(format: "%.4f", v) }

  public static func build(name: String, fix: SosFix?, battery: Double?, hour: Int, minute: Int, kind: IncidentKind = .safety, trackUrl: String? = nil, demo: Bool = false) -> String {
    let time = String(format: "%02d:%02d", hour, minute)
    let who = String(asciiName(name).prefix(24))
    let head = kind == .medical ? "MEDICAL SOS \(who): need ambulance." : "SOS \(who): need help."
    var parts = [head]
    if let fix { parts.append("\(f5(fix.lat)),\(f5(fix.lng))"); if let a = fix.acc { parts.append("acc\(Int(a.rounded()))m") } } else { parts.append("location unknown") }
    parts.append(time)
    if let b = battery { parts.append("bat\(Int((b * 100).rounded()))%") }
    let link = trackUrl ?? fix.map { "maps.google.com/?q=\(f4($0.lat)),\(f4($0.lng))" } ?? ""
    var msg = parts.joined(separator: " ")
    if demo { msg = "[DEMO] " + msg }
    let withLink = link.isEmpty ? msg : "\(msg) \(link)"
    if gsm7Length(withLink) <= 160 { return withLink }
    let short = [head, fix.map { "\(f5($0.lat)),\(f5($0.lng))" } ?? "", time].filter { !$0.isEmpty }.joined(separator: " ")
    let s2 = link.isEmpty ? short : "\(demo ? "[DEMO] " : "")\(short) \(link)"
    return String(s2.prefix(160))
  }
}
