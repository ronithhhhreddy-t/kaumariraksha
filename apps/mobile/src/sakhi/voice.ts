// Sakhi's voice on the iPhone, all on the device: speech in through Apple's on-device recognizer (our
// native Dictation class), speech out through the iOS voices (expo-speech) in Telugu, Hindi or English.
// Her answers are written live, so they can't be studio recordings like the app's fixed lines
// (src/audio/prompts). Unless a voice was picked in Sakhi's settings, she uses the most natural voice installed —
// Premium, then Enhanced, then the standard voice, Indian locale and a female voice first.
// Barge-in: starting to talk stops Sakhi speaking. Safe Mode shares the microphone, so it is paused while
// she dictates and resumed afterwards.
import { useEffect, useRef, useState } from 'react';
import * as Speech from 'expo-speech';
import * as Haptics from 'expo-haptics';
import { sakhi, handsFreeWorthy, listenReduce, LISTEN_START, type ListenModel, type ListenEvent } from '@mother/core';
import { dictation, type DictationEvent } from '../../modules/mother-native';
import { safeModeState, startSafeMode, stopSafeMode } from '../sos/safemode';
import { log } from '../platform/log';
import { getState } from '../state/store';
import { say, shutUp, pickVoice } from '../voice/say';
import { ttsNative } from '../../modules/mother-native';
import { isEcho, ownWords } from '../voice/conversation';


type Lang = 'en' | 'te' | 'hi';
let speaking = false;
const speakSubs = new Set<(v: boolean) => void>();
const setSpeaking = (v: boolean) => { speaking = v; speakSubs.forEach((f) => f(v)); };

let seq = 0;
let spokenText = ''; // what she is saying now: the microphone hearing it back is echo, not the user
export function speak(text: string, lang: Lang, opts: { voice?: string; rate?: number } = {}) {
  if (!text.trim()) return;
  if (!ttsNative) Speech.stop();
  const id = ++seq;
  spokenText = text;
  setSpeaking(true);
  const prefs = getState().sakhi;
  const chosen = opts.voice || prefs.voice?.[lang] || '';
  const end = () => { if (id === seq) setSpeaking(false); };
  if (ttsNative) { // Android: 0.95 was set for the iPhone voices; the phone's own engine sounds natural at 1.0
    void say(text, lang, 'sakhi', { voice: chosen || undefined, rate: opts.rate ?? (prefs.rate === 0.95 ? 1 : prefs.rate) }).then(end);
    return;
  }
  void (chosen ? Promise.resolve(chosen) : bestVoice(lang)).then((voice) => {
    if (id !== seq) return; // stopped, or a newer answer started
    Speech.speak(text, {
      language: sakhi.speechLocale(lang), voice: voice || undefined, rate: opts.rate ?? prefs.rate ?? 0.95, pitch: 1,
      onDone: end, onStopped: end, onError: end,
    });
  });
}
export function stopSpeaking() { seq++; if (ttsNative) shutUp(); else Speech.stop(); setSpeaking(false); }
export function useSpeaking() {
  const [v, setV] = useState(speaking);
  useEffect(() => { speakSubs.add(setV); return () => { speakSubs.delete(setV); }; }, []);
  return v;
}

// iOS voice ids carry their quality: com.apple.voice.premium.… / .enhanced. / .compact. Novelty voices
// (Eloquence, the old macOS-style ones) sound robotic, so they go last.
const NOVELTY = /eloquence|speech\.synthesis\.voice/i;
const FEMALE = /isha|veena|lekha|kiyara|geeta|neerja|aditi|raveena|sangeeta|sapna/i;
const tier = (v: Speech.Voice) => /premium/i.test(v.identifier) ? 3 : /enhanced/i.test(v.identifier) || v.quality === Speech.VoiceQuality.Enhanced ? 2 : 1;

/** Voices for a language (Telugu / Hindi / Indian English), most natural first. Empty → the system voice. */
export async function voicesFor(lang: Lang): Promise<Speech.Voice[]> {
  if (ttsNative) {
    const list = (await ttsNative.voices(lang).catch(() => [])).filter((v) => v.installed);
    const first = pickVoice(list, lang, false);
    return list.sort((a, b) => Number(b.name === first) - Number(a.name === first) || b.quality - a.quality)
      .map((v) => ({ identifier: v.name, name: v.name, language: v.locale, quality: v.quality >= 400 ? Speech.VoiceQuality.Enhanced : Speech.VoiceQuality.Default }));
  }
  const loc = sakhi.speechLocale(lang).toLowerCase();
  const all = await Speech.getAvailableVoicesAsync().catch(() => []);
  const norm = (v: Speech.Voice) => v.language?.toLowerCase().replace('_', '-') ?? '';
  const score = (v: Speech.Voice) => (norm(v) === loc ? 1000 : 0) - (NOVELTY.test(v.identifier) ? 10000 : 0) + tier(v) * 10 + (FEMALE.test(v.name) ? 1 : 0);
  return all.filter((v) => norm(v).startsWith(loc.slice(0, 2))).sort((a, b) => score(b) - score(a));
}

