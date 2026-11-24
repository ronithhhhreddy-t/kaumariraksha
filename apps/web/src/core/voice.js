// Speech recognition (te-IN / hi-IN / en-IN) and speech synthesis, plus transliteration-tolerant
// fuzzy keyword matching ("kapadandi", "kaapaadandi", "కాపాడండి" all match).

const SR = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
export const canListen = Boolean(SR);
export const canSpeak = typeof speechSynthesis !== 'undefined';

export function listen({ lang = 'en-IN', continuous = true, interim = true, onResult, onEnd, onError, onStart } = {}) {
  if (!SR) { onError?.('unsupported'); return { stop() {}, active: false }; }
  let stopped = false;
  let rec = null;
  let restarts = 0;
  const start = () => {
    rec = new SR();
    rec.lang = lang;
    rec.continuous = continuous;
    rec.interimResults = interim;
    rec.maxAlternatives = 3;
    rec.onstart = () => onStart?.();
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        const alts = [...r].map((a) => a.transcript);
        onResult?.({ text: r[0].transcript, alts, final: r.isFinal, confidence: r[0].confidence });
      }
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture') { stopped = true; onError?.(e.error); }
      else if (e.error === 'network') { onError?.('network'); }
    };
    rec.onend = () => {
      if (!stopped && continuous && restarts < 200) { restarts++; setTimeout(() => { if (!stopped) { try { start(); } catch { /* */ } } }, 250); }
      else onEnd?.();
    };
    try { rec.start(); } catch (e) { onError?.(String(e?.message || e)); }
  };
  start();
  return { stop() { stopped = true; try { rec?.abort(); } catch { /* */ } }, active: true };
}

let voices = [];
if (canSpeak) {
  const load = () => { voices = speechSynthesis.getVoices(); };
  load();
  speechSynthesis.addEventListener?.('voiceschanged', load);
}
export const hasVoiceFor = (lang) => voices.some((v) => v.lang?.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));

export function speak(text, lang = 'en-IN', { rate = 0.98, pitch = 1 } = {}) {
  return new Promise((resolve) => {
    if (!canSpeak || !text) return resolve(false);
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang;
      u.rate = rate;
      u.pitch = pitch;
      const v = voices.find((x) => x.lang === lang) || voices.find((x) => x.lang?.startsWith(lang.slice(0, 2)));
      if (v) u.voice = v;
      u.onend = () => resolve(true);
      u.onerror = () => resolve(false);
      speechSynthesis.speak(u);
      setTimeout(() => resolve(true), Math.min(15000, 600 + text.length * 90));
    } catch { resolve(false); }
  });
}
export const stopSpeaking = () => { try { speechSynthesis.cancel(); } catch { /* */ } };

/* ───────── fuzzy matching: shared with the iPhone and Apple Watch apps ───────── */
export { normalize, levenshtein, similarity, matchKeyword, tokenMatch, SOS_KEYWORDS } from '@mother/core/voice-match.ts';
