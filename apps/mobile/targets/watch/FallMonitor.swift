// Fall detection through Apple's CMFallDetectionManager. It needs Apple's fall-detection entitlement
// (com.apple.developer.health.fall-detection, requested at developer.apple.com), so it is compiled only
// with the FALL_ENTITLEMENT flag. Apple's own fall / Emergency SOS flow runs FIRST; the app is told after
// it finishes. MOTHER adds to it (a check-in, then a medical SOS to her contacts) — it does not replace it.
// Without the entitlement, falls are detected only inside a Walk Home session (HealthSession.swift).
import CoreMotion

#if FALL_ENTITLEMENT
final class FallMonitor: NSObject, CMFallDetectionDelegate {
  static let shared = FallMonitor()
  private let manager = CMFallDetectionManager()
  func start() {
    guard CMFallDetectionManager.isAvailable else { return }
    manager.delegate = self
    manager.requestAuthorization { _ in }
  }
  func fallDetectionManager(_ m: CMFallDetectionManager, didDetect event: CMFallDetectionEvent, completionHandler: @escaping () -> Void) {
    DispatchQueue.main.async {
      let model = AppModel.shared
      model.pendingKind = .medical
      model.checkIn = ("fall-\(Int(event.date.timeIntervalSince1970))", model.t("wFallDetected") + " — " + model.t("areYouOk"), Date().addingTimeInterval(30))
      model.log.add("Fall reported by watchOS (\(event.resolution == .confirmed ? "confirmed" : "other"))", kind: "warn")
      Haptics.play(.checkIn)
      completionHandler()
    }
  }
}
#else
final class FallMonitor {
  static let shared = FallMonitor()
  let available = false
  func start() {}
}
#endif
