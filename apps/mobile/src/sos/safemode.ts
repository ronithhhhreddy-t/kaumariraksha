// Safe Mode: the microphone + motion detectors feed SIGNALS into the deterministic fusion engine.
//   native frames (Apple sound classifier + our MotherKWS model + speaker-likeness) → core.evaluate()
//   on-device transcript → detectVoiceSos (SOS words in te / hi / en, or the code word ≥ 80 %)
//   accelerometer → shake (3 × > 2.5 g in 1.5 s), fall (free fall → impact → 30 s still)
// The engine then runs the 10 s countdown. iOS limit: listening needs the app open or an active audio session.
import { Accelerometer } from 'expo-sensors';
import { evaluate, detectVoiceSos, isNight, type SoundFrame, type SoundEvent } from '@mother/core';
import { listener } from '../../modules/mother-native';
import { getState } from '../state/store';
import { trigger, startCheckin } from './engine';

type Live = { running: boolean; frame: (SoundFrame & { classes?: Record<string, number>; keyword?: string | null; keywordConf?: number }) | null; transcript: string; decision: string; reasons: string[]; error: string | null; kws: boolean; speech: boolean; onDevice: boolean };
let live: Live = { running: false, frame: null, transcript: '', decision: 'ignore', reasons: [], error: null, kws: false, speech: false, onDevice: false };
const subs = new Set<(l: Live) => void>();
const emit = () => subs.forEach((f) => f(live));
export const onSafeMode = (fn: (l: Live) => void) => { subs.add(fn); fn(live); return () => { subs.delete(fn); }; };
export const safeModeState = () => live;

let frames: SoundFrame[] = [];
let events: SoundEvent[] = [];
let cooldownUntil = 0;
let peakG = 1;
let subsNative: { remove(): void }[] = [];

const LOCALE: Record<string, string> = { te: 'te-IN', hi: 'hi-IN', en: 'en-IN' };

export async function startSafeMode() {
  if (live.running) return live;
  const perm = await listener.requestPermissions();
  if (!perm.microphone) { live = { ...live, error: 'Microphone permission is off — turn it on in iOS Settings → MOTHER:001' }; emit(); return live; }
  const lang = getState().settings.lang;
  subsNative.push(listener.onFrame((f) => onFrame(f))!, listener.onTranscript((t) => onTranscript(t.text))!, listener.onState((s) => { live = { ...live, running: s.running, error: s.error ?? null }; emit(); })!);
  const r: { running: boolean; kws?: boolean; speech?: boolean; onDevice?: boolean } = await listener.start({ speechLocale: LOCALE[lang] ?? 'en-IN', speech: perm.speech });
  live = { ...live, running: r.running, kws: Boolean(r.kws), speech: Boolean(r.speech), onDevice: Boolean(r.onDevice), error: r.running ? null : 'The listener could not start on this device' };
  startMotion();
  emit();
  return live;
}

export async function stopSafeMode() {
  await listener.stop();
  subsNative.forEach((s) => s?.remove());
  subsNative = [];
  stopMotion();
  live = { ...live, running: false };
  emit();
}

function fire(source: 'sound' | 'voice' | 'codeword' | 'shake', reasons: string[]) {
  if (Date.now() < cooldownUntil) return;
  cooldownUntil = Date.now() + 60_000;
  live = { ...live, decision: 'countdown', reasons };
  emit();
  trigger(source, { origin: 'sensor' });
}

function onFrame(f: SoundFrame & { keyword?: string | null; keywordConf?: number; classes?: Record<string, number>; t?: number }) {
  frames = [...frames, f].slice(-6);
  if ((f.scream ?? 0) >= 0.5) events = [...events, { t: Date.now(), loudness: f.loudness }].filter((e) => Date.now() - e.t < 300_000);
  const s = getState();
  const r = evaluate({ frames, events, motion: { peakG }, context: { night: isNight(), atHome: false }, festival: s.settings.festivalMode, now: Date.now() });
  live = { ...live, frame: f, decision: r.decision, reasons: r.reasons };
  emit();
  if (r.decision === 'countdown') fire('sound', r.reasons);
  else if (r.decision === 'checkin' && Date.now() > cooldownUntil) { cooldownUntil = Date.now() + 60_000; startCheckin('Are you okay?', 'countdown', r.reasons.join('; ')); }
  // our keyword model (MotherKWS): a confident SOS word counts like a recognised transcript
  const sens = s.settings.sensitivity === 'high' ? 0.6 : s.settings.sensitivity === 'low' ? 0.92 : 0.85; // MotherKWS misses its targets on unseen voices (docs/TEST_REPORT.md): high threshold, countdown always follows
  if (s.settings.triggers.voice && f.keyword && (f.keywordConf ?? 0) >= sens && (f.speaker ?? 0) < 0.3) fire('voice', [`Keyword model: ${f.keyword} (${Math.round((f.keywordConf ?? 0) * 100)} %)`]);
}

function onTranscript(text: string) {
  live = { ...live, transcript: text.slice(-160) };
  emit();
  const s = getState();
  const hit = detectVoiceSos(text, s.settings.triggers.codeWord ? s.settings.codeWord : '');
  if (!hit) return;
  if (hit.kind === 'keyword' && !s.settings.triggers.voice) return;
  fire(hit.kind === 'codeword' ? 'codeword' : 'voice', [`Heard ${hit.kind === 'codeword' ? 'your code word' : `"${hit.match}"`}`]);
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
export function simulateScene(kind: 'scream-night' | 'tv' | 'crackers' | 'baby') {
  const base = { scream: 0.85, loudness: 3 };
  const label = { 'scream-night': 'scream', tv: 'scream', crackers: 'cracker', baby: 'baby_cry' }[kind];
  const speaker = kind === 'tv' ? 0.75 : 0.05;
  const fs: SoundFrame[] = [0, 1, 2].map(() => ({ ...base, label, speaker }));
  const r = evaluate({ frames: fs, motion: { peakG: kind === 'scream-night' ? 3.1 : 1 }, context: { night: true }, festival: kind === 'crackers' || getState().settings.festivalMode });
  return r;
}
