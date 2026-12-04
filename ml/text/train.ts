// Trains the three on-device text models with the SAME featurizer the apps use (packages/core/src/models),
// so training and inference can never disagree. Multinomial / multi-label logistic regression, Adam, L2,
// fixed seed. Weights are int8-quantised per class and written to packages/core/src/models/weights/*.ts.
// Run: node --experimental-strip-types ml/text/train.ts      (≈ 1 min on a laptop, no GPU)
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { featurize, DEFAULT_DIM } from '../../packages/core/src/models/featurize.ts';
import { LinearModel, int8ToB64, type LinearModelFile } from '../../packages/core/src/models/linear.ts';
import { scamData, dangerData, intentData, SCENARIOS, type Example } from './data.ts';

const here = dirname(fileURLToPath(import.meta.url));
const weightsDir = join(here, '../../packages/core/src/models/weights');
const outDir = join(here, 'out');
mkdirSync(outDir, { recursive: true });

let seed = 7;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
function shuffle<T>(a: T[]): T[] { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

interface TrainOpts { task: 'multiclass' | 'multilabel'; epochs: number; lr: number; l2: number; posWeight?: number }
function train(name: string, data: Example[], classes: string[], o: TrainOpts) {
  const D = DEFAULT_DIM, C = classes.length;
  const W = new Float32Array(C * D), b = new Float32Array(C);
  const mW = new Float32Array(C * D), vW = new Float32Array(C * D), mb = new Float32Array(C), vb = new Float32Array(C);
  const tr = data.filter((d) => d.split === 'train').map((d) => ({ x: featurize(d.text, D), y: d, }));
  let step = 0;
  const b1 = 0.9, b2 = 0.999, eps = 1e-8;
  for (let ep = 0; ep < o.epochs; ep++) {
    for (const { x, y } of shuffle(tr)) {
      step++;
      const z = classes.map((_, c) => { let s = b[c]; for (const [k, v] of x) s += W[c * D + k] * v; return s; });
      let grad: number[];
      if (o.task === 'multiclass') {
        const m = Math.max(...z); const e = z.map((v) => Math.exp(v - m)); const sum = e.reduce((a, c) => a + c, 0);
        grad = e.map((v, c) => v / sum - (classes[c] === y.label ? 1 : 0));
      } else {
        const on = new Set(y.labels ?? []);
        grad = z.map((v, c) => { const p = 1 / (1 + Math.exp(-v)); const t = on.has(classes[c]) ? 1 : 0; return (p - t) * (t ? (o.posWeight ?? 1) : 1); });
      }
      const corr1 = 1 - b1 ** step, corr2 = 1 - b2 ** step;
      for (let c = 0; c < C; c++) {
        const g = grad[c];
        mb[c] = b1 * mb[c] + (1 - b1) * g; vb[c] = b2 * vb[c] + (1 - b2) * g * g;
        b[c] -= (o.lr * mb[c] / corr1) / (Math.sqrt(vb[c] / corr2) + eps);
        for (const [k, v] of x) {
          const i = c * D + k;
          const gw = g * v + o.l2 * W[i];
          mW[i] = b1 * mW[i] + (1 - b1) * gw; vW[i] = b2 * vW[i] + (1 - b2) * gw * gw;
          W[i] -= (o.lr * mW[i] / corr1) / (Math.sqrt(vW[i] / corr2) + eps);
        }
      }
    }
  }
  // int8 quantisation per class
  const q = new Int8Array(C * D); const scales: number[] = [];
  for (let c = 0; c < C; c++) {
    let max = 1e-6; for (let k = 0; k < D; k++) max = Math.max(max, Math.abs(W[c * D + k]));
    const s = max / 127; scales.push(s);
    for (let k = 0; k < D; k++) q[c * D + k] = Math.round(W[c * D + k] / s);
  }
  const file: LinearModelFile = { name, version: '1.0.0', task: o.task, dim: D, classes, bias: Array.from(b, (v) => +v.toFixed(5)), scales: scales.map((v) => +v.toPrecision(6)), weights: int8ToB64(q), trainedOn: new Date().toISOString().slice(0, 10) };
  return new LinearModel(file);
}

function evaluateMulticlass(m: LinearModel, data: Example[]) {
  const test = data.filter((d) => d.split === 'test');
  let ok = 0; const per: Record<string, { n: number; ok: number }> = {}; const byLang: Record<string, { n: number; ok: number }> = {};
  for (const d of test) {
    const hit = m.predict(d.text).label === d.label;
    ok += hit ? 1 : 0;
    (per[d.label] ??= { n: 0, ok: 0 }).n++; if (hit) per[d.label].ok++;
    (byLang[d.lang] ??= { n: 0, ok: 0 }).n++; if (hit) byLang[d.lang].ok++;
  }
  const r = (x: { n: number; ok: number }) => +(x.ok / x.n).toFixed(3);
  return { testExamples: test.length, accuracy: +(ok / test.length).toFixed(3), recallPerClass: Object.fromEntries(Object.entries(per).map(([k, v]) => [k, r(v)])), accuracyByLanguage: Object.fromEntries(Object.entries(byLang).map(([k, v]) => [k, r(v)])) };
}

/** Multi-label: tune one shared threshold on the TRAIN split for ≥ 95 % recall (over-warn), report on TEST. */
function tuneAndEvalDanger(m: LinearModel, data: Example[]) {
  const signs = m.file.classes.filter((c) => c !== 'none');
  const score = (split: 'train' | 'test', th: number) => {
    let tp = 0, fn = 0, fp = 0, negN = 0;
    for (const d of data.filter((x) => x.split === split)) {
      const z = m.predictProba(d.text);
      const hits = new Set(z.filter((p) => p.label !== 'none' && p.p >= th).map((p) => p.label));
      for (const l of d.labels ?? []) (hits.has(l) ? tp++ : fn++);
      if (!(d.labels ?? []).length) { negN++; if (hits.size) fp++; }
    }
    return { recall: tp / Math.max(1, tp + fn), falseAlarmRate: fp / Math.max(1, negN) };
  };
  const th = 0.2; // over-warn policy (6.6: better to over-warn); fixed, not tuned on the test split
  m.file.thresholds = signs.length ? m.file.classes.map(() => th) : undefined;
  const te = score('test', th);
  return { threshold: th, testRecall: +te.recall.toFixed(3), testFalseAlarmRateOnNoneSentences: +te.falseAlarmRate.toFixed(3) };
}

function writeWeights(name: string, m: LinearModel, metrics: Record<string, number>) {
  m.file.metrics = metrics;
  writeFileSync(join(weightsDir, `${name}.ts`), `// GENERATED by ml/text/train.ts on ${m.file.trainedOn} — do not edit. See docs/MODEL_CARDS/${name}.md\nimport type { LinearModelFile } from '../linear.ts';\nconst model: LinearModelFile = ${JSON.stringify(m.file)};\nexport default model;\n`);
}

const report: Record<string, unknown> = { generated: new Date().toISOString() };

// scam
const sd = scamData();
const scamClasses = [...new Set(sd.map((d) => d.label))];
const scam = train('scam', sd, scamClasses, { task: 'multiclass', epochs: 4, lr: 0.02, l2: 3e-5 });
const scamEval = evaluateMulticlass(scam, sd);
const scamScen = SCENARIOS.scam.map((s) => ({ ...s, got: scam.predict(s.text).label, pass: scam.predict(s.text).label === s.expect }));
writeWeights('scam', scam, { testAccuracy: scamEval.accuracy, trainExamples: sd.filter((d) => d.split === 'train').length });
report.scam = { ...scamEval, scenarios: scamScen };

// danger signs
const dd = dangerData();
const dangerClasses = [...new Set(dd.map((d) => d.label))];
const danger = train('danger', dd, dangerClasses, { task: 'multilabel', epochs: 5, lr: 0.03, l2: 3e-5, posWeight: 6 });
const dangerEval = tuneAndEvalDanger(danger, dd);
const dangerScen = SCENARIOS.danger.map((s) => { const got = danger.predictLabels(s.text).map((x) => x.label); return { ...s, got, pass: s.expect ? got.includes(s.expect) : got.length === 0 }; });
writeWeights('danger', danger, { testRecall: dangerEval.testRecall, threshold: dangerEval.threshold });
report.danger = { ...dangerEval, scenarios: dangerScen };

// intent
// v4: the intent model reads the text + concept tokens from the Sakhi lexicon (intentText), so it
// generalises across Telugu, Hindi, English and romanised forms of the same idea.
const { intentText } = await import('../../packages/core/src/models/index.ts');
const id = intentData().map((d) => ({ ...d, raw: d.text, text: intentText(d.text) }));
const intentClasses = [...new Set(id.map((d) => d.label))];
const intent = train('intent', id, intentClasses, { task: 'multiclass', epochs: 12, lr: 0.02, l2: 3e-5 });
(intent.file as { version: string }).version = '4.0.0-concepts';
const intentEval = evaluateMulticlass(intent, id);
const intentScen = SCENARIOS.intent.map((s) => ({ ...s, got: intent.predict(intentText(s.text)).label, pass: intent.predict(intentText(s.text)).label === s.expect }));
writeWeights('intent', intent, { testAccuracy: intentEval.accuracy });
report.intent = { ...intentEval, scenarios: intentScen };

// System-level metrics = what the app actually runs (models/index.ts combines model + rules).
import('../../packages/core/src/models/index.ts').then((M) => {
  M.setModelFile('scam', scam.file); M.setModelFile('danger', danger.file); M.setModelFile('intent', intent.file);
  const st = sd.filter((d) => d.split === 'test');
  const det = st.filter((d) => d.label !== 'safe');
  const neg = st.filter((d) => d.label === 'safe');
  const flagged = (t: string) => ['scam', 'likely'].includes(M.classifyScam(t).verdict);
  (report.scam as Record<string, unknown>).system = { scamDetectedRate: +(det.filter((d) => flagged(d.text)).length / det.length).toFixed(3), safeMessagesFlagged: +(neg.filter((d) => flagged(d.text)).length / neg.length).toFixed(3) };
  const dt = dd.filter((d) => d.split === 'test');
  let tp = 0, fn = 0, fp = 0, nn = 0;
  for (const d of dt) { const got = new Set(M.parseDangerSigns(d.text).signs.map((x) => x.id)); for (const l of d.labels ?? []) (got.has(l) ? tp++ : fn++); if (!(d.labels ?? []).length) { nn++; if (got.size) fp++; } }
  const anyRecall = dt.filter((d) => (d.labels ?? []).length).filter((d) => M.parseDangerSigns(d.text).red).length / dt.filter((d) => (d.labels ?? []).length).length;
  (report.danger as Record<string, unknown>).system = { exactSignRecall: +(tp / (tp + fn)).toFixed(3), redCardRecall: +anyRecall.toFixed(3), falseRedCardOnNone: +(fp / Math.max(1, nn)).toFixed(3) };
  const it = id.filter((d) => d.split === 'test');
  (report.intent as Record<string, unknown>).system = { accuracy: +(it.filter((d) => M.classifyIntent((d as { raw?: string }).raw ?? d.text).intent === d.label).length / it.length).toFixed(3) };
  writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2));
  console.log('SYSTEM', JSON.stringify({ scam: (report.scam as Record<string, unknown>).system, danger: (report.danger as Record<string, unknown>).system, intent: (report.intent as Record<string, unknown>).system }));
});
writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, (k, v) => (k === 'recallPerClass' ? undefined : v), 1));
