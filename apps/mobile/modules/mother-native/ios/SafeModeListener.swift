// Safe Mode listener: one microphone tap feeds three on-device analysers.
//   • Apple's built-in sound classifier (SoundAnalysis, 303 classes) → distress classes mapped to MOTHER
//     labels: scream / shout / glass / impact / gunshot / cracker / baby_cry / speech / music.
//   • MotherKWS.mlmodelc (our Create ML keyword model, ml/kws) → kapadandi / bachao / help_me.
//   • SFSpeechRecognizer with requiresOnDeviceRecognition → transcript for the code word + fuzzy matcher.
//   • A "speaker-likeness" score (TV / phone speaker: little sub-bass, flat loudness) computed with vDSP,
//     the same rule as the web app, used by the fusion engine's replay penalty.
// Frames go to JS about twice a second. JS runs the fusion engine; nothing here decides an SOS.
import AVFoundation
import SoundAnalysis
import Speech
import Accelerate
import CoreML

final class SafeModeListener: NSObject, SNResultsObserving {
  private let engine = AVAudioEngine()
  private var analyzer: SNAudioStreamAnalyzer?
  private let analysisQueue = DispatchQueue(label: "mother.sound")
  private var speech: SFSpeechRecognizer?
  private var speechRequest: SFSpeechAudioBufferRecognitionRequest?
  private var speechTask: SFSpeechRecognitionTask?
  private var speechStarted = Date()
  private var running = false
  private var latest: [String: Double] = [:]
  private var kws: [String: Double] = [:]
  private var loudHistory: [Double] = []
  private var subHistory: [Double] = []
  private var lastEmit = Date.distantPast
  private var framePos: AVAudioFramePosition = 0
  private var builtinRequest: SNClassifySoundRequest?
  private var kwsRequest: SNClassifySoundRequest?

  let onFrame: ([String: Any]) -> Void
  let onTranscript: ([String: Any]) -> Void
  let onState: ([String: Any]) -> Void

  init(onFrame: @escaping ([String: Any]) -> Void, onTranscript: @escaping ([String: Any]) -> Void, onState: @escaping ([String: Any]) -> Void) {
    self.onFrame = onFrame; self.onTranscript = onTranscript; self.onState = onState
  }

  static func requestPermissions(_ done: @escaping (Bool, Bool) -> Void) {
    AVAudioApplication.requestRecordPermission { mic in
      SFSpeechRecognizer.requestAuthorization { st in DispatchQueue.main.async { done(mic, st == .authorized) } }
    }
  }

  static func kwsURL() -> URL? {
    for b in [Bundle(for: SafeModeListener.self), Bundle.main] { if let u = b.url(forResource: "MotherKWS", withExtension: "mlmodelc") { return u } }
    return nil
  }

  static func info() -> [String: Any] {
    let locales = SFSpeechRecognizer.supportedLocales().map(\.identifier).filter { $0.hasSuffix("IN") || $0.hasPrefix("en") }
    func onDevice(_ id: String) -> Bool { SFSpeechRecognizer(locale: Locale(identifier: id))?.supportsOnDeviceRecognition ?? false }
    return [
      "kwsModel": kwsURL() != nil,
      "builtinClassifier": (try? SNClassifySoundRequest(classifierIdentifier: .version1)) != nil,
      "speechLocales": locales,
      "onDevice": ["te-IN": onDevice("te-IN"), "hi-IN": onDevice("hi-IN"), "en-IN": onDevice("en-IN")],
    ]
  }

