// FusionEngine — Swift port of packages/core/src/fusion.ts (the false-alarm filter). Sensors and models
// only produce signals; this deterministic function decides. Checked against packages/core/test-vectors/
// fusion.json by XCTest, so the watch and the phone always agree.
import Foundation

public struct SoundFrame: Codable, Equatable {
  public var scream: Double?
  public var speaker: Double?
  public var label: String?
  public var loudness: Double?
  public init(scream: Double? = nil, speaker: Double? = nil, label: String? = nil, loudness: Double? = nil) {
    self.scream = scream; self.speaker = speaker; self.label = label; self.loudness = loudness
  }
}
public struct SoundEvent: Codable { public var t: Double; public var loudness: Double? }
public struct MotionInput: Codable {
  public var peakG: Double?; public var running: Bool?; public var freefallImpact: Bool?; public var fall: Bool?; public var stillForS: Double?
  public init(peakG: Double? = nil, running: Bool? = nil, freefallImpact: Bool? = nil, fall: Bool? = nil, stillForS: Double? = nil) {
    self.peakG = peakG; self.running = running; self.freefallImpact = freefallImpact; self.fall = fall; self.stillForS = stillForS
  }
}
public struct ContextInput: Codable {
  public var night: Bool?; public var score: Double?; public var offRoute: Bool?; public var awayFromHome: Bool?; public var atHome: Bool?
  public init(night: Bool? = nil, score: Double? = nil, offRoute: Bool? = nil, awayFromHome: Bool? = nil, atHome: Bool? = nil) {
    self.night = night; self.score = score; self.offRoute = offRoute; self.awayFromHome = awayFromHome; self.atHome = atHome
  }
}
public struct PhysioInput: Codable {
  public var hr: Double?; public var baseline: Double?; public var elevatedForS: Double?; public var cadence: Double?; public var motionEnergy: Double?
  public var lostAfterFall: Bool?; public var dropAfterFall: Bool?; public var sosButton: Bool?; public var fallFlag: Bool?
  public init(hr: Double? = nil, baseline: Double? = nil, elevatedForS: Double? = nil, cadence: Double? = nil, motionEnergy: Double? = nil, lostAfterFall: Bool? = nil, dropAfterFall: Bool? = nil, sosButton: Bool? = nil, fallFlag: Bool? = nil) {
    self.hr = hr; self.baseline = baseline; self.elevatedForS = elevatedForS; self.cadence = cadence; self.motionEnergy = motionEnergy
    self.lostAfterFall = lostAfterFall; self.dropAfterFall = dropAfterFall; self.sosButton = sosButton; self.fallFlag = fallFlag
  }
}
public struct FusionInput: Codable {
  public var frames: [SoundFrame]?; public var events: [SoundEvent]?; public var motion: MotionInput?; public var context: ContextInput?
  public var physio: PhysioInput?; public var phonePlaying: Bool?; public var festival: Bool?; public var kind: String?; public var now: Double?
  public init(frames: [SoundFrame]? = nil, motion: MotionInput? = nil, context: ContextInput? = nil, physio: PhysioInput? = nil, phonePlaying: Bool? = nil, festival: Bool? = nil) {
    self.frames = frames; self.motion = motion; self.context = context; self.physio = physio; self.phonePlaying = phonePlaying; self.festival = festival
  }
}

public enum FusionDecision: String, Codable { case ignore, checkin, countdown, sos }
public enum IncidentKind: String, Codable { case safety, medical }

public struct FusionResult: Equatable {
  public var sound: Bool; public var speakerPenalty: Bool; public var repeated: Bool; public var motion: Bool; public var context: Bool; public var physio: Bool
  public var signals: Int; public var decision: FusionDecision; public var kind: IncidentKind; public var reasons: [String]
}

public enum FusionEngine {
  static let nonDistress: Set<String> = ["baby_cry", "laughter", "music", "tv", "speech", "background", "cheering"]
  static let domestic: Set<String> = ["shout", "argument", "glass"]

  public static func isNight(_ d: Date = Date()) -> Bool { let h = Calendar.current.component(.hour, from: d); return h >= 21 || h < 5 }

