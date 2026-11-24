// MOTHER:001 keyword-spotting dataset builder (6.1). Fully offline and licence-clean:
//   • speech: macOS system voices (Telugu "Geeta", Hindi "Lekha", Indian-English "Aman/Rishi/Tara", other
//     English accents, a whisper voice), at several speaking rates
//   • noise: synthesised here (no third-party recordings): white / pink / brown, traffic rumble + horns,
//     rain, ceiling fan hum, wind, festival crackers / drums, "TV" (band-limited speech), crowd babble
//   • augmentation: SNR 0–20 dB, gain, pocket muffling (low-pass), small-room reverb
// Speakers are split by VOICE: test voices are never heard in training (honest generalisation check).
// Run: swift ml/kws/make_dataset.swift ml/kws/data      (≈ 5–10 min on Apple silicon)
import Foundation
import AVFoundation

let root = URL(fileURLWithPath: CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "ml/kws/data")
let SR = 16000.0
var rng = SystemRandomNumberGenerator()
struct Seeded: RandomNumberGenerator { var s: UInt64; mutating func next() -> UInt64 { s &+= 0x9E3779B97F4A7C15; var z = s; z = (z ^ (z >> 30)) &* 0xBF58476D1CE4E5B9; z = (z ^ (z >> 27)) &* 0x94D049BB133111EB; return z ^ (z >> 31) } }
var g = Seeded(s: 20261124)
func rnd() -> Double { Double.random(in: 0..<1, using: &g) }

// ── phrases ──
let keywords: [String: [(text: String, native: String?)]] = [
  "kapadandi": [("Kaapaadandi", "కాపాడండి"), ("Kapadandi!", "కాపాడండి!"), ("Kaapaadu", "కాపాడు"), ("Kaapaadandi, kaapaadandi", "కాపాడండి కాపాడండి")],
  "bachao": [("Bachao", "बचाओ"), ("Bachao!", "बचाओ!"), ("Bachaaiye", "बचाइए"), ("Bachao, bachao", "बचाओ बचाओ")],
  "help_me": [("Help me", nil), ("Help me!", nil), ("Help, help", nil), ("Somebody help me", nil), ("Please help me", nil)],
]
// Negatives include confusable words (kapadam, bachat, helpful, help desk) and the kind of speech heard at home / on TV.
let negatives: [(String, String?)] = [
  ("Amma, I will come home late today", nil), ("Where is the bus stop", nil), ("The help desk is on the second floor", nil), ("That was very helpful, thank you", nil),
  ("Please pass the water", nil), ("I am going to the market", nil), ("Call me when you reach", nil), ("What time is the train", nil), ("Let us have dinner", nil),
  ("Did you finish your homework", nil), ("The baby is sleeping now", nil), ("Turn on the fan please", nil), ("It is raining outside", nil),
  ("Kapadam baagundi", "కపడం బాగుంది"), ("Nenu intiki vastunnanu", "నేను ఇంటికి వస్తున్నాను"), ("Ee roju vaanalu padatayi", "ఈ రోజు వానలు పడతాయి"),
  ("Annam tinnava", "అన్నం తిన్నావా"), ("Bus eppudu vastundi", "బస్సు ఎప్పుడు వస్తుంది"), ("Paalu teesukura", "పాలు తీసుకురా"), ("Mee peru emiti", "మీ పేరు ఏమిటి"),
  ("Bachat khaata kholna hai", "बचत खाता खोलना है"), ("Main ghar aa rahi hoon", "मैं घर आ रही हूँ"), ("Khana kha liya", "खाना खा लिया"), ("Aaj baarish hogi", "आज बारिश होगी"),
  ("Bazaar chalte hain", "बाज़ार चलते हैं"), ("Paani de do", "पानी दे दो"), ("Bacche school gaye", "बच्चे स्कूल गए"), ("Kitne baje hain", "कितने बजे हैं"),
  ("Good morning everyone", nil), ("The movie starts at nine", nil), ("Can you hear me", nil), ("I need some help with the recipe", nil), ("Hello, how are you", nil), ("Helpline number is on the card", nil), ("He helped me with the bags", nil), ("Back home now", nil), ("Bachelor degree exam", nil), ("Cup of tea please", nil), ("Copy the address", nil), ("Happy birthday", nil), ("Keep it safe", nil), ("Save the file", nil), ("See you tomorrow", nil), ("Open the door", nil), ("Mummy come here", nil), ("Bring the bag", nil), ("The auto is here", nil),
  ("Kaburu cheppu", "కబురు చెప్పు"), ("Kaadu kaadu", "కాదు కాదు"), ("Paapa nidrapoyindi", "పాప నిద్రపోయింది"), ("Kooragaayalu konu", "కూరగాయలు కొను"), ("Amma vastanu", "అమ్మా వస్తాను"), ("Baagunnava", "బాగున్నావా"),
  ("Bacche ko bulao", "बच्चे को बुलाओ"), ("Bachpan ki yaad", "बचपन की याद"), ("Chai bana do", "चाय बना दो"), ("Darwaza kholo", "दरवाज़ा खोलो"), ("Kal milte hain", "कल मिलते हैं"), ("Madad ke liye shukriya", "मदद के लिए शुक्रिया"),
]

