// MOTHER:001 for Apple Watch — entry point. Vertical pages (turn the Digital Crown):
//   Home (hold-to-SOS)  →  Quick actions  →  Mother  →  Medical card  →  Settings mirror
// Full-screen covers take over for the countdown, an active SOS, a check-in or a fake call.
// A silent SOS shows NOTHING (no light, no sound); after the SOS PIN the watch shows "SOS cancelled" once
// and returns home while the incident continues in the background.
import SwiftUI
import WatchKit

@main
struct MotherWatchApp: App {
  @State private var model = AppModel.shared
  @WKApplicationDelegateAdaptor private var delegate: WatchDelegate

  var body: some Scene {
    WindowGroup {
      RootView().environment(model)
    }
  }
}

final class WatchDelegate: NSObject, WKApplicationDelegate {
  func applicationDidFinishLaunching() {
    PhoneLink.shared.activate()
    Notifications.register()
    FallMonitor.shared.start()
    TestHooks.run()
  }
}

struct RootView: View {
  @Environment(AppModel.self) private var model
  @State private var page = 0

  var body: some View {
    @Bindable var m = model
    NavigationStack {
      TabView(selection: $page) {
        Group {
          if let d = model.context.disguise, d != "none" { DiscreetFaceView() } else { HomeView() }
        }
        .tag(0)
        QuickActionsView().tag(1)
        MotherCardView().tag(2)
        MedicalCardView().tag(3)
        SettingsMirrorView().tag(4)
      }
      .tabViewStyle(.verticalPage)
    }
    .onOpenURL { url in if url.host == "sos" { page = 0 } } // complication → straight to the SOS ring
    .fullScreenCover(isPresented: Binding(get: { model.countdownEndsAt != nil }, set: { _ in })) { CountdownView().environment(model) }
    .fullScreenCover(isPresented: Binding(get: { model.showActive }, set: { if !$0 { model.hideActive = true } })) {
      ActiveSOSView().environment(model)
        .toolbar {
          if model.sos?.displayCancelled == true {
            ToolbarItem(placement: .confirmationAction) { Button(model.t("done")) { model.hideActive = true } }
          }
        }
    }
    .sheet(isPresented: Binding(get: { model.checkIn != nil && model.countdownEndsAt == nil }, set: { if !$0 { model.checkIn = nil } })) { CheckInView().environment(model) }
    .fullScreenCover(isPresented: $m.showFakeCall) { FakeCallView().environment(model) }
  }
}
