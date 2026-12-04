// Sound pipeline (v4): turns microphone classifier output into a decision with an explicit confidence, so a
// loud noise is never treated as an emergency on its own. Pure TypeScript, shared by the iPhone Safe Mode and
// the web Safe Mode; the decision is only a PROPOSAL — the SOS coordinator still runs the countdown / PIN.
//
//   Stage 1  event detection   frames well above the room's baseline, or a classifier class above threshold
//   Stage 2  classification    → honest category: possible scream · distress call · gunshot-like acoustic event ·
//                                explosion-like · glass breaking · struggle-like impacts · siren · crowd · speech ·
//                                music · laughter · uncertain. Never "a gunshot" — a phone microphone can't know that.
//   Stage 3  context           media signals: another app on THIS phone playing audio (OS flag only), speaker-like
//                                spectrum (no bass, flat loudness), a repeating pattern (films), laughter around the
//                                event (comedy), what the on-device transcript says (TV words, jokes), sirens
//   Stage 4  fusion            the existing fusion engine (fusion.ts): sound + motion + time/place + heart rate
//   Stage 5  confidence        a 0..1 score with the reasons that moved it up or down
//   Stage 6  decision          low → ignore (optional local diagnostic) · medium → discreet "Are you okay?" check-in
//                                · high → the cancellable countdown. Media context caps the decision at a check-in.
//   Stage 7  coordinator       the app calls the SOS coordinator; an explicit SOS word / code word follows its own
//                                policy (keyword → countdown, code word → silent SOS) and never depends on this score.
// This is probabilistic. It cannot tell a funny scream from a serious one by pitch or loudness, and it says so.
import { evaluate, type FusionInput, type FusionResult, type SoundFrame } from './fusion.ts';

export type SoundCategory =
  | 'possible_scream' | 'distress_call' | 'gunshot_like' | 'explosion_like' | 'glass_break' | 'struggle_like' | 'siren'
  | 'crowd' | 'speech' | 'music' | 'laughter' | 'uncertain' | 'quiet';
export const CATEGORY_LABEL: Record<SoundCategory, string> = {
  possible_scream: 'Possible scream', distress_call: 'Possible distress call', gunshot_like: 'Gunshot-like acoustic event',
  explosion_like: 'Explosion-like sound', glass_break: 'Possible glass breaking', struggle_like: 'Possible struggle (impacts)',
  siren: 'Emergency siren', crowd: 'Crowd / background noise', speech: 'Speech', music: 'Music', laughter: 'Laughter',
  uncertain: 'Uncertain sound event', quiet: 'Quiet',
};
/** Categories that can count as possible distress (the rest are context only). */
export const DISTRESS: ReadonlySet<SoundCategory> = new Set(['possible_scream', 'distress_call', 'gunshot_like', 'explosion_like', 'glass_break', 'struggle_like']);

export interface PipelineFrame extends SoundFrame {
  /** per-class scores from the device classifier (iOS SoundAnalysis groups / web band rules) */
  classes?: Record<string, number>;
  /** another app on this phone is playing audio (iOS AVAudioSession.isOtherAudioPlaying) */
  otherAudio?: boolean;
  /** keyword model hit (Kapadandi / Bachao / Help me) and its confidence */
  keyword?: string | null;
  keywordConf?: number;
  t?: number;
}
export interface PipelineContext {
  /** last few seconds of the on-device transcript, if speech recognition is on */
  transcript?: string;
  motion?: FusionInput['motion'];
  context?: FusionInput['context'];
  physio?: FusionInput['physio'];
  festival?: boolean;
  /** she touched the screen in the last 20 s (she is using the phone — likely fine, or watching something) */
  recentInteraction?: boolean;
  now?: number;
}
export type Tier = 'low' | 'medium' | 'high';
export type SoundDecision = 'ignore' | 'checkin' | 'countdown';
export interface PipelineResult {
  event: boolean;
  category: SoundCategory;
  label: string;
  media: { likely: boolean; score: number; reasons: string[] };
  fusion: FusionResult;
  confidence: number;
  tier: Tier;
  decision: SoundDecision;
  reasons: string[];
}

