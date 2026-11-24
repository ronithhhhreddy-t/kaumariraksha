// Siri / Shortcuts / Action Button (Ultra) / Smart Stack: "Start MOTHER SOS", "Start silent SOS",
// "Start Walk With Me". App Intents run in the app, so the deterministic SOS controller handles them.
import AppIntents

struct StartSOSIntent: AppIntent {
  static let title: LocalizedStringResource = "Start MOTHER SOS"
  static let description = IntentDescription("Alerts your trusted contacts with your location.")
  static let openAppWhenRun = true
  @MainActor func perform() async throws -> some IntentResult { SosController.shared.start(source: "siri"); return .result() }
}
struct StartSilentSOSIntent: AppIntent {
  static let title: LocalizedStringResource = "Start silent SOS"
  static let openAppWhenRun = false
  @MainActor func perform() async throws -> some IntentResult { SosController.shared.start(source: "siri", silent: true); return .result() }
}
struct StartWalkIntent: AppIntent {
  static let title: LocalizedStringResource = "Start Walk With Me"
  static let openAppWhenRun = true
  @MainActor func perform() async throws -> some IntentResult { await HealthSession.shared.start(); return .result() }
}

struct MotherShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(intent: StartSOSIntent(), phrases: ["Start \(.applicationName) SOS", "\(.applicationName) help"], shortTitle: "SOS", systemImageName: "sos")
    AppShortcut(intent: StartSilentSOSIntent(), phrases: ["Silent \(.applicationName) SOS"], shortTitle: "Silent SOS", systemImageName: "bell.slash")
    AppShortcut(intent: StartWalkIntent(), phrases: ["Start \(.applicationName) walk"], shortTitle: "Walk With Me", systemImageName: "figure.walk")
  }
}
