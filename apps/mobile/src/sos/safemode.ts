// Safe Mode: the microphone + motion detectors feed SIGNALS into the deterministic fusion engine.
//   native frames (Apple sound classifier + our MotherKWS model + speaker-likeness) → core.evaluate()
//   on-device transcript → detectVoiceSos (SOS words in te / hi / en, or the code word ≥ 80 %)
//   accelerometer → shake (3 × > 2.5 g in 1.5 s), fall (free fall → impact → 30 s still)
// The engine then runs the countdown (5 s for anything heard, 10 s for motion). On Android a visible foreground service
// keeps it listening with the screen off; on iPhone listening needs the app open or an active audio session.
import { Accelerometer } from 'expo-sensors';
import { understandHeard, understandTeluguPair, matchSosPhrase, VoiceSosGate, isNight, sound, type SoundFrame, type SoundEvent } from '@mother/core';
import { requestRecordingPermissionsAsync } from 'expo-audio';
import { listener, voiceSosNative } from '../../modules/mother-native';
import { helpWordGrammar } from './listening';
import { getState } from '../state/store';
import { trigger, startCheckin } from './engine';
import { guardHold, guardRelease } from './guard';
import { log } from '../platform/log';
import { registerMicUser } from '../audio/prompts';

type Live = { explanation?: sound.Explanation | null; running: boolean; frame: (SoundFrame & { classes?: Record<string, number>; keyword?: string | null; keywordConf?: number }) | null; transcript: string; decision: string; reasons: string[]; error: string | null; kws: boolean; speech: boolean; onDevice: boolean };
let live: Live = { running: false, frame: null, transcript: '', decision: 'ignore', reasons: [], error: null, kws: false, speech: false, onDevice: false };
registerMicUser(() => live.running);
const subs = new Set<(l: Live) => void>();
const emit = () => subs.forEach((f) => f(live));
export const onSafeMode = (fn: (l: Live) => void) => { subs.add(fn); fn(live); return () => { subs.delete(fn); }; };
export const safeModeState = () => live;

let frames: sound.PipelineFrame[] = [];
let events: SoundEvent[] = [];
let cooldownUntil = 0;
let peakG = 1;
let subsNative: { remove(): void }[] = [];
const voiceGate = new VoiceSosGate(10_000);

const LOCALE: Record<string, string> = { te: 'te-IN', hi: 'hi-IN', en: 'en-IN' };

export async function startSafeMode() {
  if (live.running) return live;
  if (!listener.available) {
    // Android: use native SpeechRecognizer (EXTRA_PREFER_OFFLINE=true) via voiceSosNative + shared motion detectors.
    startMotion();
    if (voiceSosNative) {
      const perm = await requestRecordingPermissionsAsync().catch(() => ({ granted: false }));
      if (!perm.granted) {
        live = { ...live, running: true, kws: false, speech: false, onDevice: false, error: 'Microphone permission is off — motion detection still runs.' };
        emit();
        return live;
      }
      const lang = getState().settings.lang;
      const loc = LOCALE[lang] ?? 'te-IN';
      subsNative.push(
        voiceSosNative.onTranscript((t) => { if (t.engine === 'vosk-te') { if (t.final) onTranscript(t.free || t.text, t.text); } else onTranscript(t.text); }),
        voiceSosNative.onState((st) => {
          live = {
            ...live,
            running: st.running || Boolean(accelSub),
            speech: st.listening,
            onDevice: st.onDevice,
            error: st.error ? `Voice SOS: ${st.error}` : null,
          };
          emit();
        }),
      );
      guardHold('safe-mode');
      const started = await voiceSosNative.start(loc, helpWordGrammar());
      live = {
        ...live,
        running: true,
        kws: started.running,
        speech: started.running,
        onDevice: Boolean(started.onDevice),
        error: started.error ? `Voice SOS: ${started.error}` : null,
      };
      emit();
      return live;
    }
    live = { ...live, running: true, kws: false, speech: false, onDevice: false, error: null };
    emit();
    return live;
  }
  const perm = await listener.requestPermissions();
  if (!perm.microphone) { live = { ...live, error: 'Microphone permission is off — turn it on in Settings → Apps → MOTHER:001' }; emit(); return live; }
  const lang = getState().settings.lang;
  subsNative.push(...[listener.onFrame((f) => onFrame(f)), listener.onTranscript((t) => onTranscript(t.text)), listener.onState((s) => { if (s.error) log.warn('safemode', 'listener stopped', s.error); live = { ...live, running: s.running, error: s.error ? 'Safe Mode stopped listening. Turn it on again; if it keeps stopping, restart the phone.' : null }; emit(); })].filter((x): x is { remove(): void } => Boolean(x)));
  const r: { running: boolean; kws?: boolean; speech?: boolean; onDevice?: boolean } = await listener.start({ speechLocale: LOCALE[lang] ?? 'en-IN', speech: perm.speech });
  live = { ...live, running: r.running, kws: Boolean(r.kws), speech: Boolean(r.speech), onDevice: Boolean(r.onDevice), error: r.running ? null : 'The listener could not start on this device' };
  startMotion();
  emit();
  return live;
}

