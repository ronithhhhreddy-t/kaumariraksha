// AppModel — everything the watch knows, in one observable object.
// Context comes from the iPhone (WCSession application context): language, contacts (names + order;
// numbers only if direct calling is on), PIN HASH records (never PINs), medical card, settings, demo flag.
// Stored on the watch with file protection; wiped when the phone says "erase" or the watch is unpaired.
import SwiftUI
import Observation

struct WatchContact: Codable, Identifiable, Equatable { var id: String { name }; var name: String; var relation: String?; var phone: String? }
struct MedicalCard: Codable, Equatable { var blood: String?; var conditions: String?; var allergies: String?; var medicines: String?; var pregnant: Bool?; var weeks: Int? }
struct WatchSettings: Codable, Equatable {
  var hapticOnly = false
  var siren = false
  var triggers: [String: Bool] = ["hold": true, "silent": true, "complication": true, "fall": true, "checkin": true, "walk": true, "kws": false]
  var sessionLimitH = 2.0
  var directCalling = false
  var complicationDetail = false
}
struct PhoneContext: Codable, Equatable {
  var name = "Sravani"
  var language = "en"
  var readiness = 0.0
  var contacts: [WatchContact] = []
  var disguise: String? = nil
  var demoMode = true
  var demoPhone = ""
  var pinReal: PinRecord? = nil
  var pinDuress: PinRecord? = nil
  var medical = MedicalCard()
  var settings = WatchSettings()
  var backendUrl: String? = nil
  var deviceToken: String? = nil
  var hrBaseline: Double? = nil
  var pregnancyWeek: Int? = nil
  var nextReminder: String? = nil
  /// a navigation / protected journey running on the phone (nil when none)
  var journey: WatchJourney? = nil
}
/// Glanceable journey from the phone's Safe Map: time left, arrival time, status. The destination name is sent only
/// when she allows details on the watch (settings.complicationDetail).
struct WatchJourney: Codable, Equatable { var dest: String?; var eta: String; var leftMin: Int; var status: String; var protected: Bool }

// Tolerant decoding — the context comes from another app version over the air: a missing or oddly typed
// field must never throw away the whole context (PIN records, contacts, language).
extension KeyedDecodingContainer {
  func lenient<T: Decodable>(_ k: Key, _ fallback: T) -> T { (try? decodeIfPresent(T.self, forKey: k)) ?? fallback }
  func number(_ k: Key) -> Double? { (try? decodeIfPresent(Double.self, forKey: k)) ?? (try? decodeIfPresent(Int.self, forKey: k)).map(Double.init) }
}
extension WatchSettings {
  enum K: String, CodingKey { case hapticOnly, siren, triggers, sessionLimitH, directCalling, complicationDetail }
  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: K.self)
    let d = WatchSettings()
    hapticOnly = c.lenient(.hapticOnly, d.hapticOnly); siren = c.lenient(.siren, d.siren); triggers = c.lenient(.triggers, d.triggers)
    sessionLimitH = c.number(.sessionLimitH) ?? d.sessionLimitH; directCalling = c.lenient(.directCalling, d.directCalling); complicationDetail = c.lenient(.complicationDetail, d.complicationDetail)
  }
}
extension PhoneContext {
  enum K: String, CodingKey { case name, language, readiness, contacts, disguise, demoMode, demoPhone, pinReal, pinDuress, medical, settings, backendUrl, deviceToken, hrBaseline, pregnancyWeek, nextReminder, journey }
  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: K.self)
    let d = PhoneContext()
    name = c.lenient(.name, d.name); language = c.lenient(.language, d.language); readiness = c.number(.readiness) ?? 0
    contacts = c.lenient(.contacts, d.contacts); disguise = c.lenient(.disguise, nil as String?); demoMode = c.lenient(.demoMode, true)
    demoPhone = c.lenient(.demoPhone, ""); pinReal = c.lenient(.pinReal, nil as PinRecord?); pinDuress = c.lenient(.pinDuress, nil as PinRecord?)
    medical = c.lenient(.medical, d.medical); settings = c.lenient(.settings, d.settings); backendUrl = c.lenient(.backendUrl, nil as String?)
    deviceToken = c.lenient(.deviceToken, nil as String?); hrBaseline = c.number(.hrBaseline); pregnancyWeek = c.number(.pregnancyWeek).map { Int($0) }
    nextReminder = c.lenient(.nextReminder, nil as String?)
    journey = c.lenient(.journey, nil as WatchJourney?)
  }
}

/// One step of the phone's SOS plan, shown as a timeline on the watch.
struct SosStep: Codable, Identifiable, Equatable { var id: String; var text: String; var state: String; var t: Double }
struct SosStatus: Codable, Equatable {
  var id: String
  var phase: String          // countdown | checkin | active | resolved | cancelled | dismissed
  var kind: String = "safety"
  var silent = false
  var displayCancelled = false
  var startedAt: Double
  var steps: [SosStep] = []
  var via: String = "phone"  // phone | server | queued | local
}

@Observable
final class AppModel {
  static let shared = AppModel()

  var context = PhoneContext() { didSet { persist() } }
  var phoneReachable = false
  var phoneActivated = false
  var sos: SosStatus? = nil
  var checkIn: (id: String, question: String, endsAt: Date)? = nil
  var countdownEndsAt: Date? = nil
  var pendingKind: IncidentKind = .safety
  var pinGuard = PinGuard()
  var showFakeCall = false
  /// set after the user dismisses the active-SOS (or fake "cancelled") screen; reset by a new SOS
  var hideActive = false
  var lastError: String? = nil
  let log = IncidentLog()
  var phoneLastSeen: Date? = nil

  var lang: String { context.language }
  func t(_ key: String, _ vars: [String: CustomStringConvertible] = [:]) -> String { L10n.t(key, lang, vars) }

  private let storeURL = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("context.json")

  private init() {
    if let d = try? Data(contentsOf: storeURL), let c = try? JSONDecoder().decode(PhoneContext.self, from: d) { context = c }
  }

  private func persist() {
    if let d = try? JSONEncoder().encode(context) { try? d.write(to: storeURL, options: [.atomic, .completeFileProtection]) }
    // Complications only get a status colour + readiness (no personal data on the wrist face).
    let shared = UserDefaults(suiteName: "group.in.mother001.app")
    shared?.set(context.readiness, forKey: "readiness")
    shared?.set(sosVisiblyActive, forKey: "sosActive")
    shared?.set(context.settings.complicationDetail ? context.nextReminder : nil, forKey: "nextReminder")
  }

  func eraseAll() {
    context = PhoneContext()
    sos = nil
    log.clear()
    try? FileManager.default.removeItem(at: storeURL)
  }

  /// "Protected · iPhone connected · Location 12 m"
  var statusLine: String {
    let phone = phoneReachable ? t("phoneConnected") : t("phoneUnreachable")
    return "\(t("protected")) · \(phone)"
  }
  /// Show the active-SOS screen? Never for a silent SOS (no visible change), once for a fake cancel.
  var showActive: Bool {
    guard let s = sos, s.phase == "active", !hideActive else { return false }
    return s.displayCancelled || !s.silent
  }
  /// Say "SOS active" on the face/complication only for a normal SOS: a silent SOS, or one "cancelled" with the
  /// duress PIN, must look like nothing is happening to whoever is holding her wrist.
  var sosVisiblyActive: Bool {
    guard let s = sos, s.phase == "active" else { return false }
    return !s.silent && !s.displayCancelled
  }
  var readinessColor: Color { context.readiness >= 0.8 ? Theme.success : context.readiness >= 0.5 ? Theme.warning : Theme.accent }
}
