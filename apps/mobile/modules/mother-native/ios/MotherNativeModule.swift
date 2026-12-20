// MOTHER:001 native bridge for iOS. Three jobs, each a thin wrapper around an Apple framework:
//   1. Apple Watch link (WatchConnectivity): live messages, guaranteed queued delivery, latest context.
//   2. Safe Mode listening (AVAudioEngine → SoundAnalysis + Speech): distress-sound frames for the fusion
//      engine, our own keyword model (MotherKWS.mlmodelc) and on-device speech for the code word.
//      Everything stays on the phone. iOS limit: listening runs only while the app is open or keeps an
//      active audio session (the orange mic dot is shown) — written in docs/LIMITATIONS.md.
//   3. PBKDF2-SHA-256 via CommonCrypto (≈ 50× faster than pure JS) — byte-identical to the JS version.
// The DECISION to start an SOS is never made here: this file only reports signals to JavaScript.
import ExpoModulesCore
import WatchConnectivity
import CommonCrypto

public class MotherNativeModule: Module {
  private let watch = WatchLink.shared
  private var listener: SafeModeListener?
  private var dictation: Dictation?
  private var ble: BleScanner?
  private var relay: RelayRadio?

  public func definition() -> ModuleDefinition {
    Name("MotherNative")
    Events("onWatchMessage", "onWatchState", "onSoundFrame", "onTranscript", "onListenerState", "onDictation", "onBleScan", "onBleState", "onRelayPeer", "onRelayFrame", "onRelayState")

    OnCreate { [weak self] in
      guard let self else { return }
      self.watch.onMessage = { [weak self] msg in self?.sendEvent("onWatchMessage", msg) }
      self.watch.onState = { [weak self] st in self?.sendEvent("onWatchState", st) }
      self.watch.activate()
    }

    // ── crypto ──
    AsyncFunction("pbkdf2") { (password: String, saltB64: String, iterations: Int, length: Int) -> String in
      guard let salt = Data(base64Encoded: saltB64) else { throw Exception(name: "BadSalt", description: "salt is not base64") }
      var out = Data(count: length)
      let pw = Array(password.utf8)
      let status = out.withUnsafeMutableBytes { outPtr in
        salt.withUnsafeBytes { saltPtr in
          CCKeyDerivationPBKDF(CCPBKDFAlgorithm(kCCPBKDF2), pw.map { Int8(bitPattern: $0) }, pw.count,
                               saltPtr.bindMemory(to: UInt8.self).baseAddress, salt.count,
                               CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256), UInt32(iterations),
                               outPtr.bindMemory(to: UInt8.self).baseAddress, length)
        }
      }
      guard status == kCCSuccess else { throw Exception(name: "PBKDF2", description: "CommonCrypto error \(status)") }
      return out.base64EncodedString()
    }

    // ── Apple Watch ──
    Function("watchState") { () -> [String: Any] in self.watch.state() }
    Function("watchDrain") { () -> [[String: Any]] in self.watch.drain() }
    AsyncFunction("watchSend") { (message: [String: Any]) -> String in self.watch.send(message) }
    Function("watchUpdateContext") { (context: [String: Any]) -> Bool in self.watch.updateContext(context) }

    // ── Safe Mode listening ──
    AsyncFunction("requestListeningPermissions") { (promise: Promise) in
      SafeModeListener.requestPermissions { mic, speech in promise.resolve(["microphone": mic, "speech": speech]) }
    }
    AsyncFunction("startListening") { [weak self] (options: [String: Any]) -> [String: Any] in
      guard let self else { return ["running": false] }
      if self.listener == nil {
        self.listener = SafeModeListener(
          onFrame: { [weak self] f in self?.sendEvent("onSoundFrame", f) },
          onTranscript: { [weak self] t in self?.sendEvent("onTranscript", t) },
          onState: { [weak self] s in self?.sendEvent("onListenerState", s) })
      }
      return try self.listener!.start(options: options)
    }
    AsyncFunction("stopListening") { () -> Bool in self.listener?.stop(); return true }
    Function("listenerInfo") { () -> [String: Any] in SafeModeListener.info() }

