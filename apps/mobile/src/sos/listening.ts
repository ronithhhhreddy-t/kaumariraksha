// Sakhi while the screen is off. Runs only when she switched it on, only while the screen is dark (or the whole time, if
// she starts Safe Mode), and with a permanent notification. Words are recognised by the phone and thrown away: nothing
// is recorded, stored or uploaded here.
//   help words → the coordinator's 5-second countdown, shown over the lock screen; the PIN stops it
//   code word  → silent SOS          "Sakhi …" → a spoken conversation, no SOS
import { AppState, Platform } from 'react-native';
import { getRecordingPermissionsAsync } from 'expo-audio';
import { understandHeard, understandTeluguPair, TE_KWS_GRAMMAR, sakhi, agent, type Heard } from '@mother/core';
import { guardNative, voiceSosNative, speechPacks } from '../../modules/mother-native';
import { getState, subscribe } from '../state/store';
import { guardHold, guardRelease } from './guard';
import { trigger, onIncident } from './engine';
import { safeModeState } from './safemode';
import { startTalk, type Line } from '../voice/conversation';
import type { Lang } from '../voice/say';
import { log } from '../platform/log';

export interface ListenStatus { on: boolean; listening: boolean; talking: boolean; onDevice: boolean | null; error: string | null; heardAt: number | null }
let status: ListenStatus = { on: false, listening: false, talking: false, onDevice: null, error: null, heardAt: null };
const subs = new Set<(s: ListenStatus) => void>();
const set = (p: Partial<ListenStatus>) => { status = { ...status, ...p }; subs.forEach((f) => f(status)); };
export const onListening = (fn: (s: ListenStatus) => void) => { subs.add(fn); fn(status); return () => { subs.delete(fn); }; };

const LOCALE: Record<Lang, string> = { te: 'te-IN', hi: 'hi-IN', en: 'en-IN' };
let subscribed: { remove(): void }[] = [];
let talk: ReturnType<typeof startTalk> | null = null;
let cooldownUntil = 0;
const sosLive = () => { const p = getState().incident?.phase; return p === 'countdown' || p === 'active' || p === 'checkin'; };

/** What one sentence means, and the action for it. Returns true when it started something. */
export function actOnWords(text: string, from: 'screen-off' | 'call' | 'sakhi', free?: string): 'emergency' | 'codeword' | 'wake' | null {
  const s = getState();
  const opts = { codeWord: s.settings.triggers.codeWord ? s.settings.codeWord : '', voice: s.settings.triggers.voice };
  // offline Telugu hears each sentence twice (grammar + free-form): both texts decide together
  const h: Heard = free !== undefined ? (s.settings.triggers.voice ? understandTeluguPair(text, free, opts) : understandHeard(free, opts)) : understandHeard(text, opts);
  if (h.kind === 'none') return null;
  if (h.kind === 'wake') return 'wake';
  if (sosLive() || Date.now() < cooldownUntil) return h.kind;
  cooldownUntil = Date.now() + 8_000; // partial and final results of the same sentence
  log.trace('listen', `${h.kind} from ${from}`); // never the words themselves
  trigger(h.kind === 'codeword' ? 'codeword' : 'voice', { silent: h.kind === 'codeword', origin: 'sensor' }).catch((e) => log.warn('listen', 'trigger failed', e));
  return h.kind;
}

async function startMic() {
  if (!voiceSosNative || status.listening || talk || sosLive() || !status.on || safeModeState().running) return; // Safe Mode already listens
  set({ listening: true, error: null });
  const r = await voiceSosNative.start(LOCALE[getState().settings.lang], helpWordGrammar()).catch((e: Error) => ({ running: false, error: e.message, onDevice: false }));
  set({ listening: Boolean(r.running), onDevice: r.onDevice ?? null, error: r.error ?? null });
}
async function stopMic() { if (!status.listening) return; set({ listening: false }); await voiceSosNative?.stop().catch(() => {}); }

