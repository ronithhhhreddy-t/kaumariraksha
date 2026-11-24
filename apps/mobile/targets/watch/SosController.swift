// SosController — starts, cancels and delivers an SOS from the wrist (W2 + W4).
// Delivery order, run in parallel where possible, every step logged:
//   1. iPhone reachable          → sendMessage (instant, acked) + transferUserInfo backup → phone runs the plan
//   2. iPhone gone, watch online → HTTPS POST to the optional backend (9 s timeout, retry every 30 s)
//   3. nothing works             → transferUserInfo queue (delivered when the phone returns, de-duplicated)
//                                  + local log + one-tap call buttons + optional siren
// Decisions come from FusionEngine (deterministic); this file only acts on them.
import Foundation
import WatchKit
import CoreLocation
import AVFoundation

final class SosController: NSObject, CLLocationManagerDelegate {
  static let shared = SosController()
  private let model = AppModel.shared
  private let loc = CLLocationManager()
  private(set) var lastFix: SosFix?
  private var retryTimer: Timer?
  private var countdownTimer: Timer?
  private var currentId: String?
  private var siren: Siren?
  /// last SOS sent while the phone was unreachable — re-sent live (same id) when it comes back
  private var pending: (id: String, body: [String: Any])?

  override init() {
    super.init()
    loc.delegate = self
    loc.desiredAccuracy = kCLLocationAccuracyBest
  }

  // MARK: triggers
  /// Deliberate press (hold ring, complication, Siri, Action Button): starts at once.
  func start(source: String, silent: Bool = false, kind: IncidentKind = .safety) {
    if model.sos?.phase == "active" { return }
    let id = currentId ?? UUID().uuidString
    currentId = id
    model.countdownEndsAt = nil
    model.hideActive = false
    model.sos = SosStatus(id: id, phase: "active", kind: kind.rawValue, silent: silent, startedAt: Date().timeIntervalSince1970 * 1000, steps: [], via: "phone")
    model.log.add("SOS started from the watch (\(source))\(silent ? ", silent" : "")", kind: "warn")
    watchLog.notice("SOS start id=\(id, privacy: .public) source=\(source, privacy: .public) silent=\(silent) phoneReachable=\(PhoneLink.shared.reachable)")
    if !silent { Haptics.play(.sosStarted) }
    // Never ask for permission in the middle of an SOS (a system alert would cover the screen and make the
    // app inactive). The watch's own location is used only if it was allowed earlier; otherwise the
    // iPhone's location is used.
    if [.authorizedWhenInUse, .authorizedAlways].contains(loc.authorizationStatus) { loc.requestLocation() }
    else { watchLog.notice("watch location not allowed — the iPhone's location is used") }
    deliver(id: id, source: source, silent: silent, kind: kind)
  }

