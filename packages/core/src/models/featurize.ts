// Shared text featurizer for the on-device text models (scam detector, danger-sign parser, Sakhi intent).
// The SAME code is used for training (ml/text/train.ts) and for inference in the apps, so there is no
// train/serve skew. Features: word unigrams + bigrams and character 2–4-grams inside word boundaries
// (robust to Telugu / Hindi spelling variation and romanised "Tenglish" / "Hinglish"), hashed with
// FNV-1a into D buckets, sublinear TF, L2-normalised.

export const DEFAULT_DIM = 8192;

/** NFKC, lowercase, keep letters (incl. Indic vowel signs), digits and spaces; fold long vowels in romanised text. */
export function normText(s: string): string {
  return String(s || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/([aeiou])\1+/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function fnv1a(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export type SparseVec = Map<number, number>;

export function featurize(text: string, dim: number = DEFAULT_DIM): SparseVec {
  const t = normText(text);
  const counts = new Map<number, number>();
  const add = (f: string) => { const h = fnv1a(f) % dim; counts.set(h, (counts.get(h) || 0) + 1); };
  const words = t ? t.split(' ') : [];
  for (let i = 0; i < words.length; i++) {
    add('w:' + words[i]);
    if (i + 1 < words.length) add('b:' + words[i] + '_' + words[i + 1]);
    const w = `<${words[i]}>`;
    const chars = [...w];
    for (let n = 2; n <= 4; n++) for (let j = 0; j + n <= chars.length; j++) add(`c${n}:` + chars.slice(j, j + n).join(''));
  }
  let norm = 0;
  for (const [k, v] of counts) { const x = 1 + Math.log(v); counts.set(k, x); norm += x * x; }
  norm = Math.sqrt(norm) || 1;
  for (const [k, v] of counts) counts.set(k, v / norm);
  return counts;
}