  func start(options: [String: Any]) throws -> [String: Any] {
    if running { return ["running": true] }
    let lang = (options["speechLocale"] as? String) ?? "en-IN"
    let useSpeech = (options["speech"] as? Bool) ?? true

    let session = AVAudioSession.sharedInstance()
    try session.setCategory(.playAndRecord, mode: .measurement, options: [.mixWithOthers, .allowBluetoothHFP, .defaultToSpeaker])
    try session.setActive(true)

    let input = engine.inputNode
    let format = input.outputFormat(forBus: 0)
    guard format.sampleRate > 0 else { throw NSError(domain: "mother", code: 1, userInfo: [NSLocalizedDescriptionKey: "No microphone input"]) }

    let az = SNAudioStreamAnalyzer(format: format)
    let builtin = try SNClassifySoundRequest(classifierIdentifier: .version1)
    builtin.windowDuration = CMTime(seconds: 1.0, preferredTimescale: 48000)
    builtin.overlapFactor = 0.5
    try az.add(builtin, withObserver: self)
    builtinRequest = builtin
    if let url = SafeModeListener.kwsURL(), let model = try? MLModel(contentsOf: url) {
      let r = try SNClassifySoundRequest(mlModel: model)
      r.overlapFactor = 0.5
      try az.add(r, withObserver: self)
      kwsRequest = r
    }
    analyzer = az

    if useSpeech, let rec = SFSpeechRecognizer(locale: Locale(identifier: lang)), rec.isAvailable {
      speech = rec
      startSpeechTask()
    }

    input.installTap(onBus: 0, bufferSize: 4096, format: format) { [weak self] buffer, when in
      guard let self else { return }
      self.speechRequest?.append(buffer)
      self.measure(buffer)
      self.analysisQueue.async {
        self.analyzer?.analyze(buffer, atAudioFramePosition: self.framePos)
        self.framePos += AVAudioFramePosition(buffer.frameLength)
      }
    }
    engine.prepare()
    try engine.start()
    running = true
    onState(["running": true, "kws": kwsRequest != nil, "speech": speech != nil, "locale": lang])
    return ["running": true, "kws": kwsRequest != nil, "speech": speech != nil, "onDevice": speech?.supportsOnDeviceRecognition ?? false]
  }

  func stop() {
    guard running else { return }
    engine.inputNode.removeTap(onBus: 0)
    engine.stop()
    analyzer?.removeAllRequests()
    analyzer = nil
    speechTask?.cancel(); speechTask = nil; speechRequest = nil
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    running = false
    onState(["running": false])
  }

  // Speech requests are limited to about a minute: restart the task every 50 s.
  private func startSpeechTask() {
    guard let rec = speech else { return }
    speechTask?.cancel()
    let req = SFSpeechAudioBufferRecognitionRequest()
    req.shouldReportPartialResults = true
    if rec.supportsOnDeviceRecognition { req.requiresOnDeviceRecognition = true } // never send audio to a server
    req.taskHint = .search
    speechRequest = req
    speechStarted = Date()
    speechTask = rec.recognitionTask(with: req) { [weak self] result, error in
      guard let self else { return }
      if let r = result {
        self.onTranscript(["text": r.bestTranscription.formattedString, "final": r.isFinal, "alts": r.transcriptions.prefix(3).map(\.formattedString), "onDevice": req.requiresOnDeviceRecognition])
      }
      if error != nil || (result?.isFinal ?? false) || Date().timeIntervalSince(self.speechStarted) > 50 {
        if self.running { DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { self.startSpeechTask() } }
      }
    }
  }

  // Loudness + sub-bass share per buffer (vDSP), for the speaker-likeness rule.
  private func measure(_ buffer: AVAudioPCMBuffer) {
    guard let ch = buffer.floatChannelData?[0] else { return }
    let n = Int(buffer.frameLength)
    var rms: Float = 0
    vDSP_rmsqv(ch, 1, &rms, vDSP_Length(n))
    // crude sub-bass estimate: energy of a 2-pole low-pass (≈ 250 Hz) vs total
    var y1: Float = 0, y2: Float = 0, low: Float = 0, total: Float = 0
    let a = Float(2 * Double.pi * 250 / buffer.format.sampleRate)
    for i in 0..<n { y1 += a * (ch[i] - y1); y2 += a * (y1 - y2); low += y2 * y2; total += ch[i] * ch[i] }
    loudHistory.append(Double(rms)); subHistory.append(total > 0 ? Double(low / total) : 0)
    if loudHistory.count > 40 { loudHistory.removeFirst(); subHistory.removeFirst() }
  }

