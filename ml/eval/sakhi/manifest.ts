// Writes out/manifest.json: dataset version, split sizes, language / category counts and a SHA-256 of each
// scenario file, so an evaluation report can always be traced to the exact dataset it ran on.
//   node --experimental-strip-types ml/eval/sakhi/manifest.ts
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCENARIOS, HOLDOUT, HOLDOUT2, type Scenario } from './scenarios.ts';
import { HOLDOUT3 } from './holdout3.ts';

const here = dirname(fileURLToPath(import.meta.url));
const count = (xs: Scenario[], k: (s: Scenario) => string) => xs.reduce<Record<string, number>>((m, s) => ({ ...m, [k(s)]: (m[k(s)] ?? 0) + 1 }), {});
const sha = (f: string) => createHash('sha256').update(readFileSync(join(here, f))).digest('hex');
const splits = { main: SCENARIOS, holdout1: HOLDOUT, holdout2: HOLDOUT2, holdout3: HOLDOUT3 };
// leakage check: no exact duplicate text across splits
const seen = new Map<string, string>(); const dupes: string[] = [];
for (const [name, xs] of Object.entries(splits)) for (const s of xs) { const k = s.text.trim().toLowerCase(); if (seen.has(k) && seen.get(k) !== name) dupes.push(`${seen.get(k)} ↔ ${name}: ${s.text}`); seen.set(k, name); }
const manifest = {
  id: 'sakhi-scenarios', version: '2026.11.26', generated: new Date().toISOString(),
  source: 'hand-written by the project team; synthetic (not real user conversations); never used to train the intent model',
  license: 'project licence (MIT)', review: 'Telugu / Hindi lines need native-speaker review',
  splits: Object.fromEntries(Object.entries(splits).map(([k, v]) => [k, { n: v.length, byLanguage: count(v, (s) => s.lang), byCategory: count(v, (s) => s.cat) }])),
  firstRun: { holdout1: '24/40 (60.0%)', holdout2: '20/32 (62.5%)', holdout3: '47/64 (73.4%)' },
  files: { 'scenarios.ts': sha('scenarios.ts'), 'holdout3.ts': sha('holdout3.ts') },
  leakage: { exactDuplicatesAcrossSplits: dupes },
};
mkdirSync(join(here, 'out'), { recursive: true });
writeFileSync(join(here, 'out', 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`manifest: ${Object.values(splits).reduce((a, v) => a + v.length, 0)} scenarios, ${dupes.length} cross-split duplicates`);
