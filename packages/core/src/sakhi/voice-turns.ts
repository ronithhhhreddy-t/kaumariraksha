// Voice conversation engine (v7): the turn-taking logic of the speech pipeline, the same on every platform.
//   mic ─► VAD (speech start / end) ─► ASR (partial / final + confidence + language) ─► Sakhi ─► TTS ─► speaker
// The platform layer (native audio, OS speech, sherpa-onnx when downloaded) only emits events; this reducer
// decides what happens next. Rules:
//   • barge-in: she starts speaking while Sakhi talks → TTS stops at once, Sakhi listens;
//   • a low-confidence transcript is shown for her to confirm and NEVER auto-starts an SOS — the SOS card
//     then needs a tap (danger words are rechecked on the confirmed text);
//   • the reply language follows what she spoke (te / hi / en), so switching language mid-conversation works;
//   • mute stops speech output only; listening, transcript and text fallback keep working;
//   • no network / no ASR for her language → text fallback, said plainly.
import type { Lang } from './lang.ts';

export type VoiceState = 'idle' | 'listening' | 'hearing' | 'transcribing' | 'confirm_transcript' | 'thinking' | 'speaking' | 'text_only' | 'error';
export interface VoiceCtx {
  state: VoiceState; lang: Lang; muted: boolean; partial: string; final: string; confidence: number | null;
  /** id of the utterance being spoken (to cancel it) */
  speakingId: string | null; turn: number; lastError: string | null; interruptions: number;
}
export type VoiceEvent =
  | { type: 'START' } | { type: 'STOP' } | { type: 'MUTE'; muted: boolean }
  | { type: 'VAD_START' } | { type: 'VAD_END' }
  | { type: 'ASR_PARTIAL'; text: string } | { type: 'ASR_FINAL'; text: string; confidence: number | null; lang?: Lang | null }
  | { type: 'ASR_UNAVAILABLE'; reason: string }
  | { type: 'CONFIRM_TRANSCRIPT'; text: string } | { type: 'REJECT_TRANSCRIPT' }
  | { type: 'REPLY'; speech: string; id: string; lang: Lang } | { type: 'TTS_DONE'; id: string } | { type: 'TTS_ERROR'; id: string; error: string };
export type VoiceEffect =
  | { kind: 'mic_on' } | { kind: 'mic_off' } | { kind: 'tts_stop'; id: string } | { kind: 'tts_speak'; text: string; id: string; lang: Lang }
  | { kind: 'send_to_sakhi'; text: string; lang: Lang; /** false: the transcript was uncertain — an SOS card must need a tap */ trusted: boolean }
  | { kind: 'show_text_input'; reason: string };

/** Below this ASR confidence the transcript is shown for confirmation instead of being acted on. */
export const MIN_CONFIDENCE = 0.6;
export const initialVoice = (lang: Lang): VoiceCtx => ({ state: 'idle', lang, muted: false, partial: '', final: '', confidence: null, speakingId: null, turn: 0, lastError: null, interruptions: 0 });