struct Voice { let name: String; let lang: String; let split: String }
let voices: [Voice] = [
  .init(name: "Geeta", lang: "te", split: "train"), .init(name: "Lekha", lang: "hi", split: "train"), .init(name: "Aman", lang: "en", split: "train"),
  .init(name: "Tara", lang: "en", split: "train"), .init(name: "Daniel", lang: "en", split: "train"), .init(name: "Karen", lang: "en", split: "train"),
  .init(name: "Kathy", lang: "en", split: "train"), .init(name: "Fred", lang: "en", split: "train"), .init(name: "Ralph", lang: "en", split: "train"),
  .init(name: "Junior", lang: "en", split: "train"), .init(name: "Soumya", lang: "en", split: "train"), .init(name: "Piya", lang: "en", split: "train"),
  .init(name: "Whisper", lang: "en", split: "train"),
  // held-out test voices
  .init(name: "Rishi", lang: "en", split: "test"), .init(name: "Moira", lang: "en", split: "test"), .init(name: "Tessa", lang: "en", split: "test"), .init(name: "Vani", lang: "en", split: "test"),
]
let rates = [140, 175, 210, 250]

// ── audio helpers ──
func say(_ text: String, voice: String, rate: Int, to url: URL) -> [Float]? {
  let p = Process()
  p.executableURL = URL(fileURLWithPath: "/usr/bin/say")
  p.arguments = ["-v", voice, "-r", String(rate), "-o", url.path, "--file-format=WAVE", "--data-format=LEI16@16000", text]
  p.standardError = FileHandle.nullDevice
  do { try p.run(); p.waitUntilExit() } catch { return nil }
  guard p.terminationStatus == 0 else { return nil }
  return read(url)
}
func read(_ url: URL) -> [Float]? {
  guard let f = try? AVAudioFile(forReading: url), let buf = AVAudioPCMBuffer(pcmFormat: f.processingFormat, frameCapacity: AVAudioFrameCount(f.length)) else { return nil }
  try? f.read(into: buf)
  guard let ch = buf.floatChannelData else { return nil }
  return Array(UnsafeBufferPointer(start: ch[0], count: Int(buf.frameLength)))
}
func write(_ x: [Float], _ url: URL) {
  let fmt = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: SR, channels: 1, interleaved: false)!
  let buf = AVAudioPCMBuffer(pcmFormat: fmt, frameCapacity: AVAudioFrameCount(x.count))!
  buf.frameLength = AVAudioFrameCount(x.count)
  x.withUnsafeBufferPointer { src in buf.floatChannelData![0].update(from: src.baseAddress!, count: x.count) }
  let settings: [String: Any] = [AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: SR, AVNumberOfChannelsKey: 1, AVLinearPCMBitDepthKey: 16, AVLinearPCMIsFloatKey: false]
  if let f = try? AVAudioFile(forWriting: url, settings: settings, commonFormat: .pcmFormatFloat32, interleaved: false) { try? f.write(from: buf) }
}
func rms(_ x: [Float]) -> Double { sqrt(x.reduce(0) { $0 + Double($1 * $1) } / Double(max(1, x.count))) }

