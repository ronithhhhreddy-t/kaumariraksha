// Talk-to-Sakhi dictation. AVAudioEngine → SFSpeechRecognizer with requiresOnDeviceRecognition when the
// language supports it, so what she says never leaves the iPhone. Emits partial and final text plus a
// 0…1 microphone level (for the Sakhi orb) about 15 times a second, and stops by itself after a short
// silence (voice-activity end) or after 30 s. Text only goes to JavaScript; nothing is recorded or stored.
import AVFoundation
import Speech

final class Dictation {
  private let engine = AVAudioEngine()
  private var request: SFSpeechAudioBufferRecognitionRequest?
  private var task: SFSpeechRecognitionTask?
  private var recognizer: SFSpeechRecognizer?
  private var lastText = ""
  private var lastChange = Date()
  private var started = Date()
  private var heardSpeech = false
  private var timer: Timer?
  private var levelAccumulator: Float = 0
  private(set) var running = false
  private let onEvent: ([String: Any]) -> Void

  init(onEvent: @escaping ([String: Any]) -> Void) { self.onEvent = onEvent }

  static func onDeviceSupported(_ locale: String) -> Bool { SFSpeechRecognizer(locale: Locale(identifier: locale))?.supportsOnDeviceRecognition ?? false }

  func start(locale: String, silenceSeconds: Double) throws -> [String: Any] {
    if running { stop(reason: "restart") }
    guard SFSpeechRecognizer.authorizationStatus() == .authorized else { throw NSError(domain: "Dictation", code: 1, userInfo: [NSLocalizedDescriptionKey: "Speech recognition is not allowed. Turn it on in Settings."]) }
    guard let rec = SFSpeechRecognizer(locale: Locale(identifier: locale)) ?? SFSpeechRecognizer(locale: Locale(identifier: "en-IN")), rec.isAvailable else {
      throw NSError(domain: "Dictation", code: 2, userInfo: [NSLocalizedDescriptionKey: "Speech recognition for \(locale) is not available on this iPhone."])
    }
    recognizer = rec
    let session = AVAudioSession.sharedInstance()
    try session.setCategory(.playAndRecord, mode: .measurement, options: [.duckOthers, .defaultToSpeaker, .allowBluetooth])
    try session.setActive(true, options: .notifyOthersOnDeactivation)

    let req = SFSpeechAudioBufferRecognitionRequest()
    req.shouldReportPartialResults = true
    req.requiresOnDeviceRecognition = rec.supportsOnDeviceRecognition // never send her voice to a server when the phone can do it
    if #available(iOS 16, *) { req.addsPunctuation = true }
    request = req

    let input = engine.inputNode
    let format = input.outputFormat(forBus: 0)
    input.removeTap(onBus: 0)
    input.installTap(onBus: 0, bufferSize: 1024, format: format) { [weak self] buf, _ in
      self?.request?.append(buf)
      self?.measure(buf)
    }
    engine.prepare()
    try engine.start()

    lastText = ""; heardSpeech = false; started = Date(); lastChange = Date(); running = true
    task = rec.recognitionTask(with: req) { [weak self] result, error in
      guard let self = self else { return }
      if let r = result {
        let text = r.bestTranscription.formattedString
        if text != self.lastText { self.lastText = text; self.lastChange = Date(); self.heardSpeech = !text.isEmpty }
        self.onEvent(["type": "text", "text": text, "final": r.isFinal, "onDevice": req.requiresOnDeviceRecognition])
        if r.isFinal { self.stop(reason: "final") }
      }
      if error != nil && self.running { self.stop(reason: self.lastText.isEmpty ? "no-speech" : "final") }
    }
    DispatchQueue.main.async {
      self.timer?.invalidate()
      self.timer = Timer.scheduledTimer(withTimeInterval: 0.066, repeats: true) { [weak self] _ in
        guard let self = self, self.running else { return }
        let level = min(1, max(0, self.levelAccumulator))
        self.onEvent(["type": "level", "level": level])
        let quiet = Date().timeIntervalSince(self.lastChange)
        if self.heardSpeech && quiet > silenceSeconds { self.request?.endAudio() }            // she stopped talking
        if !self.heardSpeech && Date().timeIntervalSince(self.started) > 8 { self.stop(reason: "no-speech") }
        if Date().timeIntervalSince(self.started) > 30 { self.request?.endAudio() }          // hard cap
      }
    }
    onEvent(["type": "state", "running": true, "onDevice": req.requiresOnDeviceRecognition, "locale": rec.locale.identifier])
    return ["running": true, "onDevice": req.requiresOnDeviceRecognition, "locale": rec.locale.identifier]
  }

  func stop(reason: String = "user") {
    if !Thread.isMainThread { DispatchQueue.main.async { [weak self] in self?.stop(reason: reason) }; return }
    guard running else { return }
    running = false
    timer?.invalidate(); timer = nil
    engine.inputNode.removeTap(onBus: 0)
    if engine.isRunning { engine.stop() }
    request?.endAudio()
    task?.finish()
    task = nil; request = nil
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    onEvent(["type": "state", "running": false, "reason": reason, "text": lastText])
  }

  private func measure(_ buf: AVAudioPCMBuffer) {
    guard let ch = buf.floatChannelData?[0] else { return }
    let n = Int(buf.frameLength)
    if n == 0 { return }
    var sum: Float = 0
    for i in 0..<n { sum += ch[i] * ch[i] }
    let rms = sqrt(sum / Float(n))
    let db = 20 * log10(max(rms, 1e-6))
    let level = (db + 55) / 45 // −55 dB … −10 dB → 0 … 1
    levelAccumulator = levelAccumulator * 0.6 + max(0, min(1, level)) * 0.4
  }
}
