// A spoken conversation that keeps going: speak → listen → answer → speak … until somebody ends it. Shared by the fake
// call and by Sakhi when the screen is off. What she says goes through check() first (help words, code word) on every
// partial result, so danger is acted on before any answer is made up. Silence is answered too; it never just stops.
import { AppState } from 'react-native';
import { sakhi, TE_KWS_GRAMMAR } from '@mother/core';
import { dictation, type DictationEvent } from '../../modules/mother-native';
import { log } from '../platform/log';
import { say, shutUp, type Lang, type Persona } from './say';

export interface Line { text: string; lang: Lang; end?: boolean }
export type TalkState = 'speaking' | 'listening' | 'thinking' | 'ended';
export interface TalkOptions {
  persona: Persona;
  lang: Lang;
  first: Line;
  /** Runs on every partial and final transcript. Return 'stop' to end the conversation, 'go on' to ignore the sentence. */
  check(text: string, final: boolean): 'stop' | 'go on' | null;
  answer(text: string): Line | null;
  /** nothing was heard n times in a row; null ends the conversation */
  silence(n: number): Line | null;
  muted?(): boolean;
  onState?(s: TalkState, info: { text?: string; problem?: string | null }): void;
}
interface Heard { text: string; reason: string }

/** One utterance from the microphone. Resolves with '' on silence; never rejects. */
function listenOnce(lang: Lang, onPartial: (t: string) => void, cancelled: () => boolean): Promise<Heard> {
  return new Promise((resolve) => {
    let last = '';
    let over = false;
    const end = (h: Heard) => { if (over) return; over = true; clearTimeout(limit); clearInterval(watch); sub?.remove(); resolve(h); };
    const limit = setTimeout(() => { dictation.stop().catch(() => {}); end({ text: last, reason: 'limit' }); }, 20_000);
    const watch = setInterval(() => { if (cancelled()) { dictation.stop().catch(() => {}); end({ text: '', reason: 'cancelled' }); } }, 150);
    const sub = dictation.onEvent((e: DictationEvent) => {
      if (over) return;
      if (e.type === 'text') { last = e.text; onPartial(e.text); }
      else if (e.type === 'state' && !e.running) end({ text: (e.text ?? last).trim(), reason: e.reason ?? 'final' });
    });
    // Telugu with no internet runs on the bundled offline model: give it the help phrases + everyday words to listen for
    dictation.start(sakhi.speechLocale(lang), 1.0, lang === 'te' ? TE_KWS_GRAMMAR : undefined).catch((e: unknown) => end({ text: '', reason: e instanceof Error ? e.message : 'microphone' }));
  });
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function startTalk(o: TalkOptions): { stop(): void; done: Promise<void> } {
  let stopped = false;
  let lang = o.lang;
  const emit = (s: TalkState, info: { text?: string; problem?: string | null } = {}) => o.onState?.(s, info);
  const run = async () => {
    let line: Line | null = o.first;
    let quiet = 0;
    let broken = 0;
    while (!stopped && line) {
      lang = line.lang;
      emit('speaking', { text: line.text });
      let hit: 'stop' | 'go on' | null = null;
      // The microphone stays open while the voice speaks: help words are acted on at once, and talking over the voice
      // stops it (barge-in). What the microphone hears of the voice itself (echo) is ignored.
      const spoken = line.text;
      let speaking = true;
      let earDone = false;
      const ear = o.muted?.() || line.end ? null : listenOnce(lang, (t) => {
        if (hit || isEcho(t, spoken)) return;
        hit = o.check(t, false);
        if (hit === 'stop' || (speaking && ownWords(t, spoken) >= 2)) shutUp();
      }, () => stopped || hit === 'stop' || Boolean(o.muted?.())).then((h) => { earDone = true; return h; });
      await say(line.text, line.lang, o.persona);
      speaking = false;
      if (stopped || hit === 'stop') { if (ear) dictation.stop().catch(() => {}); break; }
      if (line.end) break;
      if (o.muted?.()) { await wait(3_500); if (stopped) break; line = o.silence(++quiet); continue; }
      emit('listening');
      let h: Heard = { text: '', reason: 'no-speech' };
      if (ear && !earDone) { h = await ear; if (isEcho(h.text, spoken)) h = { text: '', reason: 'no-speech' }; }
      if (!h.text && !stopped && hit !== 'stop') h = await listenOnce(lang, (t) => { if (!hit) hit = o.check(t, false); }, () => stopped || hit === 'stop' || Boolean(o.muted?.()));
      if (stopped || hit === 'stop') break;
      if (h.text) {
        const r = hit ?? o.check(h.text, true);
        if (r === 'stop') break;
        quiet = 0; broken = 0;
        emit('thinking', { text: h.text });
        line = o.answer(h.text);
        continue;
      }
      const problem = /no-speech|final|limit|cancelled|user-cancel|restart/.test(h.reason) ? null : h.reason;
      if (problem) { // the recogniser itself failed: say so on screen, keep the voice going, slow down
        broken++;
        log.warn('talk', `cannot hear: ${problem}`);
        emit('listening', { problem });
        await wait(Math.min(6_000, 1_500 * broken));
      }
      line = o.silence(++quiet);
    }
    shutUp();
    if (!stopped) stopped = true;
    emit('ended');
  };
  const done = run().catch((e) => { log.warn('talk', 'conversation failed', e); emit('ended'); });
  return { stop: () => { if (stopped) return; stopped = true; shutUp(); dictation.stop().catch(() => {}); }, done };
}
const words = (t: string) => t.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
/** words she said that the voice did not */
export function ownWords(heard: string, spoken: string): number { const said = new Set(words(spoken)); return words(heard).filter((w) => !said.has(w)).length; }
/** the microphone heard (mostly) the voice's own sentence */
export function isEcho(heard: string, spoken: string): boolean { const w = words(heard); return w.length > 0 && ownWords(heard, spoken) / w.length < 0.4; }
export const appVisible = () => AppState.currentState === 'active';
