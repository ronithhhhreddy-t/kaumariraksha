// Hybrid search over the on-device library (tool: search_knowledge). Four signals, all computed on the
// phone in a few milliseconds:
//   1. BM25 over the English text, with the query expanded by the concept lexicon (so a Telugu or
//      Hinglish question matches English law text),
//   2. concept overlap between the question and the chunk (language-independent),
//   3. keyword hits — the library's own multilingual keywords (Telugu, Hindi, romanised),
//   4. character n-gram cosine (the same hashed featurizer as the trained models) for spelling slips.
// Scores are combined with fixed weights tuned on the scenario set, then a topic prior from the intent
// re-ranks the top 20 down to k. Only chunks above a minimum score are returned: an empty result means
// "I'm not sure" — Sakhi never answers from nothing.
import { corpus, type KChunk, type Topic } from './knowledge.ts';
import { concepts, expandQuery, type Concept } from './lexicon.ts';
import { normText, featurize, type SparseVec } from '../models/featurize.ts';
import { isFeatureAvailable } from './app-guide.ts';

const STOP = new Set('the a an and or but in on at to for of with by is are was were be been have has had do does did will would can could should may might i you he she it we they me him her us them my your what how where when why who which this that there here am im not no yes any some please tell about get got want need know something someone new today really very just okay ok sakhi one thing'.split(' '));
const tok = (s: string) => normText(s).split(' ').filter((w) => w && w.length > 1 && !STOP.has(w));

interface Index { docs: KChunk[]; toks: string[][]; tf: Map<string, number>[]; df: Map<string, number>; avg: number; vecs: SparseVec[]; kw: string[][]; maxIdf: number }
let IDX: Index | null = null;
function index(): Index {
  if (IDX) return IDX;
  const docs = corpus();
  const toks = docs.map((d) => tok(`${d.title.en} ${d.title.en} ${d.detail} ${d.cite} ${d.keywords.join(' ')}`));
  const tf = toks.map((t) => { const m = new Map<string, number>(); for (const w of t) m.set(w, (m.get(w) || 0) + 1); return m; });
  const df = new Map<string, number>();
  for (const t of toks) for (const w of new Set(t)) df.set(w, (df.get(w) || 0) + 1);
  const avg = toks.reduce((a, t) => a + t.length, 0) / docs.length;
  const vecs = docs.map((d) => featurize(`${d.title.en} ${d.title.te} ${d.title.hi} ${d.keywords.join(' ')}`));
  const kw = docs.map((d) => d.keywords.map((k) => (/^[\x20-\x7e]+$/.test(k) ? ` ${normText(k)} ` : k))
    // a keyword made only of filler words ("what", "how are") is evidence of nothing
    .filter((k) => k.trim().length > 2 && !(k.startsWith(' ') && k.trim().split(' ').every((w) => STOP.has(w)))));
  const maxIdf = Math.log(1 + (docs.length + 0.5) / 0.5);
  IDX = { docs, toks, tf, df, avg, vecs, kw, maxIdf };
  return IDX;
}

const dot = (a: SparseVec, b: SparseVec) => { let s = 0; const [x, y] = a.size < b.size ? [a, b] : [b, a]; for (const [k, v] of x) { const w = y.get(k); if (w) s += v * w; } return s; };

const MIN_COVERAGE = 0.5;
export interface Hit { chunk: KChunk; score: number; parts: { bm25: number; concept: number; kw: number; char: number; prior: number } }
export interface SearchOptions { k?: number; minScore?: number; topics?: Topic[]; kinds?: KChunk['kind'][]; exclude?: Set<string> }

export function search(query: string, opts: SearchOptions = {}): Hit[] {
  const { docs, toks, tf, df, avg, vecs, kw, maxIdf } = index();
  const k = opts.k ?? 4;
  const minScore = opts.minScore ?? 2.2;
  const cs = concepts(query);
  const expanded = expandQuery(query, cs);
  const qt = tok(expanded);
  const own = new Set(tok(query)); // her own words count fully; lexicon expansion words count half
  const qLatin = ` ${normText(query)} `;
  const qRaw = query.normalize('NFKC');
  const qv = featurize(query);
  const N = docs.length;
  // How much of what she said does an entry cover? Words the library has never seen count in full, so one shared
  // word ("my phone", "new job") cannot pull up an unrelated law. Only applied when no concept was recognised.
  const idfOf = (w: string) => { const n = df.get(w); return n ? Math.log(1 + (N - n + 0.5) / (n + 0.5)) : maxIdf; };
  const ownLatin = [...own].filter((w) => /^[a-z0-9]+$/.test(w));
  const ownTotal = ownLatin.reduce((a, w) => a + idfOf(w), 0);
  const hits: Hit[] = [];
  for (let i = 0; i < N; i++) {
    const d = docs[i];
    if (opts.exclude?.has(d.id)) continue;
    // app-help entries about a screen this app does not have (configureAppGuide) are never answers here
    if (d.kind === 'app' && d.screen && !isFeatureAvailable(d.screen)) continue;
    if (opts.kinds && !opts.kinds.includes(d.kind)) continue;
    let bm25 = 0;
    for (const w of new Set(qt)) {
      const f = tf[i].get(w); if (!f) continue;
      const n = df.get(w) || 0;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      bm25 += (own.has(w) ? 1 : 0.5) * idf * ((f * 2.2) / (f + 1.2 * (0.25 + 0.75 * (toks[i].length / avg))));
    }
    let concept = 0;
    for (const c of d.concepts) if (cs.has(c as Concept)) concept += 1;
    let kwScore = 0; let phrase = false; // a whole phrase from the entry was said
    for (const key of kw[i]) {
      const hit = key.startsWith(' ') ? qLatin.includes(key) : qRaw.includes(key);
      if (hit) { const many = key.trim().includes(' '); phrase ||= many; kwScore += many ? 2.5 : 1.6; }
    }
    const char = dot(qv, vecs[i]);
    const prior = opts.topics?.includes(d.topic) ? 1.5 : 0;
    const score = bm25 * 0.9 + concept * 1.6 + Math.min(kwScore, 6) + char * 4 + prior;
    if (!cs.size && ownTotal > 0 && !phrase) { const cov = ownLatin.reduce((a, w) => a + (tf[i].has(w) ? idfOf(w) : 0), 0) / ownTotal; if (cov < MIN_COVERAGE) continue; }
    if (score > 0) hits.push({ chunk: d, score, parts: { bm25, concept, kw: kwScore, char, prior } });
  }
  hits.sort((a, b) => b.score - a.score);
  // evidence rule: a hit needs real lexical or concept evidence, not only a topic prior
  return hits.slice(0, 20).filter((h) => h.score >= minScore && (h.parts.bm25 + h.parts.kw + h.parts.concept * 1.6) >= 1.6).slice(0, k);
}

/** Warm the index (call once at app start so the first question is instant). */
export const warmSearch = () => { index(); };