const GREET: Record<Lang, string> = { en: "Yes, I'm here. Tell me.", te: 'చెప్పండి, నేను వింటున్నాను.', hi: 'हाँ, बोलिए। मैं सुन रही हूँ।' };
const STILL: Record<Lang, string> = { en: 'Are you there? Say my name whenever you need me.', te: 'ఉన్నారా? అవసరమైనప్పుడు నా పేరు పిలవండి.', hi: 'आप हैं? ज़रूरत हो तो मेरा नाम पुकारिए।' };
const ENDS = /\b(bye|good ?night|that'?s all|stop|thank you sakhi|go to sleep)\b|(చాలు|బై|ఉంటాను|बस|बाय|रहने दो)/i;

/** "Sakhi …" with the screen off: answer aloud, hands-free, with the same brain as the chat. */
async function converse(rest: string) {
  if (talk || safeModeState().running) return;
  await stopMic();
  const s = getState();
  const lang = s.settings.lang;
  const brain = sakhi.createOrchestrator({ lang, codeWord: s.settings.triggers.codeWord ? s.settings.codeWord : undefined, contacts: s.contacts.map((c) => c.phone), state: 'AP', me: { name: s.profile.name || undefined } });
  const answer = (text: string): Line => {
    const r = brain.respond(text).reply;
    // Sakhi recognised danger in her own words: only the coordinator's gate may start the countdown
    if (r.sos?.auto) {
      const g = agent.gateAssistantSos({ origin: 'llm', kind: r.sos.kind, silent: r.sos.silent, reason: r.sos.reason, userText: text, confirmation: r.sos.confirmedByUser ? { origin: 'user', at: Date.now() } : null, now: Date.now(), codeWord: s.settings.codeWord });
      if (g.allow) { trigger(g.source, { silent: g.silent, kind: g.kind, origin: 'user' }).catch(() => {}); return { text: '', lang: r.lang, end: true }; }
    }
    return { text: r.speech || r.text, lang: r.lang, end: ENDS.test(text) };
  };
  guardHold('call');
  set({ talking: true });
  talk = startTalk({
    persona: 'sakhi', lang, first: rest ? answer(rest) : { text: GREET[lang], lang }, answer,
    check: (t) => { const a = actOnWords(t, 'sakhi'); return a === 'emergency' ? 'stop' : null; },
    silence: (n) => (n === 1 ? { text: STILL[lang], lang } : null),
  });
  await talk.done;
  talk = null;
  guardRelease('call');
  set({ talking: false });
  if (dark()) void startMic();
}

/** The help-word listener for her language. Telugu gets the bundled offline model with the keyword grammar
 *  (plus the words of her own code word, so it can be heard too). */
export function helpWordGrammar(): string[] | undefined {
  const s = getState();
  if (s.settings.lang !== 'te') return undefined;
  const own = s.settings.triggers.codeWord ? s.settings.codeWord.split(/[\s,.!?]+/).filter(Boolean) : [];
  return [...new Set([...TE_KWS_GRAMMAR.filter((w) => w !== '[unk]'), ...own])].concat('[unk]');
}

function heard(e: { text: string; final?: boolean; alts?: string[]; engine?: string; free?: string }) {
  if (e.engine === 'vosk-te') {
    if (!e.final) return; // a partial grammar result has no free-form check yet
    const a = actOnWords(e.text, 'screen-off', e.free ?? '');
    if (a === 'emergency' || a === 'codeword') { set({ heardAt: Date.now() }); return; }
    const h = understandHeard(e.free ?? '');
    if (h.kind === 'wake') { set({ heardAt: Date.now() }); void converse(h.rest); }
    return;
  }
  for (const t of [e.text, ...(e.alts ?? [])]) {
    const a = actOnWords(t, 'screen-off');
    if (a === 'emergency' || a === 'codeword') { set({ heardAt: Date.now() }); return; }
  }
  if (!e.final) return; // her question is only complete at the end of the sentence
  const h = understandHeard(e.text);
  if (h.kind === 'wake') { set({ heardAt: Date.now() }); void converse(h.rest); }
}

const dark = () => { try { return guardNative ? !guardNative.state().screenOn : false; } catch { return false; } };

/** Turn the feature on. Android only lets a microphone service start while the app is on screen, so this runs when the
 *  app opens; from then on it keeps working with the screen off until the phone restarts or she switches it off. */
export async function startScreenOff(): Promise<ListenStatus> {
  if (!guardNative || !voiceSosNative) { set({ on: false, error: Platform.OS === 'ios' ? 'iPhone does not allow listening with the screen off' : 'Not available on this phone' }); return status; }
  const perm = await getRecordingPermissionsAsync().catch(() => null);
  if (!perm?.granted) { set({ on: false, error: 'Microphone permission is off' }); return status; }
  if (status.on) return status;
  void speechPacks?.support().catch(() => {}); // learns which languages work offline, so the first session picks the right engine
  guardHold('listen');
  subscribed = [
    guardNative.onScreen((e) => { if (e.on) void stopMic(); else if (getState().settings.screenOffListening) void startMic(); }),
    voiceSosNative.onTranscript((t) => heard(t)),
    voiceSosNative.onState((st) => { if (status.on) set({ onDevice: st.onDevice, error: st.error ?? null }); }),
  ];
  set({ on: true, error: null });
  if (dark()) void startMic();
  return status;
}
export async function stopScreenOff() {
  talk?.stop();
  await stopMic();
  subscribed.forEach((s) => s.remove());
  subscribed = [];
  guardRelease('listen');
  set({ on: false, listening: false, talking: false });
}

/** Call once at start-up: follows the setting, and gives the microphone to the evidence recording during an SOS. */
export function initListening() {
  const follow = () => { const want = getState().settings.screenOffListening && getState().onboarding.done; if (want && !status.on && AppState.currentState === 'active') void startScreenOff(); else if (!getState().settings.screenOffListening && status.on) void stopScreenOff(); };
  const a = subscribe(follow);
  const b = AppState.addEventListener('change', (st) => { if (st === 'active') follow(); });
  const c = onIncident((inc) => { if (inc && ['countdown', 'active'].includes(inc.phase)) { if (inc.phase === 'active' || !inc.silent) talk?.stop(); void stopMic(); } else if (!inc && dark()) void startMic(); });
  follow();
  // learn which languages the phone's own recogniser has offline (dictation picks its engine from this), and copy the
  // bundled Telugu model out of the APK once so the first Telugu help word is not delayed by the copy
  void speechPacks?.support().catch(() => {});
  if (getState().settings.lang === 'te') void voiceSosNative?.prepareTelugu().catch(() => {});
  return () => { a(); b.remove(); c(); };
}
