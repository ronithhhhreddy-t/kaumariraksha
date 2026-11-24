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
    shared?.set(sos?.phase == "active", forKey: "sosActive")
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
  var readinessColor: Color { context.readiness >= 0.8 ? Theme.success : context.readiness >= 0.5 ? Theme.warning : Theme.accent }
}
