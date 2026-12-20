// One way to speak a sentence aloud and know when it is finished (a conversation needs that). Android uses the phone's
// own engine through CallVoice.kt; iPhone uses expo-speech. Both work without internet with an installed voice.
import { Platform } from 'react-native';
import * as Speech from 'expo-speech';
import * as Network from 'expo-network';
import { sakhi } from '@mother/core';
import { ttsNative, type TtsVoice } from '../../modules/mother-native';

export type Lang = 'en' | 'te' | 'hi';
/** sakhi: a friend · amma / nanna: a parent on the phone. Plain everyday speech: normal pitch, slightly brisk. */
export type Persona = 'sakhi' | 'amma' | 'nanna';
const STYLE: Record<Persona, { rate: number; pitch: number; male: boolean }> = {
  sakhi: { rate: 1.0, pitch: 1.0, male: false },
  amma: { rate: 1.08, pitch: 1.0, male: false },
  nanna: { rate: 1.04, pitch: 0.9, male: true },
};

// Google's voice names carry no gender, so the known ones are listed (measured on a phone, see SAKHI_AI_TEST_REPORT.md).
// An unknown voice still works: it is used when no listed one is installed.
// Telugu: on a OnePlus CPH2707 (Google TTS, Dec 2026) the owner heard te-in-x-teg as a MALE voice; te-in-x-tee is the female one.
const MALE = /-(hid|hie|end|ene|tem|ted|teg|cxx|enm)-|#male/i;
const FEMALE = /-(hia|hic|ena|enc|ahp|tee|tef|tec|cfn|cfg|enf)-|#female/i;

const cache = new Map<string, Promise<TtsVoice[]>>();
const voices = (lang: Lang) => { if (!cache.has(lang)) cache.set(lang, ttsNative ? ttsNative.voices(lang).catch(() => []) : Promise.resolve([])); return cache.get(lang)!; };
export const forgetVoices = () => cache.clear();

/** Best installed voice: right language and gender, works offline, highest quality. '' = the engine's default.
 *  offline: only voices that need no internet (a network voice is silent in airplane mode — the old Telugu bug). */
export function pickVoice(list: TtsVoice[], lang: Lang, male: boolean, offline = false): string {
  const loc = sakhi.speechLocale(lang).toLowerCase();
  const score = (v: TtsVoice) => (v.locale.toLowerCase() === loc ? 1000 : 0) + ((male ? MALE : FEMALE).test(v.name) ? 200 : (male ? FEMALE : MALE).test(v.name) ? -200 : 0) + (v.network ? -500 : 0) + v.quality / 10;
  const usable = list.filter((v) => v.installed && (!offline || !v.network)).sort((a, b) => score(b) - score(a));
  return usable[0]?.name ?? '';
}

/** Can this language be spoken with no internet? 'missing' = only network voices: the phone must download the voice data. */
export async function offlineVoice(lang: Lang): Promise<'ready' | 'missing' | 'unknown'> {
  if (Platform.OS !== 'android' || !ttsNative) return 'unknown';
  forgetVoices();
  const list = await voices(lang);
  if (!list.length) return 'missing';
  return list.some((v) => v.installed && !v.network) ? 'ready' : 'missing';
}

let online = true;
void Network.getNetworkStateAsync().then((n) => { online = Boolean(n.isInternetReachable ?? n.isConnected); }).catch(() => {});
Network.addNetworkStateListener?.((n) => { online = Boolean(n.isInternetReachable ?? n.isConnected); });

let seq = 0;
let finish: (() => void) | null = null;
let wired = false;
function wire() {
  if (wired || !ttsNative) return;
  wired = true;
  ttsNative.onEvent((e) => { if (e.type !== 'start' && e.id === `say_${seq}`) done(); });
}
function done() { const f = finish; finish = null; f?.(); }

/** Speaks and resolves when the line is over, was stopped, or could not be spoken. Never rejects. */
export async function say(text: string, lang: Lang, persona: Persona = 'sakhi', opts: { voice?: string; rate?: number } = {}): Promise<void> {
  const t = text.replace(/[*_#`]/g, '').trim();
  shutUp();
  if (!t) return;
  const id = ++seq;
  const st = STYLE[persona];
  const rate = opts.rate ?? st.rate;
  return new Promise<void>((resolve) => {
    // a lost "finished" event must not leave the conversation hanging
    const guard = setTimeout(() => { if (id === seq) done(); }, 4_000 + t.length * 130);
    finish = () => { clearTimeout(guard); resolve(); };
    if (Platform.OS === 'android' && ttsNative) {
      wire();
      void voices(lang).then(async (list) => {
        if (id !== seq) return;
        const offline = !online;
        const local = pickVoice(list, lang, st.male, true);
        // a voice she picked may be a network voice: with no internet use the best offline one instead
        // Sakhi and Amma are women: a male voice saved earlier (the old Telugu default) is not used for them
        const wrongGender = !st.male && MALE.test(opts.voice ?? '');
        const picked = opts.voice && !wrongGender && !(offline && list.find((v) => v.name === opts.voice)?.network) ? opts.voice : '';
        const first = picked || pickVoice(list, lang, st.male, offline);
        let ok = await ttsNative!.speak(`say_${id}`, t, sakhi.speechLocale(lang), first, rate, st.pitch).catch(() => false);
        if (!ok && id === seq && local && local !== first) ok = await ttsNative!.speak(`say_${id}`, t, sakhi.speechLocale(lang), local, rate, st.pitch).catch(() => false);
        if (!ok && id === seq) done();
      });
    } else Speech.speak(t, { language: sakhi.speechLocale(lang), voice: opts.voice || undefined, rate, pitch: st.pitch, onDone: () => { if (id === seq) done(); }, onStopped: () => { if (id === seq) done(); }, onError: () => { if (id === seq) done(); } });
  });
}
export function shutUp() {
  seq++;
  done();
  if (Platform.OS === 'android' && ttsNative) ttsNative.stop().catch(() => {}); else Speech.stop().catch(() => {});
}