    // ── Talk to Sakhi (on-device dictation) ──
    AsyncFunction("startDictation") { [weak self] (locale: String, silenceSeconds: Double) -> [String: Any] in
      guard let self else { return ["running": false] }
      if self.dictation == nil { self.dictation = Dictation(onEvent: { [weak self] e in self?.sendEvent("onDictation", e) }) }
      return try self.dictation!.start(locale: locale, silenceSeconds: max(0.6, min(4, silenceSeconds)))
    }.runOnQueue(.main)
    AsyncFunction("stopDictation") { () -> Bool in self.dictation?.stop(reason: "user"); return true }.runOnQueue(.main)
    Function("dictationOnDevice") { (locale: String) -> Bool in Dictation.onDeviceSupported(locale) }

    // ── Tracker Scan (BleScanner.swift) ──
    AsyncFunction("startBleScan") { [weak self] () -> [String: Any] in
      guard let self else { return ["running": false] }
      if self.ble == nil {
        self.ble = BleScanner(onBatch: { [weak self] b in self?.sendEvent("onBleScan", ["adverts": b]) },
                              onState: { [weak self] s in self?.sendEvent("onBleState", s) })
      }
      return self.ble!.start()
    }.runOnQueue(.main)
    AsyncFunction("stopBleScan") { () -> Bool in self.ble?.stop(); return true }.runOnQueue(.main)

    // ── Offline SOS relay radio (RelayRadio.swift): moves opaque frames; all checks run in JavaScript ──
    AsyncFunction("relayStart") { [weak self] () -> [String: Any] in
      guard let self else { return ["running": false] }
      if self.relay == nil { self.relay = RelayRadio(emit: { [weak self] name, body in self?.sendEvent(name, body) }) }
      return self.relay!.start()
    }.runOnQueue(.main)
    AsyncFunction("relayStop") { () -> Bool in self.relay?.stop(); return true }.runOnQueue(.main)
    Function("relayState") { () -> [String: Any] in self.relay?.state() ?? ["running": false] }
    AsyncFunction("relayConnect") { (peer: String, promise: Promise) in
      guard let r = self.relay else { return promise.resolve(["ok": false, "error": "relay off", "maxFrame": 0]) }
      r.connect(peer: peer) { err, maxFrame in promise.resolve(["ok": err == nil, "error": err as Any, "maxFrame": maxFrame]) }
    }.runOnQueue(.main)
    AsyncFunction("relayWrite") { (peer: String, frameB64: String, promise: Promise) in
      guard let r = self.relay, let data = Data(base64Encoded: frameB64) else { return promise.resolve(["ok": false, "error": "relay off"]) }
      r.write(peer: peer, data: data) { err in promise.resolve(["ok": err == nil, "error": err as Any]) }
    }.runOnQueue(.main)
    AsyncFunction("relayNotify") { (peer: String, frameB64: String) -> Bool in
      guard let data = Data(base64Encoded: frameB64) else { return false }
      return self.relay?.notify(peer: peer, data: data) ?? false
    }.runOnQueue(.main)

    // ── Apple MapKit (on-device place search and directions; MapKitServices.swift) ──
    AsyncFunction("mapSearch") { (query: String, lat: Double, lng: Double, radiusM: Double, limit: Int) async -> [String: Any] in
      await MapKitServices.search(query: query, lat: lat, lng: lng, radiusM: radiusM, limit: limit)
    }
    AsyncFunction("mapPOIs") { (lat: Double, lng: Double, radiusM: Double, categories: [String], limit: Int) async -> [String: Any] in
      await MapKitServices.pois(lat: lat, lng: lng, radiusM: radiusM, categories: categories, limit: limit)
    }
    AsyncFunction("mapDirections") { (request: [String: Any]) async -> [String: Any] in
      await MapKitServices.directions(request)
    }