  /// Detector decided (fusion / fall / missed check-in): 10 s countdown first, cancel needs the normal PIN.
  func autoTrigger(source: String, kind: IncidentKind) {
    guard model.sos == nil, model.countdownEndsAt == nil else { return }
    model.pendingKind = kind
    model.countdownEndsAt = Date().addingTimeInterval(10)
    Haptics.play(.countdown)
    countdownTimer?.invalidate()
    var tick = 0
    countdownTimer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] t in
      guard let self, let end = self.model.countdownEndsAt else { t.invalidate(); return }
      tick += 1
      Haptics.play(.tick)
      if Date() >= end { t.invalidate(); self.start(source: source, kind: kind) }
    }
  }

  // MARK: cancel with PIN
  enum CancelOutcome { case cancelled, fakeCancelled, wrong, locked(Double), noPin }
  func cancel(pin: String) -> CancelOutcome {
    let now = Date().timeIntervalSince1970 * 1000
    let (r, g) = PinVerifier.verify(pin, real: model.context.pinReal, duress: model.context.pinDuress, guard: model.pinGuard, now: now)
    model.pinGuard = g
    switch r {
    case .nopin:
      // Without the PIN hash records the watch cannot tell the normal PIN from the SOS PIN, so it must
      // not cancel anything (a coercer could otherwise cancel with any digits). Cancel on the iPhone.
      watchLog.error("cancel refused: no PIN records on the watch")
      Haptics.play(.error)
      return .noPin
    case .real:
      countdownTimer?.invalidate()
      if let id = model.sos?.id ?? currentId {
        watchLog.notice("cancel → phone id=\(id, privacy: .public)")
        PhoneLink.shared.send("sos.cancel", ["pinType": "real"], id: id + ":cancel")
      } else { watchLog.notice("cancel: no SOS known on the watch, nothing sent") }
      model.log.add("Cancelled with the normal PIN", kind: "ok")
      model.countdownEndsAt = nil
      model.sos = nil
      currentId = nil
      retryTimer?.invalidate()
      siren?.stop()
      Haptics.play(.cancelled)
      return .cancelled
    case .duress:
      // Looks exactly like a cancel. The SOS keeps going silently.
      siren?.stop()
      if model.countdownEndsAt != nil { countdownTimer?.invalidate(); model.countdownEndsAt = nil; start(source: "duress-pin", silent: true, kind: model.pendingKind) }
      if let id = model.sos?.id {
        watchLog.notice("duress → phone id=\(id, privacy: .public)")
        PhoneLink.shared.send("sos.cancel", ["pinType": "duress"], id: id + ":duress")
      }
      model.sos?.displayCancelled = true
      model.sos?.silent = true
      model.log.add("SOS PIN used — shown as cancelled, continuing silently", kind: "bad")
      Haptics.play(.cancelled)
      return .fakeCancelled
    case .wrong: return .wrong
    case .locked: return .locked(PinVerifier.lockedFor(g, now: now) / 1000)
    }
  }

  // MARK: delivery
  private func payload(id: String, source: String, silent: Bool, kind: IncidentKind) -> [String: Any] {
    var p: [String: Any] = ["source": source == "hold" ? "watch" : source, "silent": silent, "kind": kind.rawValue, "battery": Double(WKInterfaceDevice.current().batteryLevel)]
    if let f = lastFix { p["location"] = ["lat": f.lat, "lng": f.lng, "acc": f.acc ?? 0] }
    if let hr = HealthSession.shared.heartRate { p["hr"] = hr }
    return p
  }

  private func step(_ text: String, _ state: String) {
    watchLog.notice("step [\(state, privacy: .public)] \(text, privacy: .public)")
    let s = SosStep(id: UUID().uuidString, text: text, state: state, t: Date().timeIntervalSince1970 * 1000)
    model.sos?.steps.append(s)
    model.log.add(text, kind: state == "done" ? "ok" : state == "failed" ? "bad" : "info")
  }

  private func deliver(id: String, source: String, silent: Bool, kind: IncidentKind) {
    let body = payload(id: id, source: source, silent: silent, kind: kind)
    if PhoneLink.shared.reachable {
      // WatchConnectivity can report "reachable" for a while after the iPhone dies, is switched off or is
      // taken. If the iPhone hasn't acknowledged within 5 s, treat it as unreachable: the message is already
      // queued (transferUserInfo) and the fallbacks start — server, call buttons, siren.
      var settled = false
      let settle: (String) -> Void = { [weak self] r in
        guard let self, !settled else { return }
        settled = true
        if r == "sent" { self.step(self.model.t("wViaPhone"), "done"); return }
        watchLog.notice("no acknowledgement from the iPhone (\(r, privacy: .public)) — queued + fallbacks")
        self.model.sos?.via = "queued"
        self.pending = (id, body)
        self.step(self.model.t("wQueued"), "queued")
        self.fallbackChain(id: id, body: body, silent: silent)
      }
      PhoneLink.shared.send("sos.trigger", body, id: id) { r in settle(r) }
      DispatchQueue.main.asyncAfter(deadline: .now() + 5) { settle("timeout") }
    } else {
      model.sos?.via = "queued"
      pending = (id, body)
      PhoneLink.shared.send("sos.trigger", body, id: id) // transferUserInfo: delivered when the phone is back
      step(model.t("wQueued"), "queued")
      fallbackChain(id: id, body: body, silent: silent)
    }
  }

  private func fallbackChain(id: String, body: [String: Any], silent: Bool) {
    if let url = model.context.backendUrl, !url.isEmpty {
      postToBackend(id: id, body: body)
      retryTimer?.invalidate()
      retryTimer = Timer.scheduledTimer(withTimeInterval: 30, repeats: true) { [weak self] _ in
        guard let self, self.model.sos?.phase == "active", self.model.sos?.via != "server" else { self?.retryTimer?.invalidate(); return }
        self.postToBackend(id: id, body: body)
      }
    } else {
      step(model.t("wNoServer"), "manual")
    }
    if model.context.settings.siren && !silent && !model.context.settings.hapticOnly {
      siren = Siren(); siren?.start()
      step(model.t("wSirenOn"), "done")
    }
  }

  private func postToBackend(id: String, body: [String: Any]) {
    guard let base = model.context.backendUrl, let url = URL(string: base.hasSuffix("/") ? base + "functions/v1/sos" : base + "/functions/v1/sos") else { return }
    var req = URLRequest(url: url, timeoutInterval: 9)
    req.httpMethod = "POST"
    req.setValue("application/json", forHTTPHeaderField: "Content-Type")
    var b = body
    b["incidentId"] = id
    b["deviceToken"] = model.context.deviceToken
    b["demo"] = model.context.demoMode
    b["message"] = SosMessageBuilder.build(name: model.context.name, fix: lastFix, battery: body["battery"] as? Double, hour: Calendar.current.component(.hour, from: Date()), minute: Calendar.current.component(.minute, from: Date()), kind: IncidentKind(rawValue: body["kind"] as? String ?? "safety") ?? .safety, demo: model.context.demoMode)
    req.httpBody = try? JSONSerialization.data(withJSONObject: b)
    URLSession.shared.dataTask(with: req) { [weak self] _, resp, err in
      DispatchQueue.main.async {
        guard let self else { return }
        if let h = resp as? HTTPURLResponse, (200..<300).contains(h.statusCode) {
          self.model.sos?.via = "server"; self.step(self.model.t("wViaServer"), "done")
        } else {
          watchLog.error("server post failed: \(err?.localizedDescription ?? "HTTP \((resp as? HTTPURLResponse)?.statusCode ?? 0)", privacy: .public)")
          self.step(self.model.t("wServerRetry"), "failed")
        }
      }
    }.resume()
  }

  /// The iPhone is reachable again: queued transferUserInfo arrives by itself; the phone de-duplicates.
  func phoneCameBack() {
    guard model.sos?.phase == "active", let p = pending else { return }
    // The queued transferUserInfo is delivered by the system when it chooses; send it live as well (same
    // id — the phone de-duplicates, so this can never create a second incident).
    watchLog.notice("iPhone reachable again — re-sending queued SOS live id=\(p.id, privacy: .public)")
    PhoneLink.shared.send("sos.trigger", p.body, id: p.id) { [weak self] r in
      guard let self else { return }
      if r == "sent" { self.pending = nil; self.model.sos?.via = "phone"; self.step(self.model.t("wViaPhone"), "done") }
    }
  }

  /// tel: links work on cellular watches or through the iPhone; a tap is always required.
  /// Demo mode never dials a real emergency number.
  func callURL(_ number: String) -> URL? {
    let emergency: Set<String> = ["112", "108", "102", "181", "1098", "100"]
    if model.context.demoMode {
      if model.context.demoPhone.isEmpty { return nil }
      return URL(string: "tel:\(model.context.demoPhone)")
    }
    _ = emergency
    return URL(string: "tel:\(number.filter { $0.isNumber || $0 == "+" })")
  }

  /// Asked from HomeView's "Allow alerts & location" button, in a calm moment.
  func requestLocationPermission() { loc.requestWhenInUseAuthorization() }
  var locationNeedsPermission: Bool { loc.authorizationStatus == .notDetermined }

  // CLLocationManagerDelegate
  func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    guard let l = locations.last else { return }
    lastFix = SosFix(lat: l.coordinate.latitude, lng: l.coordinate.longitude, acc: l.horizontalAccuracy)
  }
  func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {}
}

/// Loud two-tone siren through the watch speaker (off in silent mode and haptic-only mode).
final class Siren {
  private let engine = AVAudioEngine()
  private let player = AVAudioPlayerNode()
  func start() {
    let fmt = AVAudioFormat(standardFormatWithSampleRate: 44100, channels: 1)!
    let frames = AVAudioFrameCount(44100)
    guard let buf = AVAudioPCMBuffer(pcmFormat: fmt, frameCapacity: frames) else { return }
    buf.frameLength = frames
    for i in 0..<Int(frames) { let f = i < 22050 ? 960.0 : 770.0; buf.floatChannelData![0][i] = Float(0.9 * sin(2 * .pi * f * Double(i) / 44100)) }
    engine.attach(player); engine.connect(player, to: engine.mainMixerNode, format: fmt)
    try? AVAudioSession.sharedInstance().setCategory(.playback)
    try? engine.start()
    player.scheduleBuffer(buf, at: nil, options: .loops)
    player.play()
  }
  func stop() { player.stop(); engine.stop() }
}