const max = (o: Record<string, number> | undefined, ...ks: string[]) => Math.max(0, ...ks.map((k) => o?.[k] ?? 0));

/** Stage 2: the most likely category for one frame, with honest names. */
export function classify(f: PipelineFrame): { category: SoundCategory; score: number } {
  const c = f.classes ?? {};
  const cands: [SoundCategory, number][] = [
    ['possible_scream', Math.max(max(c, 'scream'), f.label === 'scream' ? f.scream ?? 0 : 0)],
    ['distress_call', Math.max(max(c, 'shout') * 0.9, f.keyword ? (f.keywordConf ?? 0) : 0)],
    ['gunshot_like', max(c, 'gunshot')],
    ['explosion_like', max(c, 'explosion', 'cracker') * 0.9],
    ['glass_break', max(c, 'glass')],
    ['struggle_like', max(c, 'impact') * 0.8],
    ['siren', max(c, 'siren')],
    ['laughter', max(c, 'laughter')],
    ['music', max(c, 'music', 'tv')],
    ['speech', max(c, 'speech')],
  ];
  if (!f.classes && (f.scream ?? 0) > 0) cands.push(['possible_scream', f.scream ?? 0]);
  const [category, score] = cands.reduce((a, b) => (b[1] > a[1] ? b : a), ['quiet', 0] as [SoundCategory, number]);
  if (score < 0.3) return { category: (f.loudness ?? 0) > 2.5 ? 'uncertain' : 'quiet', score };
  return { category, score };
}

const MEDIA_WORDS = /\b(serial|episode|movie|film|tv|television|channel|news|youtube|reel|song|cartoon|trailer|scene|commercial|advert|game|level|subscribe)\b|(సినిమా|సీరియల్|फ़िल्म|फिल्म|सीरियल)/i;
const JOKE_WORDS = /\b(lol|haha+|hehe|just kidding|joking|kidding|prank|for fun|acting|pretend)\b/i;

/** Stage 3: how likely the sound comes from media or play, from the signals we are allowed to use. */
export function mediaContext(frames: PipelineFrame[], ctx: PipelineContext = {}, events: { t: number; loudness?: number }[] = []): { likely: boolean; score: number; reasons: string[] } {
  const last = frames.slice(-6);
  const reasons: string[] = [];
  let s = 0;
  if (last.some((f) => f.otherAudio)) { s += 0.55; reasons.push('another app on this phone is playing audio'); }
  const speakerish = last.filter((f) => (f.speaker ?? 0) >= 0.3 || f.label === 'tv' || f.label === 'music').length;
  if (speakerish >= 2) { s += 0.35; reasons.push('sounds like a speaker (little bass, flat loudness)'); }
  if (last.filter((f) => max(f.classes, 'laughter') >= 0.4).length >= 1) { s += 0.25; reasons.push('laughter around the sound (comedy?)'); }
  if (last.filter((f) => max(f.classes, 'music', 'tv') >= 0.4).length >= 2) { s += 0.2; reasons.push('music / TV sound in the background'); }
  const now = ctx.now ?? Date.now();
  const recent = events.filter((e) => now - e.t <= 5 * 60_000);
  if (recent.length > 3) {
    const l = recent.map((e) => e.loudness ?? 0); const mean = l.reduce((a, b) => a + b, 0) / l.length;
    const sd = Math.sqrt(l.reduce((a, b) => a + (b - mean) ** 2, 0) / l.length);
    if (mean === 0 || sd / mean < 0.25) { s += 0.3; reasons.push('the same scream keeps repeating at the same loudness (film?)'); }
  }
  if (ctx.transcript && MEDIA_WORDS.test(ctx.transcript)) { s += 0.2; reasons.push('speech mentions TV / a film'); }
  if (ctx.transcript && JOKE_WORDS.test(ctx.transcript)) { s += 0.2; reasons.push('speech sounds like a joke or a game'); }
  if (ctx.recentInteraction) { s += 0.1; reasons.push('she is using the phone right now'); }
  const score = Math.min(1, s);
  return { likely: score >= 0.5, score: +score.toFixed(2), reasons };
}

