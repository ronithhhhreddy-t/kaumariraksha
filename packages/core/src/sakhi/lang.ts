// Language, script and code-mix detection, and Indic → Latin transliteration. All rules, no network.
//
// Sakhi replies in the language AND the script the user wrote in: Telugu script → Telugu, "naaku bhayam ga
// undi" (romanised Telugu, "Tenglish") → Telugu written in Latin letters, Hinglish → Hindi in Latin letters.
// The script is read from Unicode ranges; romanised Telugu / Hindi are told apart from English by small
// lists of very common function words. The idea (script ranges + marker words + a code-mix flag) follows the
// DPDP-friendly language-ID heuristics in bharatvoiceai (MIT); this is our own code.

export type Lang = 'en' | 'te' | 'hi';
export type Script = 'latin' | 'telugu' | 'devanagari' | 'other-indic' | 'none';

export interface LangInfo {
  /** language Sakhi answers in */
  lang: Lang;
  script: Script;
  /** Telugu or Hindi written in Latin letters */
  romanized: boolean;
  /** two languages mixed in one message (e.g. "naaku help kavali") */
  codeMixed: boolean;
  /** 0..1 */
  confidence: number;
  /** another Indian script we can read but not answer in (ta, kn, ml, bn, gu, pa, or, ur) */
  other: string | null;
}

const RANGES: [string, number, number][] = [
  ['te', 0x0c00, 0x0c7f], ['hi', 0x0900, 0x097f], ['ta', 0x0b80, 0x0bff], ['kn', 0x0c80, 0x0cff], ['ml', 0x0d00, 0x0d7f],
  ['bn', 0x0980, 0x09ff], ['gu', 0x0a80, 0x0aff], ['pa', 0x0a00, 0x0a7f], ['or', 0x0b00, 0x0b7f], ['ur', 0x0600, 0x06ff],
];

// Very common romanised function words. Long, distinctive words count 2; short ambiguous ones count 1.
const TE_ROM = 'pampistunnadu pampadu pampindi chedu bhale baagundi bagundi arustundi aruchindi chestunnadu chestundi istunnadu vellipo chesi chesaru chesadu pettaru pettadu ivvandi cheppu chudandi vachi vachadu ochi unna undhi ledhu entha eppudu nuvvu vadu aame aayana ammayi abbayi kosam kuda kada antunnadu antunnaru mari ayindi aindi avutundi vastundi ostundi naaku naku nenu nennu nanu nannu meeru miru meeku miku undi unnadu unnaru unnanu ledu leda ledhu ela elaa enti emiti emi cheyali cheyyali chestunnaru chestunnadu chesthunnaru chesthunnadu chestanu kodutunnadu kodtunnadu bhayam bayam bhayamga kavali kaavali ikkada akkada evaro evaru ekkada intlo intiki illu bharta bhartha mogudu pillalu paapa papa babu vastunnadu vellali randi kapadandi rakshinchandi cheppandi teliyadu telidu emaina enduku vedhistunnadu vedhistunnaru ippudu raatri ratri nijanga chala inka kani avunu kaadu sare garu andi lo ki ni tho ga'.split(' ');
const HI_ROM = 'shukriya shukriyaa dhanyavaad dhanyawad didi bhaiya behen accha theek kisi ne bola boli bol warna varna jayega jayegi jaega hoga hogi band sab aaj kal kahin karke kiya kar di daal diya di gaya gayi tha thi milega milegi milta mere liye kaun kab mat ab phir uska uski unka apna apni yeh woh vo haan saath baat karta karti karte leke lekar tak pe muft mufat mujhe mujhko mera meri mere main mai hum hai hain hoon hu kya kaise kyun kyon kahan kaha nahi nahin kar karo karu karna raha rahi rahe pati sasural maarta marta maar peeche pichha picha darr dar lagta bachao bachaiye madad kuch koi aap aapka aapki tum bhi bahut abhi ghar paise ladki beti bachcha bachche chahiye sakti sakta wala wali mein aur ko se ka ki ke ji'.split(' ');
const EN = 'the is are am was were my me i you your what how help can do does he she someone somebody please where when why who this that it not with and for to of in on at have has will would should could'.split(' ');
const SHORT = new Set(['lo', 'ki', 'ni', 'tho', 'ga', 'ko', 'se', 'ka', 'ke', 'ji', 'hu', 'main', 'mai', 'hum', 'hai', 'aur', 'mein', 'i', 'me', 'is', 'it', 'to', 'of', 'in', 'on', 'at', 'do', 'he', 'am']);
const fold = (w: string) => w.replace(/([aeiou])\1+/g, '$1');
const TE_SET = new Set(TE_ROM.map(fold));
const HI_SET = new Set(HI_ROM.map(fold));
const EN_SET = new Set(EN);

