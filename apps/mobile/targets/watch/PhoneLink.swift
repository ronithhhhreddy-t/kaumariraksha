// PhoneLink — WatchConnectivity on the watch (protocol in docs/WATCH_PROTOCOL.md).
//   watch → phone  sos.trigger, sos.cancel, checkin.reply, fakecall.start, walk.start/stop, hr.sample
//   phone → watch  sos.status, checkin.ask, reminder, erase; context via updateApplicationContext
// Every message carries an id. Live sendMessage when the iPhone is reachable (with a reply = ack); if the
// reply doesn't come, or the phone isn't reachable, the same message goes by transferUserInfo, which the
// system delivers later even if either app is not running. The phone de-duplicates by id, so a watch SOS
// never creates two incidents.
import Foundation
import WatchConnectivity

final class PhoneLink: NSObject, WCSessionDelegate {
  static let shared = PhoneLink()
  private let model = AppModel.shared
  private var seen = Set<String>()

  func activate() {
    guard WCSession.isSupported() else { return }
    WCSession.default.delegate = self
    WCSession.default.activate()
  }

  var reachable: Bool { WCSession.isSupported() && WCSession.default.activationState == .activated && WCSession.default.isReachable }

  /// Send with acknowledgement. Returns "sent" (acked live), "queued" (transferUserInfo) or "unavailable".
  @discardableResult
  func send(_ type: String, _ body: [String: Any] = [:], id: String = UUID().uuidString, guaranteed: Bool = true, completion: ((String) -> Void)? = nil) -> String {
    var msg = body
    msg["type"] = type
    msg["id"] = id
    msg["ts"] = Date().timeIntervalSince1970 * 1000
    guard WCSession.isSupported(), WCSession.default.activationState == .activated else { completion?("unavailable"); return "unavailable" }
    let s = WCSession.default
    if s.isReachable {
      var acked = false
      s.sendMessage(msg, replyHandler: { _ in acked = true; DispatchQueue.main.async { completion?("sent") } }, errorHandler: { _ in
        if guaranteed { s.transferUserInfo(msg) }
        DispatchQueue.main.async { completion?(guaranteed ? "queued" : "failed") }
      })
      // No ack within 4 s → also queue it (the phone ignores the duplicate id).
      if guaranteed { DispatchQueue.main.asyncAfter(deadline: .now() + 4) { if !acked { s.transferUserInfo(msg) } } }
      return "sending"
    }
    if guaranteed { s.transferUserInfo(msg); completion?("queued"); return "queued" }
    completion?("unavailable")
    return "unavailable"
  }

  /// Ask the iPhone for the current SOS snapshot (answered with sos.status). Not queued: a stale answer is useless.
  func requestStatus() {
    guard reachable else { return }
    send("status.request", guaranteed: false)
  }

  // MARK: receive
  private func handle(_ m: [String: Any]) {
    let id = m["id"] as? String ?? UUID().uuidString
    // De-duplicate action messages (check-in, reminder, erase). sos.status is a full snapshot keyed by the
    // incident id, so every update must be applied.
    if m["type"] as? String != "sos.status" {
      if seen.contains(id) { return }
      seen.insert(id)
    }
    watchLog.notice("received \(m["type"] as? String ?? "?", privacy: .public) id=\(id, privacy: .public)")
    DispatchQueue.main.async {
      self.model.phoneLastSeen = Date()
      switch m["type"] as? String {
      case "sos.status":
        if let d = try? JSONSerialization.data(withJSONObject: m), let st = try? JSONDecoder().decode(SosStatus.self, from: d) {
          let wasActive = self.model.sos?.phase == "active"
          self.model.sos = st
          if st.phase == "active" && !wasActive && !st.silent { Haptics.play(.sosStarted) }
          else if st.phase == "active" { Haptics.play(.step) }
        }
      case "checkin.ask":
        let q = m["question"] as? String ?? self.model.t("areYouOk")
        let timeout = m["timeout"] as? Double ?? 30
        self.model.checkIn = (id, q, Date().addingTimeInterval(timeout))
        Haptics.play(.checkIn)
        Notifications.scheduleCheckIn(id: id, question: q)
      case "reminder":
        Notifications.reminder(text: m["text"] as? String ?? "", id: id)
      case "erase":
        self.model.eraseAll()
      default: break
      }
    }
  }

  private func applyContext(_ ctx: [String: Any]) {
    watchLog.notice("context update: \(ctx.keys.count) keys, pins=\(ctx["pinReal"] != nil)")
    guard let d = try? JSONSerialization.data(withJSONObject: ctx) else { watchLog.error("context: not JSON-serialisable"); return }
    let c: PhoneContext
    do { c = try JSONDecoder().decode(PhoneContext.self, from: d) } catch { watchLog.error("context decode failed: \(String(describing: error), privacy: .public)"); return }
    watchLog.notice("context applied: lang=\(c.language, privacy: .public) contacts=\(c.contacts.count) pinReal=\(c.pinReal != nil) pinDuress=\(c.pinDuress != nil) demo=\(c.demoMode)")
    DispatchQueue.main.async { self.model.context = c }
  }

  // MARK: WCSessionDelegate
  func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
    DispatchQueue.main.async {
      self.model.phoneActivated = activationState == .activated
      self.model.phoneReachable = session.isReachable
    }
    if !session.receivedApplicationContext.isEmpty { applyContext(session.receivedApplicationContext) }
    if session.isReachable { requestStatus() }
  }
  func sessionReachabilityDidChange(_ session: WCSession) {
    DispatchQueue.main.async {
      let was = self.model.phoneReachable
      self.model.phoneReachable = session.isReachable
      if was && !session.isReachable && self.model.sos?.phase == "active" {
        self.model.log.add("iPhone unreachable since \(Date().formatted(date: .omitted, time: .shortened))", kind: "warn")
      }
      if session.isReachable { self.requestStatus(); SosController.shared.phoneCameBack() }
    }
  }
  func session(_ session: WCSession, didReceiveMessage message: [String: Any]) { handle(message) }
  func session(_ session: WCSession, didReceiveMessage message: [String: Any], replyHandler: @escaping ([String: Any]) -> Void) {
    handle(message); replyHandler(["ack": message["id"] ?? ""])
  }
  func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) { handle(userInfo) }
  func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) { applyContext(applicationContext) }
}