  static func counts(_ f: SoundFrame) -> Bool { (f.scream ?? 0) >= 0.5 && !nonDistress.contains(f.label ?? "") }
  public static func soundSignal(_ frames: [SoundFrame]) -> Bool { frames.suffix(3).filter(counts).count >= 2 }
  public static func speakerPenalty(_ frames: [SoundFrame], phonePlaying: Bool) -> Bool {
    if phonePlaying { return true }
    let last = frames.suffix(3)
    if last.isEmpty { return false }
    return last.filter { ($0.speaker ?? 0) >= 0.3 || $0.label == "tv" || $0.label == "music" }.count >= 2
  }
  public static func repeatedPattern(_ events: [SoundEvent], now: Double) -> Bool {
    let recent = events.filter { now - $0.t <= 300_000 }
    if recent.count <= 3 { return false }
    let l = recent.map { $0.loudness ?? 0 }
    let mean = l.reduce(0, +) / Double(l.count)
    let sd = sqrt(l.reduce(0) { $0 + ($1 - mean) * ($1 - mean) } / Double(l.count))
    return mean > 0 ? sd / mean < 0.25 : true
  }
  public static func motionSignal(_ m: MotionInput) -> Bool { (m.peakG ?? 0) > 2.5 || (m.running ?? false) || (m.freefallImpact ?? false) || (m.fall ?? false) }
  public static func contextSignal(_ c: ContextInput, date: Date = Date()) -> Bool {
    (c.night ?? isNight(date)) || ((c.score ?? 100) < 45 && c.score != nil) || (c.offRoute ?? false) || (c.awayFromHome ?? false)
  }
  static func high(_ p: PhysioInput) -> Bool { guard let hr = p.hr, let b = p.baseline, b > 0 else { return false }; return hr > b + 40 || hr > 1.5 * b }
  public static func hrSpikeAtRest(_ p: PhysioInput) -> Bool { high(p) && (p.elevatedForS ?? 0) >= 20 && (p.cadence ?? 0) < 60 && (p.motionEnergy ?? 0) < 0.35 }
  public static func looksLikeExercise(_ p: PhysioInput) -> Bool { high(p) && ((p.cadence ?? 0) >= 100 || (p.motionEnergy ?? 0) >= 0.6) }
  public static func physioSignal(_ p: PhysioInput, _ m: MotionInput) -> Bool {
    let afterFall = ((m.fall ?? false) || (m.freefallImpact ?? false) || (p.fallFlag ?? false)) && ((p.lostAfterFall ?? false) || (p.dropAfterFall ?? false))
    return hrSpikeAtRest(p) || afterFall
  }

  public static func evaluate(_ input: FusionInput, date: Date = Date()) -> FusionResult {
    let frames = input.frames ?? [], motion = input.motion ?? MotionInput(), context = input.context ?? ContextInput(), physio = input.physio ?? PhysioInput()
    let kindLabel = input.kind ?? frames.last?.label
    var reasons: [String] = []
    if physio.sosButton == true {
      return FusionResult(sound: false, speakerPenalty: false, repeated: false, motion: false, context: false, physio: true, signals: 1, decision: .sos, kind: .safety, reasons: ["Wearable SOS button pressed"])
    }
    var sound = soundSignal(frames)
    let penalty = speakerPenalty(frames, phonePlaying: input.phonePlaying ?? false)
    let repeated = repeatedPattern(input.events ?? [], now: input.now ?? date.timeIntervalSince1970 * 1000)
    if (input.festival ?? false) && (kindLabel == "gunshot" || kindLabel == "cracker") { sound = false }
    let soundCounts = sound && !penalty && !repeated
    if sound && penalty { reasons.append("Ignored: speaker audio (TV / radio / music)") }
    if sound && repeated { reasons.append("Ignored: repeating pattern (likely a movie)") }
    if soundCounts { reasons.append("Distress sound") }
    let mot = motionSignal(motion)
    let ctx = contextSignal(context, date: date)
    let phy = physioSignal(physio, motion)
    if phy { reasons.append(hrSpikeAtRest(physio) ? "Heart rate spike while still" : "Heart-rate signal changed after a fall") }
    else if looksLikeExercise(physio) { reasons.append("High heart rate with steps — looks like exercise") }
    let signals = (soundCounts ? 1 : 0) + (mot ? 1 : 0) + (ctx ? 1 : 0) + (phy ? 1 : 0)
    let fallStill = ((motion.fall ?? false) || (motion.freefallImpact ?? false) || (physio.fallFlag ?? false)) && (motion.stillForS ?? 0) >= 30
    let isDomestic = soundCounts && domestic.contains(kindLabel ?? "") && (context.atHome ?? false) && !mot && !phy

    var decision = FusionDecision.ignore
    var kind = IncidentKind.safety
    if isDomestic { decision = .checkin; reasons.append("Argument or breaking glass at home — check-in first") }
    else if signals >= 2 { decision = .countdown; if fallStill && !soundCounts { kind = .medical } }
    else if fallStill { decision = .checkin; kind = .medical; reasons.append("Fall and no movement for 30 s") }
    else if phy && !soundCounts && !mot { decision = .checkin; reasons.append("Heart rate alone never starts an SOS — gentle check-in") }
    return FusionResult(sound: sound, speakerPenalty: penalty, repeated: repeated, motion: mot, context: ctx, physio: phy, signals: signals, decision: decision, kind: kind, reasons: reasons)
  }
}