export function detectLang(text: string, fallback: Lang = 'en'): LangInfo {
  const s = String(text || '');
  const counts: Record<string, number> = {};
  let latin = 0;
  for (const ch of s) {
    const cp = ch.codePointAt(0)!;
    if ((cp >= 65 && cp <= 90) || (cp >= 97 && cp <= 122)) { latin++; continue; }
    for (const [k, a, b] of RANGES) if (cp >= a && cp <= b) { counts[k] = (counts[k] || 0) + 1; break; }
  }
  const indic = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const total = latin + indic.reduce((a, [, n]) => a + n, 0);
  if (!total) return { lang: fallback, script: 'none', romanized: false, codeMixed: false, confidence: 0, other: null };

  if (indic.length && indic[0][1] >= latin * 0.5) {
    const [k, n] = indic[0];
    const codeMixed = latin > 3 && latin >= n * 0.2;
    if (k === 'te') return { lang: 'te', script: 'telugu', romanized: false, codeMixed, confidence: n / total, other: null };
    if (k === 'hi') return { lang: 'hi', script: 'devanagari', romanized: false, codeMixed, confidence: n / total, other: null };
    // Another Indian script: we understand a little through shared words but answer in the fallback language.
    return { lang: fallback === 'en' ? 'en' : fallback, script: 'other-indic', romanized: false, codeMixed, confidence: n / total, other: k };
  }

  // Latin letters: English, Tenglish or Hinglish?
  const words = s.toLowerCase().replace(/[^a-z\s']/g, ' ').split(/\s+/).filter(Boolean).map(fold);
  let te = 0, hi = 0, en = 0;
  for (const w of words) {
    const wt = SHORT.has(w) ? 1 : 2;
    if (TE_SET.has(w)) te += wt;
    if (HI_SET.has(w)) hi += wt;
    if (EN_SET.has(w)) en += wt;
    // Telugu verb endings: -tunnadu, -stunnaru, -ali, -andi ; Hindi: -ta hai, -raha
    if (/(tunna(du|ru|nu|di)|stunna(du|ru)|indi|andi|ali)$/.test(w) && w.length > 4) te += 1;
  }
  const best = Math.max(te, hi);
  const minNeeded = words.length <= 4 ? 2 : 3;
  if (best >= minNeeded && best >= en * 0.6) {
    const lang: Lang = te >= hi ? 'te' : 'hi';
    return { lang, script: 'latin', romanized: true, codeMixed: en > 0, confidence: Math.min(1, best / (best + en + 1)), other: null };
  }
  return { lang: 'en', script: 'latin', romanized: false, codeMixed: best > 0 && en > 0, confidence: Math.min(1, (en + 1) / (en + best + 1)), other: null };
}

/* ───────── Indic → Latin transliteration (readable ASCII, not ISO 15919) ─────────
   Telugu and Devanagari share the same Unicode layout (Telugu = Devanagari + 0x300), so one table covers
   both. Used to answer "Tenglish" / "Hinglish" users in the script they typed. */
const VOWELS: Record<number, string> = { 0x05: 'a', 0x06: 'aa', 0x07: 'i', 0x08: 'ee', 0x09: 'u', 0x0a: 'oo', 0x0b: 'ru', 0x0e: 'e', 0x0f: 'e', 0x10: 'ai', 0x12: 'o', 0x13: 'o', 0x14: 'au' };
const CONS: Record<number, string> = {
  0x15: 'k', 0x16: 'kh', 0x17: 'g', 0x18: 'gh', 0x19: 'ng', 0x1a: 'ch', 0x1b: 'chh', 0x1c: 'j', 0x1d: 'jh', 0x1e: 'ny',
  0x1f: 't', 0x20: 'th', 0x21: 'd', 0x22: 'dh', 0x23: 'n', 0x24: 't', 0x25: 'th', 0x26: 'd', 0x27: 'dh', 0x28: 'n', 0x29: 'n',
  0x2a: 'p', 0x2b: 'ph', 0x2c: 'b', 0x2d: 'bh', 0x2e: 'm', 0x2f: 'y', 0x30: 'r', 0x31: 'r', 0x32: 'l', 0x33: 'l', 0x34: 'zh',
  0x35: 'v', 0x36: 'sh', 0x37: 'sh', 0x38: 's', 0x39: 'h', 0x58: 'q', 0x59: 'kh', 0x5a: 'gh', 0x5b: 'z', 0x5c: 'd', 0x5d: 'rh', 0x5e: 'f', 0x5f: 'y',
};
const SIGNS_TE: Record<number, string> = { 0x3e: 'aa', 0x3f: 'i', 0x40: 'ee', 0x41: 'u', 0x42: 'oo', 0x43: 'ru', 0x46: 'e', 0x47: 'e', 0x48: 'ai', 0x4a: 'o', 0x4b: 'o', 0x4c: 'au' };
const SIGNS_HI: Record<number, string> = { ...SIGNS_TE, 0x45: 'e', 0x47: 'e', 0x49: 'o', 0x4b: 'o' };

export function transliterate(text: string): string {
  const out: string[] = [];
  const chars = [...String(text || '')];
  for (let i = 0; i < chars.length; i++) {
    const cp = chars[i].codePointAt(0)!;
    const base = cp >= 0x0c00 && cp <= 0x0c7f ? 0x0c00 : cp >= 0x0900 && cp <= 0x097f ? 0x0900 : -1;
    if (base < 0) { out.push(chars[i]); continue; }
    const hindi = base === 0x0900;
    const off = cp - base;
    if (off >= 0x66 && off <= 0x6f) { out.push(String(off - 0x66)); continue; }
    if (off === 0x02 || off === 0x01) { // anusvara / candrabindu: m before labials and at a Telugu word end, else n
      const next = chars[i + 1]?.codePointAt(0) ?? 0;
      const nOff = next - base;
      const end = !(next >= base && next <= base + 0x7f);
      out.push([0x2a, 0x2b, 0x2c, 0x2d, 0x2e].includes(nOff) || (end && !hindi) ? 'm' : 'n');
      continue;
    }
    if (off === 0x03) { out.push('h'); continue; }
    if (off === 0x3c || off === 0x4d || off === 0x55 || off === 0x56) continue; // nukta, virama, length marks
    if (VOWELS[off]) { out.push(VOWELS[off]); continue; }
    if (CONS[off] !== undefined) {
      out.push(CONS[off]);
      const next = chars[i + 1]?.codePointAt(0) ?? 0;
      const nOff = next - base;
      const inBlock = next >= base && next <= base + 0x7f;
      const signs = hindi ? SIGNS_HI : SIGNS_TE;
      if (inBlock && nOff === 0x3c) { // nukta: फ़ → f, ज़ → z, क़ → q, ड़ → r … then look at the sign after
        const NUKTA: Record<number, string> = { 0x15: 'q', 0x16: 'kh', 0x17: 'gh', 0x1c: 'z', 0x21: 'r', 0x22: 'rh', 0x2b: 'f' };
        if (NUKTA[off]) out[out.length - 1] = NUKTA[off];
        const n2 = (chars[i + 2]?.codePointAt(0) ?? 0) - base;
        if (signs[n2]) { out.push(signs[n2]); i += 2; continue; }
        if (n2 === 0x4d) { i += 2; continue; }
        i += 1;
        if (hindi && !(n2 >= 0 && n2 < 0x80)) continue; // word ends after the nukta letter: no schwa (सिर्फ़ → sirf)
      } else if (inBlock && signs[nOff]) { out.push(signs[nOff]); i++; continue; }
      else if (inBlock && nOff === 0x4d) { i++; continue; } // virama: no vowel
      // inherent "a" — Hindi deletes it (schwa deletion) at the end of a word (कमल → kamal) and between a
      // vowel and a consonant that carries its own vowel sign (आपके → aapke, गलती → galti). Telugu keeps it.
      const prev = i > 0 ? chars[i - 1].codePointAt(0)! : 0;
      const prevInBlock = prev >= base && prev <= base + 0x7f;
      if (hindi && !inBlock && prevInBlock) continue;
      if (hindi && inBlock && prevInBlock && CONS[nOff] !== undefined && i >= 1) {
        const after = (chars[i + 2]?.codePointAt(0) ?? 0) - base;
        const prevOff = prev - base === 0x3c && i >= 2 ? chars[i - 2].codePointAt(0)! - base : prev - base; // look past a nukta
        const prevIsVowelish = SIGNS_HI[prevOff] !== undefined || VOWELS[prevOff] !== undefined || (CONS[prevOff] !== undefined && !(i >= 2 && (chars[i - 2].codePointAt(0)! - base) === 0x4d));
        if (prevIsVowelish && SIGNS_HI[after] !== undefined && after !== 0x4d) continue;
      }
      out.push('a');
      continue;
    }
    out.push(chars[i]);
  }
  let res = out.join('').replace(/[\u0964\u0965]/g, '.').replace(/\s+([.,!?])/g, '$1');
  if (/[\u0900-\u097f]/.test(text)) {
    // Hinglish spelling habits: final long vowels are written short (raha, bhi, nahin)
    res = res.replace(/\bmen\b/g, 'mein').replace(/aa\b/g, 'a').replace(/ee\b/g, 'i').replace(/eenn?\b/g, 'in').replace(/\bnaheen\b/g, 'nahin');
  }
  return res;
}

/** Render a reply in the user's script: native script as written, or transliterated when she typed romanised. */
export const inUserScript = (text: string, info: Pick<LangInfo, 'romanized'>): string => (info.romanized ? transliterate(text) : text);

/** Speech locale for device TTS / STT. */
export const speechLocale = (l: Lang): string => (l === 'te' ? 'te-IN' : l === 'hi' ? 'hi-IN' : 'en-IN');