export async function stopSafeMode() {
  if (listener.available) await listener.stop();
  if (voiceSosNative) await voiceSosNative.stop().catch(() => {});
  subsNative.forEach((s) => s?.remove());
  subsNative = [];
  stopMotion();
  guardRelease('safe-mode');
  live = { ...live, running: false, speech: false, kws: false };
  emit();
}

function fire(source: 'sound' | 'voice' | 'codeword' | 'shake', reasons: string[]) {
  if (Date.now() < cooldownUntil) return;
  cooldownUntil = Date.now() + 60_000;
  live = { ...live, decision: 'countdown', reasons };
  emit();
  trigger(source, { silent: source === 'codeword', origin: 'sensor' });
}

function onFrame(f: sound.PipelineFrame) {
  frames = [...frames, f].slice(-6);
  if ((f.scream ?? 0) >= 0.5) events = [...events, { t: Date.now(), loudness: f.loudness }].filter((e) => Date.now() - e.t < 300_000);
  const s = getState();
  // v4 staged pipeline (core/sound.ts): detection → category → media context → fusion → confidence → tier.
  // low = nothing · medium = discreet "Are you okay?" (no answer → countdown) · high = countdown. Never a direct SOS.
  const r = sound.runPipeline(frames, { transcript: live.transcript, motion: { peakG }, context: { night: isNight(), atHome: false }, festival: s.settings.festivalMode, now: Date.now() }, events);
  live = { ...live, explanation: sound.explain(r), frame: f, decision: r.decision, reasons: [`${r.label} · confidence ${Math.round(r.confidence * 100)} %`, ...r.reasons.slice(1), ...r.media.reasons.map((m) => `media: ${m}`)] };
  emit();
  if (r.decision === 'countdown') fire('sound', live.reasons);
  else if (r.decision === 'checkin' && Date.now() > cooldownUntil) { cooldownUntil = Date.now() + 60_000; startCheckin('Are you okay?', 'countdown', live.reasons.join('; ')); }
  // our keyword model (MotherKWS): a confident SOS word counts like a recognised transcript
  const sens = s.settings.sensitivity === 'high' ? 0.6 : s.settings.sensitivity === 'low' ? 0.92 : 0.85; // MotherKWS misses its targets on unseen voices (docs/TEST_REPORT.md): high threshold, countdown always follows
  if (s.settings.triggers.voice && f.keyword && (f.keywordConf ?? 0) >= sens && (f.speaker ?? 0) < 0.3) fire('voice', [`Keyword model: ${f.keyword} (${Math.round((f.keywordConf ?? 0) * 100)} %)`]);
}

