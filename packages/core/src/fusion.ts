// Smart false-alarm filter ("fusion engine"). AI models and sensors only produce SIGNALS; this
// deterministic, unit-tested function decides what happens. It is ported 1:1 to Swift (WatchCore) and
// checked against shared JSON test vectors (packages/core/test-vectors/fusion.json).
//
// Four independent signals:
//   sound    scream/keyword score ≥ 0.5 in 2 of the last 3 frames, not speaker-like, not a repeating movie
//   motion   > 2.5 g spike, running, or free-fall followed by impact
//   context  night (21:00–05:00), safety score < 45, off route, or away from home
//   physio   heart rate > baseline + 40 (or > 1.5 × baseline) for ≥ 20 s while steps and movement are low,
//            or the heart-rate signal stops right after a fall
//
// Decision:
//   wearable / watch SOS button           → 'sos' (immediate, the user pressed it)
//   ≥ 2 signals                           → 'countdown' (10 s, cancellable with the normal PIN)
//   fall + no movement for 30 s           → 'checkin' (medical): "Are you okay?" → no answer → medical SOS
//   argument / glass break at home (DV)   → 'checkin', escalates to countdown if unanswered
//   physio alone (panic attack, stairs)   → 'checkin' (gentle), never an SOS
//   anything else                         → 'ignore'
// Festival mode: a gunshot-like bang alone never counts as sound.

export interface SoundFrame {
  /** 0..1 distress score (model "scream" class, or the frequency-band rule as fallback) */
  scream?: number;
  /** 0..1 how much this sounds like a TV / phone speaker (replay model, or the rule) */
  speaker?: number;
  /** top class from the sound model, e.g. 'scream' | 'crying' | 'shout' | 'glass' | 'gunshot' | 'speech' | 'music' | 'tv' */
  label?: string;
  loudness?: number;
}
export interface SoundEvent { t: number; loudness?: number; label?: string }
export interface MotionInput {
  peakG?: number;
  running?: boolean;
  freefallImpact?: boolean;
  /** a fall was detected (phone free-fall + impact, or the watch's fall API) */
  fall?: boolean;
  /** seconds without meaningful movement since the fall */
  stillForS?: number;
}
export interface ContextInput {
  night?: boolean;
  date?: Date;
  score?: number | null;
  offRoute?: boolean;
  awayFromHome?: boolean;
  atHome?: boolean;
}
export interface PhysioInput {
  /** current heart rate, bpm */
  hr?: number | null;
  /** personal resting baseline, bpm (from HealthKit / Health Connect, or a calm minute in onboarding) */
  baseline?: number | null;
  /** seconds the HR has stayed above the threshold */
  elevatedForS?: number;
  /** steps per minute right now */
  cadence?: number;
  /** accelerometer energy, 0..1 (0 = still, 1 = vigorous) */
  motionEnergy?: number;
  /** HR samples stopped arriving after a detected fall (watch removed, or worse) */
  lostAfterFall?: boolean;
  /** HR dropped sharply after a fall */
  dropAfterFall?: boolean;
  /** the wearable's SOS button was pressed */
  sosButton?: boolean;
  /** the wearable reported a fall flag */
  fallFlag?: boolean;
}
export interface FusionInput {
  frames?: SoundFrame[];
  events?: SoundEvent[];
  motion?: MotionInput;
  context?: ContextInput;
  physio?: PhysioInput;
  phonePlaying?: boolean;
  festival?: boolean;
  /** kind of the loudest sound in this window (legacy field) */
  kind?: string;
  now?: number;
}
export type FusionDecision = 'ignore' | 'checkin' | 'countdown' | 'sos';
export interface FusionResult {
  sound: boolean;
  speakerPenalty: boolean;
  repeated: boolean;
  motion: boolean;
  context: boolean;
  physio: boolean;
  signals: number;
  decision: FusionDecision;
  kind: 'safety' | 'medical';
  reasons: string[];
}

export const isNight = (d: Date = new Date()): boolean => { const h = d.getHours(); return h >= 21 || h < 5; };

/** Sound-model classes that never count as a distress sound for a safety SOS. */
export const NON_DISTRESS_LABELS = new Set(['baby_cry', 'laughter', 'music', 'tv', 'speech', 'background', 'cheering']);
/** Classes that, at home and on their own, call for a check-in rather than a countdown. */
export const DOMESTIC_LABELS = new Set(['shout', 'argument', 'glass']);

const counts = (f: SoundFrame) => (f.scream || 0) >= 0.5 && !NON_DISTRESS_LABELS.has(String(f.label));

export function soundSignal(frames: SoundFrame[] = []): boolean {
  return frames.slice(-3).filter(counts).length >= 2;
}

/** TV / radio / music: speaker-like frames or the phone itself playing media. */
export function speakerPenalty(frames: SoundFrame[] = [], { phonePlaying = false } = {}): boolean {
  if (phonePlaying) return true;
  const last = frames.slice(-3);
  if (!last.length) return false;
  return last.filter((f) => (f.speaker || 0) >= 0.3 || f.label === 'tv' || f.label === 'music').length >= 2;
}

