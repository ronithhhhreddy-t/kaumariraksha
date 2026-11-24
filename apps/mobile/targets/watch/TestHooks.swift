// Demo / test hook (demo mode only, like the phone's -motherDemoSeed). Launch arguments become UserDefaults:
//   xcrun simctl launch "<watch>" in.mother001.app.watchkitapp -motherWatchTest sos
//   … -motherWatchTest silent | medical      … -motherWatchCancelPin 9999 -motherWatchCancelAfter 15
// They call the SAME SosController code as the hold ring, so the WatchConnectivity path is exercised exactly;
// only the physical long-press is skipped. Used by docs/WATCH_CRITICAL_TESTS.md (the simulator tooling
// can't tap a watch). Every step is written to the system log (subsystem in.mother001.watch).
import Foundation
import os

let watchLog = Logger(subsystem: "in.mother001.watch", category: "sos")

enum TestHooks {
  static func waitReachable(_ seconds: Int, then: @escaping () -> Void) {
    if seconds <= 0 || PhoneLink.shared.reachable { watchLog.notice("test hook: phoneReachable=\(PhoneLink.shared.reachable)"); then(); return }
    DispatchQueue.main.asyncAfter(deadline: .now() + 1) { waitReachable(seconds - 1, then: then) }
  }

  static func waitForSos(_ seconds: Int, then: @escaping () -> Void) {
    if seconds <= 0 || AppModel.shared.sos != nil { then(); return }
    DispatchQueue.main.asyncAfter(deadline: .now() + 1) { waitForSos(seconds - 1, then: then) }
  }

  static func run() {
    let d = UserDefaults.standard
    let test = d.string(forKey: "motherWatchTest")
    let pin = d.string(forKey: "motherWatchCancelPin")
    guard test != nil || pin != nil else { return }
    // wait for the phone's context (demo flag, PIN hash records) before acting
    waitReachable(15) {
      guard AppModel.shared.context.demoMode else { watchLog.notice("test hooks ignored: not in demo mode"); return }
      switch test {
      case "sos": watchLog.notice("test hook: SOS from the watch"); SosController.shared.start(source: "watch")
      case "silent": watchLog.notice("test hook: silent SOS"); SosController.shared.start(source: "watch-silent", silent: true)
      case "medical": watchLog.notice("test hook: medical SOS"); SosController.shared.start(source: "watch", kind: .medical)
      default: break
      }
      if let pin {
        let after = max(1, d.double(forKey: "motherWatchCancelAfter"))
        waitForSos(10) {
          DispatchQueue.main.asyncAfter(deadline: .now() + after) {
            let r = SosController.shared.cancel(pin: pin)
            watchLog.notice("test hook: cancel with PIN → \(String(describing: r), privacy: .public)")
          }
        }
      }
    }
  }
}