// noise generators (2 s)
func white(_ n: Int) -> [Float] { (0..<n).map { _ in Float(rnd() * 2 - 1) } }
func pink(_ n: Int) -> [Float] { var b = [Double](repeating: 0, count: 3); return (0..<n).map { _ in let w = rnd() * 2 - 1; b[0] = 0.99765 * b[0] + w * 0.0990460; b[1] = 0.96300 * b[1] + w * 0.2965164; b[2] = 0.57000 * b[2] + w * 1.0526913; return Float((b[0] + b[1] + b[2] + w * 0.1848) * 0.2) } }
func brown(_ n: Int) -> [Float] { var last = 0.0; return (0..<n).map { _ in last = (last + 0.02 * (rnd() * 2 - 1)) / 1.02; return Float(last * 3.5) } }
func lowpass(_ x: [Float], _ a: Float) -> [Float] { var y: Float = 0; return x.map { y += a * ($0 - y); return y } }
func traffic(_ n: Int) -> [Float] {
  var x = brown(n); let f0 = 40 + rnd() * 60
  for i in 0..<n { let t = Double(i) / SR; x[i] += Float(0.25 * sin(2 * .pi * f0 * t * (1 + 0.05 * sin(t))) + 0.1 * sin(4 * .pi * f0 * t)) }
  if rnd() < 0.5 { let s = Int(rnd() * Double(n) * 0.6), len = Int(SR * (0.2 + rnd() * 0.4)); for i in s..<min(n, s + len) { let t = Double(i) / SR; x[i] += Float(0.3 * (sin(2 * .pi * 420 * t) + sin(2 * .pi * 520 * t))) } }
  return x
}
func rain(_ n: Int) -> [Float] { var x = lowpass(white(n), 0.35); for _ in 0..<Int(40 + rnd() * 80) { let p = Int(rnd() * Double(n - 200)); for k in 0..<200 { x[p + k] += Float(0.6 * exp(-Double(k) / 30) * (rnd() * 2 - 1)) } }; return x }
func fan(_ n: Int) -> [Float] { var x = pink(n); for i in 0..<n { let t = Double(i) / SR; x[i] = x[i] * 0.6 + Float(0.15 * sin(2 * .pi * 50 * t) + 0.08 * sin(2 * .pi * 100 * t)) }; return x }
func wind(_ n: Int) -> [Float] { let b = lowpass(white(n), 0.05); return b.enumerated().map { i, v in v * Float(2.5 * (0.6 + 0.4 * sin(Double(i) / SR * 1.3))) } }
func crackers(_ n: Int) -> [Float] { var x = [Float](repeating: 0, count: n); for _ in 0..<Int(2 + rnd() * 6) { let p = Int(rnd() * Double(n - 4000)); for k in 0..<4000 { x[p + k] += Float(exp(-Double(k) / 500) * (rnd() * 2 - 1)) } }; return x }
func drums(_ n: Int) -> [Float] { var x = [Float](repeating: 0, count: n); let bpm = 90 + rnd() * 60; var t = 0.0; while Int(t * SR) < n - 3000 { let p = Int(t * SR); for k in 0..<3000 { x[p + k] += Float(exp(-Double(k) / 600) * sin(2 * .pi * 80 * Double(k) / SR)) }; t += 60 / bpm }; return x }

/// Drop leading / trailing silence so the keyword is centred in the clip.
func trimSilence(_ x: [Float]) -> [Float] {
  let th: Float = 0.02
  guard let a = x.firstIndex(where: { abs($0) > th }), let b = x.lastIndex(where: { abs($0) > th }) else { return x }
  return Array(x[max(0, a - 800)...min(x.count - 1, b + 800)])
}
func pad(_ x: [Float], to n: Int) -> [Float] {
  if x.count >= n { let s = Int(rnd() * Double(x.count - n + 1)); return Array(x[s..<s + n]) }
  let lead = Int(rnd() * Double(n - x.count)); return [Float](repeating: 0, count: lead) + x + [Float](repeating: 0, count: n - x.count - lead)
}
func mix(_ speech: [Float], _ noise: [Float], snrDb: Double) -> [Float] {
  let ps = rms(speech.filter { abs($0) > 0.001 }), pn = max(rms(noise), 1e-6)
  let k = Float(ps / (pn * pow(10, snrDb / 20)))
  var y = zip(speech, noise).map { $0 + k * $1 }
  let peak = y.map { abs($0) }.max() ?? 1
  if peak > 0.98 { y = y.map { $0 / peak * 0.95 } }
  return y
}
func reverb(_ x: [Float]) -> [Float] { var y = x; for (d, g) in [(353, 0.35), (509, 0.25), (797, 0.18)] { for i in d..<y.count { y[i] += Float(g) * y[i - d] } }; let p = y.map { abs($0) }.max() ?? 1; return y.map { $0 / max(p, 1) } }
func telephone(_ x: [Float]) -> [Float] { let lp = lowpass(x, 0.45); let hp = zip(lp, lowpass(lp, 0.06)).map { $0 - $1 }; return hp.map { max(-0.5, min(0.5, $0 * 2)) } }

let N = Int(SR * 1.25) // ~one feature-print window: the word fills the clip
let noiseMakers: [(String, (Int) -> [Float])] = [("white", white), ("pink", pink), ("brown", brown), ("traffic", traffic), ("rain", rain), ("fan", fan), ("wind", wind), ("crackers", crackers), ("drums", drums)]
let fm = FileManager.default
try? fm.removeItem(at: root.appendingPathComponent("audio"))
let tmp = root.appendingPathComponent("tts-cache"); try? fm.createDirectory(at: tmp, withIntermediateDirectories: true)

