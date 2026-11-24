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
    if !silent { Haptics.play(.sosStarted) }
    loc.requestWhenInUseAuthorization()
    loc.requestLocation()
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
    case .real, .nopin:
      countdownTimer?.invalidate()
      if let id = model.sos?.id ?? currentId { PhoneLink.shared.send("sos.cancel", ["pinType": "real"], id: id + ":cancel") }
      model.log.add("Cancelled with the normal PIN", kind: "ok")
      model.countdownEndsAt = nil
      model.sos = nil
      currentId = nil
      retryTimer?.invalidate()
      siren?.stop()
      Haptics.play(.cancelled)
      return r == .nopin ? .noPin : .cancelled
    case .duress:
      // Looks exactly like a cancel. The SOS keeps going silently.
      siren?.stop()
      if model.countdownEndsAt != nil { countdownTimer?.invalidate(); model.countdownEndsAt = nil; start(source: "duress-pin", silent: true, kind: model.pendingKind) }
      if let id = model.sos?.id { PhoneLink.shared.send("sos.cancel", ["pinType": "duress"], id: id + ":duress") }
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
    let s = SosStep(id: UUID().uuidString, text: text, state: state, t: Date().timeIntervalSince1970 * 1000)
    model.sos?.steps.append(s)
    model.log.add(text, kind: state == "done" ? "ok" : state == "failed" ? "bad" : "info")
  }

  private func deliver(id: String, source: String, silent: Bool, kind: IncidentKind) {
    let body = payload(id: id, source: source, silent: silent, kind: kind)
    if PhoneLink.shared.reachable {
      PhoneLink.shared.send("sos.trigger", body, id: id) { [weak self] r in
        self?.step(r == "sent" ? self!.model.t("wViaPhone") : self!.model.t("wQueued"), r == "sent" ? "done" : "queued")
        if r != "sent" { self?.fallbackChain(id: id, body: body, silent: silent) }
      }
    } else {
      model.sos?.via = "queued"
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
      step("No server set up — use the call buttons below", "manual")
    }
    if model.context.settings.siren && !silent && !model.context.settings.hapticOnly {
      siren = Siren(); siren?.start()
      step("Siren on", "done")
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
          self.step("Server not reachable\(err.map { " (\($0.localizedDescription))" } ?? "") — retrying in 30 s", "failed")
        }
      }
    }.resume()
  }

  /// The iPhone is reachable again: queued transferUserInfo arrives by itself; the phone de-duplicates.
  func phoneCameBack() {
    guard model.sos?.phase == "active" else { return }
    model.log.add("iPhone reconnected — queued SOS delivered", kind: "ok")
    if model.sos?.via == "queued" { model.sos?.via = "phone" }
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
