// LadderTimer + IncidentLog — escalation schedule (contact 1 → 2 → … → 112) and the watch's own local
// incident log, used when the phone is unreachable. Mirrors packages/core/src/ladder.ts.
import Foundation

public struct LadderContact: Codable, Equatable { public var name: String; public var phone: String; public init(name: String, phone: String) { self.name = name; self.phone = phone } }
public struct LadderState: Codable, Equatable { public var index = 0; public var startedAt: Double; public var lastStepAt: Double; public var ackBy: String? = nil }

public enum LadderTimer {
  public static func start(_ now: Double) -> LadderState { LadderState(startedAt: now, lastStepAt: now) }
  public static func tick(_ s: LadderState, contacts: [LadderContact], now: Double, interval: Double) -> LadderState {
    if s.ackBy != nil || s.index >= contacts.count || now - s.lastStepAt < interval { return s }
    var n = s; n.index += 1; n.lastStepAt = now; return n
  }
  public static func schedule(_ contacts: [LadderContact], startedAt: Double, interval: Double, emergency: String = "112") -> [(at: Double, name: String)] {
    (0...contacts.count).map { i in (startedAt + Double(i) * interval, i < contacts.count ? contacts[i].name : emergency) }
  }
}

/// Append-only local log shown on the active-SOS screen and sent to the phone later
/// ("phone unreachable since 21:44", "heart-rate samples stopped at 21:46").
public struct IncidentNote: Codable, Identifiable, Equatable { public var id = UUID(); public var t: Date; public var text: String; public var kind: String }
public final class IncidentLog {
  public private(set) var notes: [IncidentNote] = []
  private let url: URL?
  public init(fileName: String? = "incident-log.json") {
    url = fileName.flatMap { FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first?.appendingPathComponent($0) }
    if let url, let d = try? Data(contentsOf: url), let n = try? JSONDecoder().decode([IncidentNote].self, from: d) { notes = n }
  }
  public func add(_ text: String, kind: String = "info", at: Date = Date()) {
    notes.append(IncidentNote(t: at, text: text, kind: kind))
    if notes.count > 300 { notes.removeFirst(notes.count - 300) }
    if let url, let d = try? JSONEncoder().encode(notes) { try? d.write(to: url, options: [.atomic, .completeFileProtection]) }
  }
  public func clear() { notes.removeAll(); if let url { try? FileManager.default.removeItem(at: url) } }
}