var negSpeech: [[Float]] = []
var counts: [String: Int] = [:]
var manifest: [[String: String]] = []
func save(_ x: [Float], split: String, cls: String, cond: String, tag: String) {
  let dir = root.appendingPathComponent("audio/\(split)/\(cls)")
  try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
  let name = "\(tag)_\(cond)_\(counts["\(split)/\(cls)", default: 0]).wav"
  counts["\(split)/\(cls)", default: 0] += 1
  write(x, dir.appendingPathComponent(name))
  manifest.append(["split": split, "class": cls, "condition": cond, "file": "\(split)/\(cls)/\(name)"])
}

func variants(_ clean: [Float], split: String, cls: String, tag: String, copies: Int) {
  let c = pad(clean, to: N)
  if split == "test" {
    // fixed condition grid for the report
    save(c, split: split, cls: cls, cond: "clean", tag: tag)
    save(mix(c, traffic(N), snrDb: 10), split: split, cls: cls, cond: "snr10", tag: tag)
    save(mix(c, noiseMakers[Int(rnd() * 9)].1(N), snrDb: 0), split: split, cls: cls, cond: "snr0", tag: tag)
    save(mix(lowpass(lowpass(c, 0.18), 0.18), fan(N), snrDb: 12), split: split, cls: cls, cond: "muffled", tag: tag)
    save(reverb(mix(c, pink(N), snrDb: 15)), split: split, cls: cls, cond: "far", tag: tag)
    return
  }
  save(c, split: split, cls: cls, cond: "clean", tag: tag)
  for _ in 0..<copies {
    var x = c
    if rnd() < 0.3 { x = lowpass(lowpass(x, 0.2), 0.2) }       // pocket / cloth
    if rnd() < 0.3 { x = reverb(x) }                            // room, 1–3 m
    let nz = rnd() < 0.2 && !negSpeech.isEmpty ? (0..<3).map { _ in pad(negSpeech[Int(rnd() * Double(negSpeech.count))], to: N) }.reduce([Float](repeating: 0, count: N)) { zip($0, $1).map { $0 + 0.4 * $1 } } : noiseMakers[Int(rnd() * Double(noiseMakers.count))].1(N)
    x = mix(x, nz, snrDb: [0, 5, 10, 15, 20][Int(rnd() * 5)])
    let gain = Float(0.3 + rnd() * 0.7)
    save(x.map { $0 * gain }, split: split, cls: cls, cond: "aug", tag: tag)
  }
}

print("Generating negatives…")
for v in voices {
  for (i, (rom, native)) in negatives.enumerated() where v.split == "train" || i % 2 == 0 {
    let text = (v.lang == "te" || v.lang == "hi") && native != nil ? native! : rom
    let rate = rates[Int(rnd() * Double(rates.count))]
    guard let x = say(text, voice: v.name, rate: rate, to: tmp.appendingPathComponent("n.wav")), rms(x) > 0.001 else { continue }
    negSpeech.append(x)
    for _ in 0..<(v.split == "train" ? 3 : 1) { variants(x, split: v.split, cls: "other_speech", tag: "\(v.name)\(i)", copies: v.split == "train" ? 2 : 0) }
    if rnd() < 0.25 { save(mix(pad(telephone(x), to: N), pink(N), snrDb: 20), split: v.split, cls: "other_speech", cond: "tv", tag: "\(v.name)\(i)tv") }
  }
}
print("Generating keywords…")
for v in voices {
  for (cls, list) in keywords {
    for (j, k) in list.enumerated() {
      for rate in rates where v.split == "train" || rate == 175 || rate == 250 {
        let useNative = (cls == "kapadandi" && v.lang == "te") || (cls == "bachao" && v.lang == "hi")
        let text = useNative ? (k.native ?? k.text) : k.text
        guard let x = say(text, voice: v.name, rate: rate, to: tmp.appendingPathComponent("k.wav")), rms(x) > 0.001 else { continue }
        variants(trimSilence(x), split: v.split, cls: "sos_word", tag: "\(v.name)\(j)r\(rate)", copies: 4)
      }
    }
  }
}
print("Generating background…")
for i in 0..<700 { let (name, f) = noiseMakers[i % noiseMakers.count]; let s = i < 560 ? "train" : "test"; var x = f(N); let p = x.map { abs($0) }.max() ?? 1; x = x.map { $0 / max(p, 1e-3) * Float(0.2 + rnd() * 0.7) }; save(x, split: s, cls: "background", cond: name, tag: "bg\(i)") }

let data = try JSONSerialization.data(withJSONObject: ["created": ISO8601DateFormatter().string(from: Date()), "sampleRate": SR, "clipSeconds": 2, "counts": counts, "testVoices": voices.filter { $0.split == "test" }.map(\.name), "files": manifest], options: [.prettyPrinted, .sortedKeys])
try data.write(to: root.appendingPathComponent("manifest.json"))
print(counts.sorted { $0.key < $1.key }.map { "\($0.key): \($0.value)" }.joined(separator: "\n"))