  private func speakerScore() -> Double {
    guard loudHistory.count >= 20 else { return 0 }
    let mean = loudHistory.reduce(0, +) / Double(loudHistory.count)
    let sd = sqrt(loudHistory.reduce(0) { $0 + ($1 - mean) * ($1 - mean) } / Double(loudHistory.count))
    let flat = mean > 0 ? 1 - min(1, sd / mean / 0.6) : 0
    let sub = subHistory.reduce(0, +) / Double(subHistory.count)
    let noBass = sub < 0.08 ? 1.0 : sub < 0.14 ? 0.5 : 0
    return max(0, min(1, 0.55 * flat + 0.45 * noBass))
  }

  // Built-in class → MOTHER label groups
  private static let groups: [(String, [String])] = [
    ("scream", ["screaming", "battle_cry", "crying_sobbing", "gasp"]),
    ("shout", ["shout", "yell"]),
    ("glass", ["glass_breaking"]),
    ("impact", ["thump_thud", "slap_smack", "door_slam", "crushing"]),
    ("gunshot", ["gunshot_gunfire", "artillery_fire"]),
    ("cracker", ["firecracker", "fireworks", "boom"]),
    ("baby_cry", ["baby_crying"]),
    ("speech", ["speech", "whispering", "chatter", "babble", "crowd"]),
    ("music", ["music", "singing", "drum", "percussion", "tabla", "drum_kit"]),
    // v4 sound pipeline: context classes (comedy, sirens, blasts) — identifiers that do not exist are simply never matched
    ("laughter", ["laughter", "giggling", "belly_laugh", "chuckle_chortle", "baby_laughter"]),
    ("siren", ["siren", "police_siren", "ambulance_siren", "fire_engine_siren", "civil_defense_siren", "emergency_vehicle"]),
    ("explosion", ["explosion", "burst_pop"]),
    ("tv", ["television", "radio"]),
  ]

  func request(_ request: SNRequest, didProduce result: SNResult) {
    guard let r = result as? SNClassificationResult else { return }
    let isKws = (request as AnyObject) === kwsRequest
    DispatchQueue.main.async {
      if isKws {
        for c in r.classifications { self.kws[c.identifier] = c.confidence }
      } else {
        var g: [String: Double] = [:]
        for c in r.classifications {
          for (label, ids) in SafeModeListener.groups where ids.contains(c.identifier) { g[label] = max(g[label] ?? 0, c.confidence) }
        }
        self.latest = g
      }
      self.emit()
    }
  }
  func request(_ request: SNRequest, didFailWithError error: Error) { onState(["running": running, "error": error.localizedDescription]) }
  func requestDidComplete(_ request: SNRequest) {}

  private func emit() {
    guard Date().timeIntervalSince(lastEmit) > 0.45 else { return }
    lastEmit = Date()
    let label = latest.max { $0.value < $1.value }
    let distress = max(latest["scream"] ?? 0, 0.85 * (latest["shout"] ?? 0), latest["glass"] ?? 0)
    let kwTop = kws.filter { !["background", "other_speech"].contains($0.key) }.max { $0.value < $1.value }
    onFrame([
      "scream": distress,
      "speaker": speakerScore(),
      "label": (label?.value ?? 0) > 0.3 ? label!.key : "background",
      "loudness": loudHistory.last ?? 0,
      "classes": latest,
      "keyword": (kwTop?.value ?? 0) > 0.5 ? kwTop!.key : NSNull(),
      "keywordConf": kwTop?.value ?? 0,
      // another app on THIS phone is playing audio (video, music). Only a yes/no from iOS — never its content.
      "otherAudio": AVAudioSession.sharedInstance().isOtherAudioPlaying,
      "t": Date().timeIntervalSince1970 * 1000,
    ])
  }
}