export function voiceReduce(c: VoiceCtx, e: VoiceEvent): { ctx: VoiceCtx; effects: VoiceEffect[] } {
  const fx: VoiceEffect[] = [];
  const stopTts = () => { if (c.speakingId) fx.push({ kind: 'tts_stop', id: c.speakingId }); };
  switch (e.type) {
    case 'START': if (c.state === 'text_only') return { ctx: c, effects: [{ kind: 'show_text_input', reason: c.lastError ?? 'voice unavailable' }] }; stopTts(); fx.push({ kind: 'mic_on' }); return { ctx: { ...c, state: 'listening', partial: '', final: '', speakingId: null }, effects: fx };
    case 'STOP': stopTts(); fx.push({ kind: 'mic_off' }); return { ctx: { ...c, state: 'idle', speakingId: null, partial: '' }, effects: fx };
    case 'MUTE': if (e.muted) stopTts(); return { ctx: { ...c, muted: e.muted, speakingId: e.muted ? null : c.speakingId, state: e.muted && c.state === 'speaking' ? 'listening' : c.state }, effects: fx };
    case 'VAD_START':
      // barge-in: she talks over Sakhi
      if (c.state === 'speaking') { stopTts(); return { ctx: { ...c, state: 'hearing', speakingId: null, partial: '', interruptions: c.interruptions + 1 }, effects: fx }; }
      if (c.state === 'listening' || c.state === 'idle') return { ctx: { ...c, state: 'hearing', partial: '' }, effects: [] };
      return { ctx: c, effects: [] };
    case 'ASR_PARTIAL': return { ctx: { ...c, partial: e.text, state: c.state === 'listening' ? 'hearing' : c.state }, effects: [] };
    case 'VAD_END': return { ctx: c.state === 'hearing' ? { ...c, state: 'transcribing' } : c, effects: [] };
    case 'ASR_FINAL': {
      const text = e.text.trim();
      if (!text) return { ctx: { ...c, state: 'listening', partial: '' }, effects: [] };
      const lang = e.lang ?? c.lang;
      if (e.confidence != null && e.confidence < MIN_CONFIDENCE) return { ctx: { ...c, state: 'confirm_transcript', final: text, confidence: e.confidence, lang }, effects: [] };
      return { ctx: { ...c, state: 'thinking', final: text, confidence: e.confidence, lang, partial: '', turn: c.turn + 1 }, effects: [{ kind: 'send_to_sakhi', text, lang, trusted: true }] };
    }
    case 'CONFIRM_TRANSCRIPT': {
      if (c.state !== 'confirm_transcript') return { ctx: c, effects: [] };
      const edited = e.text.trim() || c.final;
      // she read and approved it: still marked untrusted when unedited, so the SOS card asks for a tap
      return { ctx: { ...c, state: 'thinking', final: edited, turn: c.turn + 1 }, effects: [{ kind: 'send_to_sakhi', text: edited, lang: c.lang, trusted: edited !== c.final }] };
    }
    case 'REJECT_TRANSCRIPT': return { ctx: { ...c, state: 'listening', final: '', partial: '' }, effects: [{ kind: 'mic_on' }] };
    case 'ASR_UNAVAILABLE': fx.push({ kind: 'mic_off' }, { kind: 'show_text_input', reason: e.reason }); return { ctx: { ...c, state: 'text_only', lastError: e.reason }, effects: fx };
    case 'REPLY':
      if (c.muted || !e.speech.trim()) return { ctx: { ...c, state: 'listening', lang: e.lang }, effects: [{ kind: 'mic_on' }] };
      return { ctx: { ...c, state: 'speaking', speakingId: e.id, lang: e.lang }, effects: [{ kind: 'tts_speak', text: e.speech, id: e.id, lang: e.lang }] };
    case 'TTS_DONE': return e.id === c.speakingId ? { ctx: { ...c, state: 'listening', speakingId: null }, effects: [{ kind: 'mic_on' }] } : { ctx: c, effects: [] };
    case 'TTS_ERROR': return e.id === c.speakingId ? { ctx: { ...c, state: 'listening', speakingId: null, lastError: e.error }, effects: [{ kind: 'mic_on' }] } : { ctx: c, effects: [] };
  }
}

/** Status line for the voice screen — names what is really happening, never a fake progress state. */
export const VOICE_LABEL: Record<VoiceState, Record<Lang, string>> = {
  idle: { en: 'Tap to talk', te: 'మాట్లాడటానికి నొక్కండి', hi: 'बोलने के लिए दबाएँ' },
  listening: { en: 'Listening…', te: 'వింటున్నాను…', hi: 'सुन रही हूँ…' },
  hearing: { en: 'Hearing you…', te: 'మీ మాట వింటున్నాను…', hi: 'आपकी बात सुन रही हूँ…' },
  transcribing: { en: 'Understanding…', te: 'అర్థం చేసుకుంటున్నాను…', hi: 'समझ रही हूँ…' },
  confirm_transcript: { en: 'Did I hear you right?', te: 'నేను సరిగ్గా విన్నానా?', hi: 'क्या मैंने सही सुना?' },
  thinking: { en: 'Thinking…', te: 'ఆలోచిస్తున్నాను…', hi: 'सोच रही हूँ…' },
  speaking: { en: 'Speaking — talk to interrupt', te: 'మాట్లాడుతున్నాను — ఆపడానికి మాట్లాడండి', hi: 'बोल रही हूँ — रोकने के लिए बोलिए' },
  text_only: { en: 'Voice is not available — please type', te: 'వాయిస్ అందుబాటులో లేదు — టైప్ చేయండి', hi: 'आवाज़ उपलब्ध नहीं — कृपया टाइप करें' },
  error: { en: 'Something went wrong', te: 'ఏదో తప్పు జరిగింది', hi: 'कुछ गड़बड़ हुई' },
};
