// Wake phrases (v7). Detection itself happens on the device (Safe Mode keyword spotter on iPhone; sherpa-onnx
// keyword spotting on Android once its model is downloaded); this module decides what a detection may do.
//   • Every phrase is anchored on "Sakhi". Bare "help" / "call" / "bachao" are never wake words on their own
//     (they are already covered, with fusion and a countdown, by Safe Mode's help-word detector).
//   • A wake phrase can only (a) open Sakhi listening, or (b) ask the SOS coordinator for a COUNTDOWN
//     (source 'voice' is automatic → cancellable countdown, never an instant SOS).
//   • Thresholds rise while media is playing nearby, and repeated triggers are rate-limited.
//   • Nothing is uploaded or stored: only the decision and its score leave this function.
export type WakeAction = 'ignore' | 'open_listening' | 'emergency_countdown';
export interface WakePhrase { id: string; text: Record<'en' | 'te' | 'hi', string>; action: Exclude<WakeAction, 'ignore'>; threshold: number }
export const WAKE_PHRASES: readonly WakePhrase[] = [
  { id: 'hey_sakhi', text: { en: 'Hey Sakhi', te: 'హే సఖి', hi: 'हे सखी' }, action: 'open_listening', threshold: 0.55 },
  { id: 'sakhi_help_me', text: { en: 'Sakhi, help me', te: 'సఖి, సహాయం చేయి', hi: 'सखी, मदद करो' }, action: 'emergency_countdown', threshold: 0.7 },
  { id: 'sakhi_emergency', text: { en: 'Sakhi, emergency', te: 'సఖి, అత్యవసరం', hi: 'सखी, इमरजेंसी' }, action: 'emergency_countdown', threshold: 0.7 },
  { id: 'sakhi_call_for_help', text: { en: 'Sakhi, call for help', te: 'సఖి, సహాయం పిలువు', hi: 'सखी, मदद बुलाओ' }, action: 'emergency_countdown', threshold: 0.72 },
];
/** Phrases rejected as wake words (too common to be safe alone). */
export const REJECTED_STANDALONE = ['help', 'call', 'bachao', 'sahayam', 'emergency', 'police'];

export interface WakeDetection { phraseId: string; score: number; at: number }
export interface WakeContext { enabled: boolean; mediaPlaying: boolean; /** user sensitivity 0 (strict) … 1 (sensitive) */ sensitivity: number; recent: WakeDetection[]; sosActive: boolean }
export const MEDIA_PENALTY = 0.12;
export const COOLDOWN_MS = 8_000;
export const MAX_PER_10MIN = 4;

export function decideWake(d: WakeDetection, ctx: WakeContext): { action: WakeAction; reason: string } {
  if (!ctx.enabled) return { action: 'ignore', reason: 'wake word is off' };
  const p = WAKE_PHRASES.find((x) => x.id === d.phraseId);
  if (!p) return { action: 'ignore', reason: 'not a wake phrase' };
  const threshold = Math.min(0.95, p.threshold + (0.5 - Math.max(0, Math.min(1, ctx.sensitivity))) * 0.2 + (ctx.mediaPlaying ? MEDIA_PENALTY : 0));
  if (d.score < threshold) return { action: 'ignore', reason: `score ${d.score.toFixed(2)} < ${threshold.toFixed(2)}` };
  const last = ctx.recent.filter((r) => r.phraseId === d.phraseId).sort((a, b) => b.at - a.at)[0];
  if (last && d.at - last.at < COOLDOWN_MS) return { action: 'ignore', reason: 'cooldown' };
  if (ctx.recent.filter((r) => d.at - r.at < 600_000).length >= MAX_PER_10MIN) return { action: 'ignore', reason: 'too many triggers — possible false alarms; wake word paused' };
  if (p.action === 'emergency_countdown' && ctx.sosActive) return { action: 'open_listening', reason: 'SOS already active' };
  return { action: p.action, reason: `phrase ${p.id} ≥ ${threshold.toFixed(2)}` };
}

/** What each platform can really do (see docs/SAKHI_WAKE_WORD_PLATFORM_LIMITATIONS.md). */
export const WAKE_SUPPORT = {
  ios: { appOpen: true, background: 'only while an audio session is active (orange mic dot); iOS may stop it', locked: 'Siri / Shortcuts phrase, Action Button, Lock Screen control, or Apple Watch — not a custom always-on wake word', reboot: false },
  android: { appOpen: true, background: 'foreground service with a persistent notification and the microphone permission', locked: 'yes while the foreground service runs (screen locked)', reboot: 'only if she re-opens the app; Android blocks starting a microphone service at boot' },
  watch: { appOpen: true, background: 'no continuous microphone outside an active session', locked: 'hold-for-SOS on the watch', reboot: false },
  web: { appOpen: true, background: false, locked: false, reboot: false },
} as const;