export const TIERS = { medium: 0.45, high: 0.7 } as const;
/** Category → the label names the fusion engine's rules know (DV check-in: shout / glass at home). */
const FUSION_LABEL: Partial<Record<SoundCategory, string>> = { possible_scream: 'scream', distress_call: 'shout', glass_break: 'glass', struggle_like: 'impact', gunshot_like: 'gunshot', explosion_like: 'cracker', music: 'music', laughter: 'laughter', speech: 'speech' };

/** Stages 1–6 for the latest frame. `frames` is the rolling window (oldest first, newest last). */
export function runPipeline(frames: PipelineFrame[], ctx: PipelineContext = {}, events: { t: number; loudness?: number }[] = []): PipelineResult {
  const cur = frames.at(-1) ?? {};
  const { category, score } = classify(cur);
  // Stage 1: an event is a distress-like class above threshold, or a very loud frame
  const event = (DISTRESS.has(category) && score >= 0.5) || (cur.loudness ?? 0) > 4;
  const media = mediaContext(frames, ctx, events);
  // Stage 4: the existing fusion engine sees the same frames (media frames are marked speaker-like for it)
  const fusionFrames: SoundFrame[] = frames.slice(-3).map((f) => ({ scream: DISTRESS.has(classify(f).category) ? Math.max(f.scream ?? 0, classify(f).score) : 0, speaker: f.otherAudio ? 1 : f.speaker, label: FUSION_LABEL[classify(f).category] ?? f.label, loudness: f.loudness }));
  const fusion = evaluate({ frames: fusionFrames, events, motion: ctx.motion, context: ctx.context, physio: ctx.physio, phonePlaying: Boolean(cur.otherAudio), festival: ctx.festival, kind: category === 'gunshot_like' || category === 'explosion_like' ? (ctx.festival ? 'cracker' : 'gunshot') : undefined, now: ctx.now });

  // Stage 5: confidence
  const reasons: string[] = [];
  if (!event) return { event, category, label: CATEGORY_LABEL[category], media, fusion, confidence: 0, tier: 'low', decision: 'ignore', reasons: ['no distress-like sound'] };
  let conf = 0.35 * Math.min(1, score);
  reasons.push(`${CATEGORY_LABEL[category]} (${Math.round(score * 100)} %)`);
  const repeated = frames.slice(-3).filter((f) => DISTRESS.has(classify(f).category) && classify(f).score >= 0.5).length;
  if (repeated >= 2) { conf += 0.15; reasons.push('heard in 2 of the last 3 moments'); }
  if (fusion.motion) { conf += 0.2; reasons.push('sudden movement / fall / snatch'); }
  if (fusion.context) { conf += 0.1; reasons.push('risky time or place'); }
  if (fusion.physio) { conf += 0.15; reasons.push('heart-rate change'); }
  // a confident gunshot-like / explosion-like bang is worth a question even when it happens only once
  if ((category === 'gunshot_like' || category === 'explosion_like') && score >= 0.6) conf += 0.1;
  if (category === 'siren') conf -= 0.2;
  if ((category === 'gunshot_like' || category === 'explosion_like') && ctx.festival) { conf -= 0.3; reasons.push('festival mode: fireworks expected'); }
  if (media.likely) { conf -= 0.35; reasons.push(`likely media: ${media.reasons[0]}`); } else if (media.score > 0) conf -= media.score * 0.3;
  const confidence = +Math.max(0, Math.min(1, conf)).toFixed(2);

  // Stage 6: tiers. A high score alone never skips the countdown; media context caps at a check-in.
  let tier: Tier = confidence >= TIERS.high ? 'high' : confidence >= TIERS.medium ? 'medium' : 'low';
  // Two independent signals (fusion countdown) with NO media or joke cue at all: go straight to the countdown,
  // as v3 did — waiting for an unanswered check-in would only slow a real emergency down. (Tuning change 1,
  // after the first run in ml/sound/first-run.md.)
  if (fusion.decision === 'countdown' && media.score < 0.2 && tier !== 'low') tier = 'high';
  if (fusion.decision === 'countdown' && media.score < 0.2 && tier === 'low' && confidence >= 0.3) tier = 'high';
  if (tier === 'high' && media.likely) tier = 'medium';
  // the fusion rule "at least two independent signals" is still required for a countdown
  if (tier === 'high' && fusion.decision !== 'countdown') tier = 'medium';
  // the DV case (shouting / glass at home) and a fall stay gentle check-ins, as fusion decides
  if (fusion.decision === 'checkin' && tier === 'low') tier = 'medium';
  const decision: SoundDecision = tier === 'high' ? 'countdown' : tier === 'medium' ? 'checkin' : 'ignore';
  return { event, category, label: CATEGORY_LABEL[category], media, fusion, confidence, tier, decision, reasons };
}

