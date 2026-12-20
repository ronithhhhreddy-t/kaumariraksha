// Compares sentences by how they sound. She saves her code word in English letters ("Amma, perugu teesukuravali"),
// but a Telugu or Hindi recogniser writes "అమ్మ పెరుగు తీసుకురావాలి" / "अम्मा पेरुगु …", and an English one writes
// "Amma Peru good the sukuravali". All three must count as the same sentence.

// Telugu (U+0C00) and Devanagari (U+0900) share one layout, so one table by offset serves both.
const CONS: Record<number, string> = {
  0x15: 'k', 0x16: 'k', 0x17: 'g', 0x18: 'g', 0x19: 'n', 0x1a: 'ch', 0x1b: 'ch', 0x1c: 'j', 0x1d: 'j', 0x1e: 'n', 0x1f: 't', 0x20: 't', 0x21: 'd', 0x22: 'd', 0x23: 'n',
  0x24: 't', 0x25: 't', 0x26: 'd', 0x27: 'd', 0x28: 'n', 0x29: 'n', 0x2a: 'p', 0x2b: 'p', 0x2c: 'b', 0x2d: 'b', 0x2e: 'm', 0x2f: 'y', 0x30: 'r', 0x31: 'r', 0x32: 'l', 0x33: 'l', 0x34: 'l',
  0x35: 'v', 0x36: 's', 0x37: 's', 0x38: 's', 0x39: 'h', 0x58: 'k', 0x59: 'k', 0x5a: 'g', 0x5b: 'j', 0x5c: 'd', 0x5d: 'd', 0x5e: 'f', 0x5f: 'y' };
const VOWEL: Record<number, string> = { 0x05: 'a', 0x06: 'a', 0x07: 'i', 0x08: 'i', 0x09: 'u', 0x0a: 'u', 0x0b: 'ru', 0x0d: 'e', 0x0e: 'e', 0x0f: 'e', 0x10: 'ai', 0x11: 'o', 0x12: 'o', 0x13: 'o', 0x14: 'au' };
const SIGN: Record<number, string> = { 0x3e: 'a', 0x3f: 'i', 0x40: 'i', 0x41: 'u', 0x42: 'u', 0x43: 'ru', 0x45: 'e', 0x46: 'e', 0x47: 'e', 0x48: 'ai', 0x49: 'o', 0x4a: 'o', 0x4b: 'o', 0x4c: 'au' };

function toLatin(s: string): string {
  let out = '';
  let open = false; // the last letter was a consonant that still carries its built-in "a"
  const close = () => { if (open) out += 'a'; open = false; };
  for (const ch of s) {
    const cp = ch.codePointAt(0)!;
    const off = cp >= 0x0c00 && cp < 0x0c80 ? cp - 0x0c00 : cp >= 0x0900 && cp < 0x0980 ? cp - 0x0900 : -1;
    if (off < 0) { close(); out += ch; continue; }
    if (CONS[off]) { close(); out += CONS[off]; open = true; continue; }
    if (SIGN[off]) { open = false; out += SIGN[off]; continue; }
    if (off === 0x4d) { open = false; continue; } // virama: no vowel
    if (off === 0x3c) continue; // nukta
    close();
    if (VOWEL[off]) out += VOWEL[off];
    else if (off === 0x01 || off === 0x02) out += 'n';
  }
  close();
  return out;
}

/** Letters that sound alike become one letter; spaces, long vowels and doubled letters disappear. */
export function soundKey(text: string): string {
  return toLatin(String(text || '').normalize('NFC').toLowerCase())
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]/gu, '')
    .replace(/ee|ea/g, 'i').replace(/oo|ou/g, 'u')
    .replace(/ck/g, 'k').replace(/c(?=[eiy])/g, 's').replace(/c(?!h)/g, 'k').replace(/ph/g, 'p').replace(/f/g, 'p').replace(/([tdkgbcjs])h/g, '$1')
    .replace(/w/g, 'v').replace(/z/g, 'j').replace(/q/g, 'k').replace(/x/g, 'ks')
    .replace(/m(?=[tdkgcjs])/g, 'n')
    .replace(/(.)\1+/g, '$1');
}

/** 0–1: how well `sentence` is found by sound inside `text`, wherever it starts and however the words were split. */
export function soundsIn(text: string, sentence: string): number {
  const a = soundKey(sentence);
  const b = soundKey(text);
  if (!a || !b) return 0;
  // edit distance of `a` against the best stretch of `b`
  let prev: number[] = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return Math.max(0, 1 - Math.min(...prev) / a.length);
}

/** A long sentence may lose a sound or two; a short code word must be heard exactly, or everyday words would set it off. */
export function heardCodeWord(text: string, codeWord: string): number {
  const n = soundKey(codeWord).length;
  if (n < 3) return 0;
  const score = soundsIn(text, codeWord);
  if (n >= 14) return score >= 0.86 ? score : 0;
  if (n >= 9) return score >= 0.88 ? score : 0;
  // short: the exact sound, starting and ending at a word's edge ("mala" is not inside "Malayalam")
  const words = String(text).split(/\s+/).map(soundKey).filter(Boolean);
  const k = soundKey(codeWord);
  return words.some((_, i) => { let w = ''; for (let j = i; j < words.length && w.length < k.length; j++) w += words[j]; return w === k; }) ? 1 : 0;
}
