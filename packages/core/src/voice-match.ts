// Transliteration-tolerant fuzzy keyword matching for voice SOS and the code word.
// "kapadandi", "kaapaadandi" and "కాపాడండి" all match. Runs on any transcript (on-device ASR on iOS,
// Web Speech on the web) and on the keyword-spotting model's label.
import { heardCodeWord } from './sound-key.ts';

export function normalize(s: string): string {
  return String(s || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/([aeiou])\1+/g, '$1') // kaapaadandi → kapadandi
    .replace(/ee/g, 'i').replace(/oo/g, 'u')
    .replace(/\s+/g, ' ')
    .trim();
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length; const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
export const similarity = (a: string, b: string): number => 1 - levenshtein(a, b) / Math.max(a.length, b.length, 1);

/** Returns the keyword found (fuzzily) in the text, or null. Multi-word keywords match as phrases. */
export function matchKeyword(text: string, keywords: string[]): string | null {
  const t = normalize(text);
  if (!t) return null;
  const words = t.split(' ');
  for (const kw of keywords) {
    const k = normalize(kw);
    if (!k) continue;
    if (t.includes(k)) return kw;
    const kws = k.split(' ');
    for (let i = 0; i + kws.length <= words.length; i++) {
      const win = words.slice(i, i + kws.length).join(' ');
      if (similarity(win, k) >= 0.78) return kw;
    }
  }
  return null;
}

/** Fraction of the sentence's tokens found (fuzzily) in the text, order-insensitive. Code word needs ≥ 0.8. */
export function tokenMatch(text: string, sentence: string): number {
  const tw = normalize(text).split(' ').filter(Boolean);
  const sw = normalize(sentence).split(' ').filter(Boolean);
  if (!sw.length) return 0;
  let hit = 0;
  for (const s of sw) if (tw.some((w) => similarity(w, s) >= 0.75)) hit++;
  return hit / sw.length;
}

export const CODE_WORD_THRESHOLD = 0.8;
export const DEFAULT_CODE_WORD = 'Amma, perugu teesukuravali';

export const SOS_KEYWORDS: Record<'te' | 'hi' | 'en', string[]> = {
  te: ['kapadandi', 'kapadu', 'kaapaadu', 'కాపాడండి', 'కాపాడు', 'help me', 'rakshinchandi', 'రక్షించండి'],
  hi: ['bachao', 'bachaao', 'bachaaiye', 'बचाओ', 'बचाइए', 'madad karo', 'मदद करो', 'help me'],
  en: ['help me', 'help help', 'save me', 'somebody help'],
};
export const ALL_SOS_KEYWORDS = [...new Set([...SOS_KEYWORDS.te, ...SOS_KEYWORDS.hi, ...SOS_KEYWORDS.en])];

export interface VoiceHit { kind: 'keyword' | 'codeword'; match: string; score: number }

/** One call for a transcript: SOS keyword in any language, or the user's code word. */
export function detectVoiceSos(transcript: string, codeWord: string = DEFAULT_CODE_WORD): VoiceHit | null {
  const cw = codeWord ? Math.max(codeWord.trim().length >= 9 ? tokenMatch(transcript, codeWord) : 0, heardCodeWord(transcript, codeWord)) : 0;
  if (cw >= CODE_WORD_THRESHOLD) return { kind: 'codeword', match: codeWord, score: cw };
  const kw = matchKeyword(transcript, ALL_SOS_KEYWORDS);
  return kw ? { kind: 'keyword', match: kw, score: 1 } : null;
}