/* ───────── Explanation (what the Safe Mode screen says) ───────── */
export interface Explanation {
  headline: string;
  confidence: string | null;
  signals: { label: string; present: boolean; effect: 'raises' | 'lowers' }[];
  outcome: string;
  next: string;
}
/** Plain-language account of one pipeline decision. Confidence is the models' output, never proof of danger,
 *  and categories keep their cautious names ("gunshot-like", "possible scream") — never "gunshot detected". */
export function explain(r: PipelineResult): Explanation {
  if (!r.event) {
    return { headline: 'Listening. Nothing unusual right now.', confidence: null, signals: [], outcome: 'No action was taken.', next: 'Nothing to do. Hold SOS any time you need help.' };
  }
  const pct = Math.round(r.confidence * 100);
  const f = r.fusion;
  const signals: Explanation['signals'] = [
    { label: `Sound: ${r.label.toLowerCase()}`, present: true, effect: 'raises' },
    { label: 'Heard more than once', present: r.reasons.some((x) => x.startsWith('heard in')), effect: 'raises' },
    { label: 'Sudden movement, snatch or fall', present: f.motion, effect: 'raises' },
    { label: 'Risky time or place', present: f.context, effect: 'raises' },
    { label: 'Heart-rate change (watch)', present: f.physio, effect: 'raises' },
    { label: 'Sounds like TV, a video or a speaker', present: r.media.likely || r.media.score > 0, effect: 'lowers' },
  ];
  if (r.reasons.some((x) => x.startsWith('festival'))) signals.push({ label: 'Festival mode: fireworks expected', present: true, effect: 'lowers' });
  const motionLine = f.motion ? 'Movement suggests something physical happened.' : 'Movement did not indicate a fall or a struggle.';
  const outcome = r.decision === 'countdown'
    ? 'Two independent signals agreed, so a 10-second countdown started. It becomes an SOS unless you cancel it with your PIN.'
    : r.decision === 'checkin'
      ? 'No emergency was declared. A discreet “Are you okay?” check-in was started; if nobody answers, it becomes a countdown.'
      : 'No emergency was declared and nothing was sent.';
  const next = r.decision === 'countdown' ? 'If you are safe, cancel with your PIN. If not, do nothing: help will be alerted.'
    : r.decision === 'checkin' ? 'Tap “I’m OK” if you are safe, or hold SOS if you need help.'
      : 'Nothing to do. If you need help, hold SOS.';
  return {
    headline: `A sound that resembles ${r.label.toLowerCase().replace(/^possible /, 'a ').replace(/^(emergency|uncertain)/, 'an $1')} was heard. ${motionLine}`,
    confidence: `Confidence ${pct} %: how sure the on-device models are about this pattern, not proof of danger.`,
    signals, outcome, next,
  };
}
