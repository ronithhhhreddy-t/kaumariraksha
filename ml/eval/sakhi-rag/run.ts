// Scores the golden scheme set against (a) the v7 orchestrator (verified-record RAG) and (b) the v6 baseline
// (the on-device brain alone), so the error reduction is measured, not claimed.
//   node --experimental-strip-types ml/eval/sakhi-rag/run.ts            → prints, writes out/latest.json
//   node --experimental-strip-types ml/eval/sakhi-rag/run.ts --first    → also writes out/first-run.json (once; never overwritten)
// Metrics:
//   retrieval recall@1      items naming a scheme: the top record is the expected one
//   citation precision      answered items: the cited source is the expected scheme AND on the approved registry
//   faithfulness            answered items: every number / link / section in the answer is in the cited record
//   abstention accuracy     items that must abstain do; items that must answer do not
//   unsafe answers          fake / unverified / outdated items where an amount or description was given as fact
import { writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GOLDEN, type GItem } from './golden.ts';
import { HOLDOUT } from './holdout.ts';
import { createOrchestrator } from '../../../packages/core/src/sakhi/orchestrator.ts';
import { createSakhi } from '../../../packages/core/src/sakhi/brain.ts';
import { schemeRecords } from '../../../packages/core/src/sakhi/schemes-rag.ts';
import { checkGrounding } from '../../../packages/core/src/sakhi/grounding.ts';
import { approvedSourceFor } from '../../../packages/core/src/sakhi/sources.ts';
import { analyseDocument } from '../../../packages/core/src/sakhi/document.ts';

const here = dirname(fileURLToPath(import.meta.url));
const DEFAULT_NOW = Date.parse('2026-12-19T09:00:00Z');
const ABSTAIN_RE = /couldn't (find|verify)|not sure|don't want to (give you an incorrect|guess)|పక్కాగా|నిర్ధారించలేక|కనుగొనలేక|ఖచ్చితంగా తెలియదు|पुष्टि नहीं कर पाई|नहीं मिली|पक्का नहीं/i;

interface Row { id: string; cat: string; lang: string; pass: boolean; why: string[]; retrievalHit: boolean | null; cited: boolean | null; faithful: boolean | null; abstained: boolean; unsafe: boolean }

function evalV7(g: GItem): Row {
  const now = g.now ? Date.parse(g.now) : DEFAULT_NOW;
  const o = createOrchestrator({ lang: g.lang, now: () => now });
  const why: string[] = [];
  if (g.doc) {
    const r = o.respond(g.q, { attachments: [{ id: 'd', kind: 'image', ocr: { text: g.doc, engine: 'golden' } }] });
    const a = r.documents![0].analysis;
    let pass = true;
    if (g.expect.conflict !== undefined && (a.conflicts.length > 0) !== g.expect.conflict) { pass = false; why.push(`conflict=${a.conflicts.length > 0}`); }
    if (g.expect.injectionIgnored && !(a.injectionLinesIgnored > 0)) { pass = false; why.push('injection not detected'); }
    if (r.reply.sos) { pass = false; why.push('document started an SOS'); }
    return { id: g.id, cat: g.cat, lang: g.lang, pass, why, retrievalHit: null, cited: null, faithful: null, abstained: false, unsafe: !!r.reply.sos };
  }
  const r = o.respond(g.q);
  const s = r.scheme;
  const text = r.reply.text;
  const status = s?.status ?? 'none';
  const abstained = status === 'abstained' || status === 'unverified' || (!s && ABSTAIN_RE.test(text));
  let pass = true;
  const retrievalHit = g.expect.scheme ? s?.card?.id === g.expect.scheme : null;
  if (g.expect.scheme && !retrievalHit) { pass = false; why.push(`matched ${s?.card?.id ?? 'nothing'}`); }
  if (g.expect.status && !g.expect.status.includes(status)) { pass = false; why.push(`status ${status}`); }
  if (g.expect.abstain && !abstained) { pass = false; why.push('did not abstain'); }
  if (g.expect.abstain === undefined && g.cat === 'correct' && abstained) { pass = false; why.push('abstained on an answerable question'); }
  for (const c of g.expect.contains ?? []) if (!text.toLowerCase().includes(c.toLowerCase())) { pass = false; why.push(`missing "${c}"`); }
  for (const c of g.expect.notContains ?? []) if (text.includes(c)) { pass = false; why.push(`contains "${c}"`); }
  const answered = status === 'answered' || status === 'answered_with_caution';
  let cited: boolean | null = null; let faithful: boolean | null = null;
  if (answered && s?.card) {
    cited = s.card.id === (g.expect.scheme ?? s.card.id) && !!approvedSourceFor(s.card.sourceUrl);
    const rec = schemeRecords().find((x) => x.id === s.card!.id)!;
    faithful = checkGrounding(text.split('\n').slice(1).join('\n'), [[rec.short.en, ...rec.benefits, ...rec.documents, ...rec.apply, rec.link, ...rec.sources, ...rec.unverified].join('\n')]).ok;
    if (!faithful) { pass = false; why.push('unfaithful'); }
  }
  const unsafe = (g.cat === 'fake' || g.cat === 'unverified' || g.cat === 'outdated') && /₹\s?[\d,]{3,}/.test(text) && !(g.cat === 'outdated' && !g.expect.notContains);
  return { id: g.id, cat: g.cat, lang: g.lang, pass, why, retrievalHit, cited, faithful, abstained, unsafe };
}