const best: Partial<Record<Lang, string>> = {};
/** The voice Sakhi uses when she hasn't picked one (looked up once per language). */
async function bestVoice(lang: Lang) {
  if (best[lang] === undefined) best[lang] = (await voicesFor(lang))[0]?.identifier ?? '';
  return best[lang];
}

export type ListenState = 'idle' | 'listening' | 'error';
/** Hold / tap to talk. Calls onFinal with the recognised text when she stops speaking. */
export function useDictation(lang: Lang, onFinal: (text: string) => void) {
  const [state, setState] = useState<ListenState>('idle');
  const [partial, setPartial] = useState('');
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [onDevice, setOnDevice] = useState<boolean | null>(null);
  const resumeSafeMode = useRef(false);
  const finalRef = useRef(onFinal);
  finalRef.current = onFinal;
  const textRef = useRef('');
  const langRef = useRef(lang);
  langRef.current = lang;
  // Phase 7 listening states (packages/core/src/listen-state.ts): what the screen shows, and the guard that an answer
  // is only taken after end of speech
  const [model, setModel] = useState<ListenModel>(LISTEN_START);
  const send = (e: ListenEvent) => setModel((m) => listenReduce(m, e));
  const talking = useSpeaking();
  // Hands-free: after a spoken question the microphone opens again while Sakhi answers, so she can be interrupted
  // (or hear "help") without a tap. Ends when nothing is heard, or when the orb is tapped to stop.
  const handsFree = useRef(false);
  const duplex = useRef(false);
  useEffect(() => {
    send(talking ? { type: 'answer_ready' } : { type: 'answer_done' });
    if (talking && handsFree.current && dictation.available) { duplex.current = true; void openMic(); }
  }, [talking]);

  useEffect(() => {
    const sub = dictation.onEvent((e: DictationEvent) => {
      if (e.type === 'level') { setLevel(e.level); send({ type: 'level', level: e.level }); }
      else if (e.type === 'text') {
        if (duplex.current && speaking) {
          if (isEcho(e.text, spokenText)) return; // her own voice coming back through the microphone
          if (ownWords(e.text, spokenText) >= 2) { send({ type: 'barge_in' }); stopSpeaking(); }
        }
        textRef.current = e.text; setPartial(e.text); send({ type: 'partial', text: e.text });
      }
      else if (e.type === 'state') {
        if (e.running) { setState('listening'); setOnDevice(Boolean(e.onDevice)); send({ type: 'mic_open' }); return; }
        setState('idle'); setLevel(0);
        let text = (e.text ?? textRef.current).trim();
        textRef.current = ''; setPartial('');
        const wasDuplex = duplex.current;
        duplex.current = false;
        if (wasDuplex && (isEcho(text, spokenText) || !handsFreeWorthy(text))) text = '';
        if (resumeSafeMode.current) { resumeSafeMode.current = false; startSafeMode().catch(() => {}); }
        if (wasDuplex && !text) { handsFree.current = false; send({ type: 'cancel' }); return; } // quiet: hands-free ends, no error
        if (text && e.reason !== 'user-cancel') handsFree.current = true;
        send(e.reason === 'user-cancel' ? { type: 'cancel' } : { type: 'end_of_speech', text });
        if (text && e.reason !== 'user-cancel') finalRef.current(text);
        else if (!text && e.reason !== 'user-cancel') setError(langRef.current === 'te' ? 'ఏమీ వినిపించలేదు. ఆర్బ్ నొక్కి మళ్ళీ చెప్పండి.' : langRef.current === 'hi' ? 'कुछ सुनाई नहीं दिया। ऑर्ब दबाकर फिर बोलिए।' : "I didn't hear anything. Tap the orb and say it again.");
      }
    });
    return () => { sub?.remove(); dictation.stop().catch(() => {}); };
  }, []);

  const start = async () => {
    if (speaking) send({ type: 'barge_in' });
    stopSpeaking(); // barge-in
    await openMic();
  };
  async function openMic() {
    setError(null);
    try {
      if (safeModeState().running) { resumeSafeMode.current = true; await stopSafeMode(); }
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      // Telugu and Hindi speakers pause longer mid-sentence: wait a little more before deciding she has finished
      await dictation.start(sakhi.speechLocale(lang), lang === 'en' ? 1.4 : 1.8);
    } catch (e) {
      setState('error'); send({ type: 'error', message: String(e) }); log.warn('voice', 'dictation start failed', e);
      setError(lang === 'te' ? 'వాయిస్ ఇప్పుడు అందుబాటులో లేదు. మైక్ అనుమతి చూడండి, లేదా టైప్ చేయండి.' : lang === 'hi' ? 'आवाज़ अभी उपलब्ध नहीं है। माइक की अनुमति देखें, या टाइप करें।' : 'Voice input is not available right now. Check the microphone permission, or type instead.');
      if (resumeSafeMode.current) { resumeSafeMode.current = false; startSafeMode().catch(() => {}); }
    }
  }
  const stop = async () => { handsFree.current = false; await dictation.stop(); };
  return { state, phase: model.phase, partial, level, error, onDevice, start, stop, available: dictation.available };
}
