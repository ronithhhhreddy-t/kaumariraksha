// Scam checker evaluation: the trained classifier alone, the red-flag rules alone, and the full user-facing pipeline
// (classifyScam: verdict + highlighted phrases + reasons). Positive = "the app warns": verdict scam or likely
// (strict) / scam, likely or careful (any warning).
//   node --experimental-strip-types ml/eval/scam/run.ts
import { writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCAM_CASES } from './set.ts';
import { classifyScam, getModel } from '../../../packages/core/src/models/index.ts';
import { checkScam, WHY } from '../../../packages/core/src/scam-rules.ts';

const out = join(dirname(fileURLToPath(import.meta.url)), 'out');
mkdirSync(out, { recursive: true });
const model = getModel('scam');

type Conf = { tp: number; fp: number; tn: number; fn: number };
const metrics = (c: Conf) => { const p = c.tp / (c.tp + c.fp || 1), r = c.tp / (c.tp + c.fn || 1); return { ...c, precision: +p.toFixed(3), recall: +r.toFixed(3), f1: +(2 * p * r / (p + r || 1)).toFixed(3) }; };
const add = (c: Conf, truth: boolean, pred: boolean) => { if (truth && pred) c.tp++; else if (truth) c.fn++; else if (pred) c.fp++; else c.tn++; };
const sys = { model: { tp: 0, fp: 0, tn: 0, fn: 0 }, rules: { tp: 0, fp: 0, tn: 0, fn: 0 }, pipelineStrict: { tp: 0, fp: 0, tn: 0, fn: 0 }, pipelineAnyWarning: { tp: 0, fp: 0, tn: 0, fn: 0 } };
const byCat: Record<string, { n: number; warned: number }> = {}; const byLang: Record<string, { n: number; correct: number }> = {};
const rows: unknown[] = []; const explain: string[] = [];
for (const c of SCAM_CASES) {
  const m = model ? model.predict(c.text) : null;
  const modelPos = Boolean(m && m.label !== 'safe' && m.p >= 0.5);
  const rules = checkScam(c.text);
  const p = classifyScam(c.text);
  const strict = p.verdict === 'scam' || p.verdict === 'likely';
  const any = strict || p.verdict === 'careful';
  add(sys.model, c.scam, modelPos); add(sys.rules, c.scam, rules.verdict === 'scam' || rules.verdict === 'likely'); add(sys.pipelineStrict, c.scam, strict); add(sys.pipelineAnyWarning, c.scam, any);
  (byCat[c.cat] ??= { n: 0, warned: 0 }).n++; if (any) byCat[c.cat].warned++;
  (byLang[c.lang] ??= { n: 0, correct: 0 }).n++; if (any === c.scam) byLang[c.lang].correct++;
  // explanation integrity: every highlighted phrase is in the text, every flag's words are highlighted, every flag has a reason in 3 languages
  for (const ph of p.phrases) if (c.text.normalize('NFKC').slice(ph.start, ph.end) !== ph.text) explain.push(`${c.id}: phrase position wrong (${ph.text})`);
  for (const f of p.flags) { for (const w of f.words) if (!p.phrases.some((ph) => ph.text.toLowerCase() === w)) explain.push(`${c.id}: flag word "${w}" not highlighted`); if (!WHY[f.key]?.why.te || !WHY[f.key]?.why.hi) explain.push(`${c.id}: flag ${f.key} has no reason`); }
  const missing = (c.phrases ?? []).filter((x) => !p.phrases.some((ph) => ph.text.toLowerCase().includes(x.toLowerCase()) || x.toLowerCase().includes(ph.text.toLowerCase())));
  rows.push({ id: c.id, cat: c.cat, lang: c.lang, scam: c.scam, verdict: p.verdict, label: p.label, source: p.source, model: m ? `${m.label}:${m.p.toFixed(2)}` : null, rules: rules.verdict, phrases: p.phrases.map((x) => x.text), missingExpectedPhrases: missing });
}
const report = {
  at: new Date().toISOString(), cases: SCAM_CASES.length, positives: SCAM_CASES.filter((x) => x.scam).length, negatives: SCAM_CASES.filter((x) => !x.scam).length, modelLoaded: Boolean(model),
  systems: Object.fromEntries(Object.entries(sys).map(([k, v]) => [k, metrics(v)])), byCategory: byCat, byLanguage: byLang,
  explanationProblems: explain, expectedPhraseMisses: (rows as { id: string; missingExpectedPhrases: string[] }[]).filter((r) => r.missingExpectedPhrases.length).map((r) => `${r.id}: ${r.missingExpectedPhrases.join(', ')}`),
  rows,
};
writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));
if (!existsSync(join(out, 'first-run.json'))) writeFileSync(join(out, 'first-run.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ systems: report.systems, byCategory: byCat, byLanguage: byLang, explanationProblems: explain.length, expectedPhraseMisses: report.expectedPhraseMisses }, null, 1));
for (const r of rows as { id: string; scam: boolean; verdict: string; model: string; rules: string; phrases: string[] }[]) if ((r.verdict !== 'unclear') !== r.scam) console.log(`  ✗ ${r.id} truth=${r.scam ? 'scam' : 'safe'} verdict=${r.verdict} model=${r.model} rules=${r.rules} [${r.phrases.join(', ')}]`);