/** Movies: > 3 scream events in 5 minutes at a similar loudness. */
export function repeatedPattern(events: SoundEvent[] = [], now: number = Date.now()): boolean {
  const recent = events.filter((e) => now - e.t <= 5 * 60_000);
  if (recent.length <= 3) return false;
  const l = recent.map((e) => e.loudness || 0);
  const mean = l.reduce((a, b) => a + b, 0) / l.length;
  const sd = Math.sqrt(l.reduce((a, b) => a + (b - mean) ** 2, 0) / l.length);
  return mean > 0 ? sd / mean < 0.25 : true;
}

export function motionSignal(m: MotionInput = {}): boolean {
  return Boolean((m.peakG || 0) > 2.5 || m.running || m.freefallImpact || m.fall);
}

export function contextSignal(c: ContextInput = {}): boolean {
  const night = c.night ?? isNight(c.date);
  return Boolean(night || (c.score != null && c.score < 45) || c.offRoute || c.awayFromHome);
}

/** HR spike that is NOT exercise: above baseline + 40 (or 1.5×) for ≥ 20 s with low steps and movement. */
export function hrSpikeAtRest(p: PhysioInput = {}): boolean {
  if (p.hr == null || !p.baseline) return false;
  const high = p.hr > p.baseline + 40 || p.hr > 1.5 * p.baseline;
  const sustained = (p.elevatedForS || 0) >= 20;
  const resting = (p.cadence ?? 0) < 60 && (p.motionEnergy ?? 0) < 0.35;
  return high && sustained && resting;
}

/** Exercise: high HR together with high cadence or motion. Used to explain why nothing fired. */
export function looksLikeExercise(p: PhysioInput = {}): boolean {
  if (p.hr == null || !p.baseline) return false;
  const high = p.hr > p.baseline + 40 || p.hr > 1.5 * p.baseline;
  return high && ((p.cadence ?? 0) >= 100 || (p.motionEnergy ?? 0) >= 0.6);
}

export function physioSignal(p: PhysioInput = {}, m: MotionInput = {}): boolean {
  const afterFall = Boolean((m.fall || m.freefallImpact || p.fallFlag) && (p.lostAfterFall || p.dropAfterFall));
  return hrSpikeAtRest(p) || afterFall;
}

export function evaluate(input: FusionInput = {}): FusionResult {
  const { frames = [], events = [], motion = {}, context = {}, physio = {}, phonePlaying = false, festival = false } = input;
  const kindLabel = input.kind ?? frames.at(-1)?.label;
  const reasons: string[] = [];

  // The user pressed the wearable / watch SOS button: that is a direct request, not a guess.
  if (physio.sosButton) {
    return { sound: false, speakerPenalty: false, repeated: false, motion: false, context: false, physio: true, signals: 1, decision: 'sos', kind: 'safety', reasons: ['Wearable SOS button pressed'] };
  }

  let sound = soundSignal(frames);
  const penalty = speakerPenalty(frames, { phonePlaying });
  const repeated = repeatedPattern(events, input.now);
  if (festival && (kindLabel === 'gunshot' || kindLabel === 'cracker')) sound = false;
  const soundCounts = sound && !penalty && !repeated;
  if (sound && penalty) reasons.push('Ignored: speaker audio (TV / radio / music)');
  if (sound && repeated) reasons.push('Ignored: repeating pattern (likely a movie)');
  if (soundCounts) reasons.push('Distress sound');

  const mot = motionSignal(motion);
  if (mot) reasons.push(motion.fall || motion.freefallImpact ? 'Phone fell / snatched' : motion.running ? 'Running' : 'Sudden movement');

  const ctx = contextSignal(context);
  if (ctx) {
    const parts: string[] = [];
    if (context.night ?? isNight(context.date)) parts.push('night');
    if (context.score != null && context.score < 45) parts.push('red zone');
    if (context.offRoute) parts.push('off route');
    if (context.awayFromHome) parts.push('away from home');
    reasons.push(`Context: ${parts.join(', ')}`);
  }

  const phy = physioSignal(physio, motion);
  if (phy) reasons.push(hrSpikeAtRest(physio) ? 'Heart rate spike while still' : 'Heart-rate signal changed after a fall');
  else if (looksLikeExercise(physio)) reasons.push('High heart rate with steps — looks like exercise');

  const signals = Number(soundCounts) + Number(mot) + Number(ctx) + Number(phy);
  const fallStill = Boolean((motion.fall || motion.freefallImpact || physio.fallFlag) && (motion.stillForS || 0) >= 30);

  // Argument / breaking glass at home, with no movement or heart-rate signal: ask first (DV case).
  const domestic = soundCounts && DOMESTIC_LABELS.has(String(kindLabel)) && Boolean(context.atHome) && !mot && !phy;

  let decision: FusionDecision = 'ignore';
  let kind: 'safety' | 'medical' = 'safety';
  if (domestic) {
    decision = 'checkin';
    reasons.push('Argument or breaking glass at home — gentle check-in first, then countdown if no answer');
  } else if (signals >= 2) {
    decision = 'countdown';
    if (fallStill && !soundCounts) kind = 'medical';
  } else if (fallStill) {
    decision = 'checkin';
    kind = 'medical';
    reasons.push('Fall and no movement for 30 s');
  } else if (phy && !soundCounts && !mot) {
    decision = 'checkin';
    reasons.push('Heart rate alone never starts an SOS — gentle check-in');
  }
  return { sound, speakerPenalty: penalty, repeated, motion: mot, context: ctx, physio: phy, signals, decision, kind, reasons };
}
