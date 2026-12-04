// Sakhi's voice on the iPhone, all on the device: speech in through Apple's on-device recognizer (our
// native Dictation class), speech out through the iOS voices (expo-speech) in Telugu, Hindi or English.
// Barge-in: starting to talk stops Sakhi speaking. Safe Mode shares the microphone, so it is paused while
// she dictates and resumed afterwards.
import { useEffect, useRef, useState } from 'react';
import * as Speech from 'expo-speech';
import * as Haptics from 'expo-haptics';
import { sakhi } from '@mother/core';
import { dictation, type DictationEvent } from '../../modules/mother-native';
import { safeModeState, startSafeMode, stopSafeMode } from '../sos/safemode';
import { log } from '../platform/log';

type Lang = 'en' | 'te' | 'hi';
let speaking = false;
const speakSubs = new Set<(v: boolean) => void>();
const setSpeaking = (v: boolean) => { speaking = v; speakSubs.forEach((f) => f(v)); };

export function speak(text: string, lang: Lang, opts: { voice?: string; rate?: number } = {}) {
  if (!text.trim()) return;
  Speech.stop();
  setSpeaking(true);
  Speech.speak(text, {
    language: sakhi.speechLocale(lang), voice: opts.voice || undefined, rate: opts.rate ?? 0.95, pitch: 1,
    onDone: () => setSpeaking(false), onStopped: () => setSpeaking(false), onError: () => setSpeaking(false),
  });
}
export function stopSpeaking() { Speech.stop(); setSpeaking(false); }
export function useSpeaking() {
  const [v, setV] = useState(speaking);
  useEffect(() => { speakSubs.add(setV); return () => { speakSubs.delete(setV); }; }, []);
  return v;
}

/** iOS voices for a language (Telugu / Hindi / Indian English). Empty list → the system default voice. */
export async function voicesFor(lang: Lang) {
  const loc = sakhi.speechLocale(lang).toLowerCase();
  const all = await Speech.getAvailableVoicesAsync().catch(() => []);
  return all.filter((v) => v.language?.toLowerCase().replace('_', '-').startsWith(loc.slice(0, 2)))
    .sort((a, b) => (b.language?.toLowerCase() === loc ? 1 : 0) - (a.language?.toLowerCase() === loc ? 1 : 0) || String(b.quality).localeCompare(String(a.quality)));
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

  useEffect(() => {
    const sub = dictation.onEvent((e: DictationEvent) => {
      if (e.type === 'level') setLevel(e.level);
      else if (e.type === 'text') { textRef.current = e.text; setPartial(e.text); }
      else if (e.type === 'state') {
        if (e.running) { setState('listening'); setOnDevice(Boolean(e.onDevice)); return; }
        setState('idle'); setLevel(0);
        const text = (e.text ?? textRef.current).trim();
        textRef.current = ''; setPartial('');
        if (resumeSafeMode.current) { resumeSafeMode.current = false; startSafeMode().catch(() => {}); }
        if (text && e.reason !== 'user-cancel') finalRef.current(text);
      }
    });
    return () => { sub?.remove(); dictation.stop().catch(() => {}); };
  }, []);

  const start = async () => {
    setError(null);
    stopSpeaking(); // barge-in
    try {
      if (safeModeState().running) { resumeSafeMode.current = true; await stopSafeMode(); }
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      await dictation.start(sakhi.speechLocale(lang), 1.4);
    } catch (e) {
      setState('error'); log.warn('voice', 'dictation start failed', e);
      setError(lang === 'te' ? 'వాయిస్ ఇప్పుడు అందుబాటులో లేదు. మైక్ అనుమతి చూడండి, లేదా టైప్ చేయండి.' : lang === 'hi' ? 'आवाज़ अभी उपलब्ध नहीं है। माइक की अनुमति देखें, या टाइप करें।' : 'Voice input is not available right now. Check the microphone permission, or type instead.');
      if (resumeSafeMode.current) { resumeSafeMode.current = false; startSafeMode().catch(() => {}); }
    }
  };
  const stop = async () => { await dictation.stop(); };
  return { state, partial, level, error, onDevice, start, stop, available: dictation.available };
}