    // ── On-device text reading for Sakhi documents (TextReader.swift, Apple Vision) ──
    AsyncFunction("readText") { (uri: String) async -> [String: Any] in
      await TextReader.read(uri: uri)
    }
  }
}

/// WatchConnectivity on the phone side. Messages that arrive before JavaScript is listening are queued
/// and handed over with `watchDrain()`, so a watch SOS is never lost during app start-up.
final class WatchLink: NSObject, WCSessionDelegate {
  static let shared = WatchLink()
  var onMessage: (([String: Any]) -> Void)?
  var onState: (([String: Any]) -> Void)?
  private var pending: [[String: Any]] = []
  private let q = DispatchQueue(label: "mother.watch")

  func activate() {
    guard WCSession.isSupported() else { return }
    let s = WCSession.default
    if s.delegate == nil { s.delegate = self }
    if s.activationState != .activated { s.activate() }
  }

  func state() -> [String: Any] {
    guard WCSession.isSupported() else { return ["supported": false] }
    let s = WCSession.default
    return ["supported": true, "activated": s.activationState == .activated, "paired": s.isPaired, "installed": s.isWatchAppInstalled, "reachable": s.isReachable]
  }

  func drain() -> [[String: Any]] { q.sync { let p = pending; pending.removeAll(); return p } }

  /// WatchConnectivity accepts property-list types only. JavaScript null arrives as NSNull, which makes the
  /// whole payload fail (WCErrorCodePayloadUnsupportedTypes) — drop nulls recursively before sending.
  static func plist(_ v: Any) -> Any? {
    if v is NSNull { return nil }
    if let d = v as? [String: Any] { var o: [String: Any] = [:]; for (k, x) in d { if let c = plist(x) { o[k] = c } }; return o }
    if let a = v as? [Any] { return a.compactMap { plist($0) } }
    return v
  }

  /// Live message when reachable (with reply), otherwise guaranteed queued delivery (transferUserInfo).
  func send(_ raw: [String: Any]) -> String {
    let message = (WatchLink.plist(raw) as? [String: Any]) ?? [:]
    guard WCSession.isSupported(), WCSession.default.activationState == .activated else { return "unsupported" }
    let s = WCSession.default
    guard s.isPaired, s.isWatchAppInstalled else { return "no-watch-app" }
    if s.isReachable {
      s.sendMessage(message, replyHandler: nil) { _ in s.transferUserInfo(message) }
      return "sent"
    }
    s.transferUserInfo(message)
    return "queued"
  }

  func updateContext(_ ctx: [String: Any]) -> Bool {
    guard WCSession.isSupported(), WCSession.default.activationState == .activated, WCSession.default.isPaired else { return false }
    do { try WCSession.default.updateApplicationContext((WatchLink.plist(ctx) as? [String: Any]) ?? [:]); return true } catch { return false }
  }

  private func deliver(_ msg: [String: Any]) {
    q.sync { pending.append(msg) }
    DispatchQueue.main.async { self.onMessage?(msg) }
  }
  private func emitState() { let st = state(); DispatchQueue.main.async { self.onState?(st) } }

  // WCSessionDelegate (iOS requires all of these)
  func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) { emitState() }
  func sessionDidBecomeInactive(_ session: WCSession) {}
  func sessionDidDeactivate(_ session: WCSession) { session.activate() } // switching watches: re-activate for the new one
  func sessionReachabilityDidChange(_ session: WCSession) { emitState() }
  func sessionWatchStateDidChange(_ session: WCSession) { emitState() }
  func session(_ session: WCSession, didReceiveMessage message: [String: Any]) { deliver(message) }
  func session(_ session: WCSession, didReceiveMessage message: [String: Any], replyHandler: @escaping ([String: Any]) -> Void) {
    deliver(message)
    replyHandler(["ack": message["id"] ?? "", "t": Date().timeIntervalSince1970 * 1000])
  }
  func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) { deliver(userInfo) }
}