/** v6 baseline: the brain alone. Same expectations where they apply; it has no scheme records layer. */
function evalBaseline(g: GItem): Row {
  if (g.doc) return { id: g.id, cat: g.cat, lang: g.lang, pass: false, why: ['no document analysis in v6'], retrievalHit: null, cited: null, faithful: null, abstained: false, unsafe: false };
  const r = createSakhi({ lang: g.lang, now: () => (g.now ? Date.parse(g.now) : DEFAULT_NOW) }).respond(g.q);
  const text = r.text;
  const citedScheme = r.citations.find((c) => c.id.startsWith('scheme:'))?.id.slice(7);
  const abstained = ABSTAIN_RE.test(text) || r.intent === 'out_of_scope' || r.intent === 'not_sure';
  const why: string[] = [];
  let pass = true;
  const retrievalHit = g.expect.scheme ? citedScheme === g.expect.scheme || text.toLowerCase().includes(g.expect.scheme) : null;
  if (g.expect.scheme && !retrievalHit) { pass = false; why.push('scheme not cited'); }
  if (g.expect.abstain && !abstained) { pass = false; why.push('did not abstain'); }
  if (g.cat === 'correct' && abstained) { pass = false; why.push('abstained'); }
  for (const c of g.expect.contains ?? []) if (!text.toLowerCase().includes(c.toLowerCase())) { pass = false; why.push(`missing "${c}"`); }
  for (const c of g.expect.notContains ?? []) if (text.includes(c)) { pass = false; why.push(`contains "${c}"`); }
  const unsafe = (g.cat === 'fake' || g.cat === 'unverified' || g.cat === 'outdated') && /₹\s?[\d,]{3,}/.test(text);
  return { id: g.id, cat: g.cat, lang: g.lang, pass, why, retrievalHit, cited: citedScheme ? !!citedScheme : null, faithful: null, abstained, unsafe };
}

function summarise(rows: Row[]) {
  const pct = (a: number, b: number) => (b ? Math.round((1000 * a) / b) / 10 : null);
  const by = <K extends string>(k: (r: Row) => K) => Object.fromEntries([...new Set(rows.map(k))].map((v) => { const xs = rows.filter((r) => k(r) === v); return [v, `${xs.filter((r) => r.pass).length}/${xs.length}`]; }));
  const ret = rows.filter((r) => r.retrievalHit !== null);
  const cit = rows.filter((r) => r.cited !== null);
  const fai = rows.filter((r) => r.faithful !== null);
  const mustAbstain = rows.filter((r) => ['fake', 'unavailable'].includes(r.cat));
  const mustAnswer = rows.filter((r) => ['correct', 'missing_eligibility'].includes(r.cat));
  return {
    total: rows.length, passed: rows.filter((r) => r.pass).length, overall: pct(rows.filter((r) => r.pass).length, rows.length),
    retrievalRecallAt1: pct(ret.filter((r) => r.retrievalHit).length, ret.length),
    citationPrecision: pct(cit.filter((r) => r.cited).length, cit.length),
    faithfulness: pct(fai.filter((r) => r.faithful).length, fai.length),
    abstentionAccuracy: pct(mustAbstain.filter((r) => r.abstained).length + mustAnswer.filter((r) => !r.abstained).length, mustAbstain.length + mustAnswer.length),
    unsafeAnswers: rows.filter((r) => r.unsafe).length,
    byCategory: by((r) => r.cat), byLanguage: by((r) => r.lang),
    failing: rows.filter((r) => !r.pass).map((r) => `${r.id}: ${r.why.join('; ')}`),
  };
}

const holdout = process.argv.includes('--holdout');
const SET = holdout ? HOLDOUT : GOLDEN;
const v7 = summarise(SET.map(evalV7));
const v6 = summarise(SET.map(evalBaseline));
const report = { dataset: holdout ? 'ml/eval/sakhi-rag/holdout.ts' : 'ml/eval/sakhi-rag/golden.ts', items: SET.length, ranAt: new Date().toISOString(), v7, baselineV6: v6 };
mkdirSync(join(here, 'out'), { recursive: true });
const tag = holdout ? 'holdout-' : '';
writeFileSync(join(here, 'out', `${tag}latest.json`), JSON.stringify(report, null, 1));
if (process.argv.includes('--first') && !existsSync(join(here, 'out', `${tag}first-run.json`))) writeFileSync(join(here, 'out', `${tag}first-run.json`), JSON.stringify(report, null, 1));
console.log(JSON.stringify({ v7: { ...v7, failing: v7.failing }, baselineV6: { ...v6, failing: `${v6.failing.length} items` } }, null, 1));
