// Sakhi's listening states (Phase 7). One pure reducer, so the rules are tested and the screen only draws them:
//   IDLE → LISTENING (mic open) → SPEECH_DETECTED (her voice heard) → PROCESSING (she finished: end of speech)
//   → RESPONDING (Sakhi answers) → IDLE.  She talks over Sakhi → INTERRUPTED → LISTENING.  Any failure → ERROR.
// The rule that matters: Sakhi never answers while she is still speaking. An answer is only accepted in PROCESSING,
// which is reached only from the recogniser's end-of-speech, never from a partial result.
export type ListenPhase = 'IDLE' | 'LISTENING' | 'SPEECH_DETECTED' | 'PROCESSING' | 'RESPONDING' | 'INTERRUPTED' | 'ERROR';
export type ListenEvent =
  | { type: 'mic_open' }
  | { type: 'level'; level: number }
  | { type: 'partial'; text: string }
  | { type: 'end_of_speech'; text: string }
  | { type: 'answer_ready' }
  | { type: 'answer_done' }
  | { type: 'barge_in' }
  | { type: 'cancel' }
  | { type: 'error'; message: string };
export interface ListenModel { phase: ListenPhase; heard: string; error: string | null }
export const LISTEN_START: ListenModel = { phase: 'IDLE', heard: '', error: null };
/** Mic level (0–1) above which the room is treated as speech, not background. */
export const SPEECH_LEVEL = 0.18;

export function listenReduce(m: ListenModel, e: ListenEvent): ListenModel {
  switch (e.type) {
    case 'mic_open': return { phase: 'LISTENING', heard: '', error: null };
    case 'level': return m.phase === 'LISTENING' && e.level >= SPEECH_LEVEL ? { ...m, phase: 'SPEECH_DETECTED' } : m;
    case 'partial': return (m.phase === 'LISTENING' || m.phase === 'SPEECH_DETECTED') && e.text.trim() ? { ...m, phase: 'SPEECH_DETECTED', heard: e.text } : m;
    case 'end_of_speech':
      if (m.phase !== 'LISTENING' && m.phase !== 'SPEECH_DETECTED') return m;
      return e.text.trim() ? { phase: 'PROCESSING', heard: e.text.trim(), error: null } : { phase: 'IDLE', heard: '', error: 'nothing_heard' };
    case 'answer_ready': return m.phase === 'PROCESSING' ? { ...m, phase: 'RESPONDING' } : m;
    case 'answer_done': return m.phase === 'RESPONDING' || m.phase === 'PROCESSING' ? { ...m, phase: 'IDLE' } : m;
    case 'barge_in': return m.phase === 'RESPONDING' ? { ...m, phase: 'INTERRUPTED' } : m;
    case 'cancel': return { phase: 'IDLE', heard: '', error: null };
    case 'error': return { phase: 'ERROR', heard: m.heard, error: e.message };
  }
}
/** May Sakhi start speaking an answer now? Only after end of speech, never during it. */
export const mayAnswer = (m: ListenModel) => m.phase === 'PROCESSING';