/** `grammarText`: offline Telugu's keyword transcript of the same audio (then `text` is the free-form one). */
function onTranscript(text: string, grammarText?: string) {
  live = { ...live, transcript: text.slice(-160) };
  emit();
  const s = getState();
  const opts = { codeWord: s.settings.triggers.codeWord ? s.settings.codeWord : '', voice: s.settings.triggers.voice };
  // 1. Check custom secret code word & legacy keywords (silent SOS if code word)
  const hit = grammarText !== undefined ? understandTeluguPair(grammarText, text, opts) : understandHeard(text, opts);
  if (grammarText !== undefined) { // offline Telugu: the paired decision is final; the fuzzy phrase matcher below would bypass its veto
    if (hit.kind === 'codeword' || hit.kind === 'emergency') fire(hit.kind === 'codeword' ? 'codeword' : 'voice', [`Heard ${hit.kind === 'codeword' ? 'your code word' : `"${hit.match}"`} (offline Telugu)`]);
    return;
  }
  if (hit.kind === 'codeword' || hit.kind === 'emergency') {
    fire(hit.kind === 'codeword' ? 'codeword' : 'voice', [`Heard ${hit.kind === 'codeword' ? 'your code word' : `"${hit.match}"`}`]);
    return;
  }
  // 2. Check Phase-2 configurable Telugu / Hindi / English SOS phrases with cooldown gate
  if (s.settings.triggers.voice) {
    const m = matchSosPhrase(text, { preferredLang: s.settings.lang });
    if (voiceGate.shouldTrigger(m)) {
      fire('voice', [`Heard "${m.matchedText ?? m.phraseId}" (${m.lang?.toUpperCase() ?? ''})`]);
    }
  }
}

/* ───────── motion: shake + fall ───────── */
let accelSub: { remove(): void } | null = null;
let peaks: number[] = [];
let freefallAt = 0;
let fallAt = 0;
let stillSince = 0;

export function startMotion() {
  if (accelSub) return;
  Accelerometer.setUpdateInterval(40);
  accelSub = Accelerometer.addListener(({ x, y, z }) => {
    const g = Math.sqrt(x * x + y * y + z * z);
    const now = Date.now();
    peakG = Math.max(g, peakG * 0.98);
    const s = getState();
    if (g > 2.5) {
      peaks = [...peaks.filter((t) => now - t < 1500), now];
      if (s.settings.triggers.shake && peaks.length >= 3) { peaks = []; fire('shake', ['Phone shaken hard 3 times']); }
      if (freefallAt && now - freefallAt < 1000) { fallAt = now; stillSince = 0; }
    }
    if (g < 0.3) freefallAt = now;
    if (fallAt) {
      if (Math.abs(g - 1) < 0.08) { stillSince = stillSince || now; if (now - stillSince > 30_000 && s.settings.triggers.fall) { fallAt = 0; stillSince = 0; startCheckin('It looks like you fell. Are you okay?', 'medical-sos', 'fall + no movement for 30 s', 'medical', 'fall'); } }
      else stillSince = 0;
      if (now - fallAt > 120_000) fallAt = 0;
    }
  });
}
export function stopMotion() { accelSub?.remove(); accelSub = null; }

/** For the drill and the demo: feed a synthetic scene through the real fusion engine. */
/** "Try a scene" on the Safe Mode screen: runs the SAME v4 pipeline as live listening on a scripted scene and
 *  returns its decision with the plain-language explanation. Nothing is sent and no SOS starts. */
export type Scene = 'scream-night' | 'tv' | 'comedy' | 'crackers';
export function simulateScene(kind: Scene): { decision: sound.SoundDecision; explanation: sound.Explanation } {
  const frame: Record<Scene, sound.PipelineFrame> = {
    'scream-night': { classes: { scream: 0.88 }, loudness: 3.2, speaker: 0.05 },
    tv: { classes: { scream: 0.86 }, loudness: 2.4, speaker: 0.8, otherAudio: true },
    comedy: { classes: { scream: 0.8, laughter: 0.7 }, loudness: 2.6, speaker: 0.6 },
    crackers: { classes: { cracker: 0.85 }, loudness: 4.6, speaker: 0.1 },
  };
  const ctx: sound.PipelineContext = { motion: { peakG: kind === 'scream-night' ? 3.1 : 1 }, context: { night: true, atHome: kind !== 'scream-night' }, festival: kind === 'crackers' || getState().settings.festivalMode, transcript: kind === 'comedy' ? 'haha that was so funny' : '', now: Date.now() };
  const r = sound.runPipeline([frame[kind], frame[kind], frame[kind]], ctx);
  return { decision: r.decision, explanation: sound.explain(r) };
}
