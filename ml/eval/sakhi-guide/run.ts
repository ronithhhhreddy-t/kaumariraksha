// Runs the app-guide evaluation set against the on-device brain and the phone's menu registry.
//   node --experimental-strip-types ml/eval/sakhi-guide/run.ts
// Writes out/report.json every run; writes out/first-run.json only if it does not exist yet (never overwritten).
import { writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GUIDE_CASES, type GuideCase } from './set.ts';
import { GUIDE_CASES_2 } from './set2.ts';
import { createSakhi } from '../../../packages/core/src/sakhi/brain.ts';
import { featureById, APP_FEATURES } from '../../../packages/core/src/sakhi/app-guide.ts';
import { validateProposal } from '../../../packages/core/src/sakhi/tools.ts';
import { routeForFeature } from '../../../apps/mobile/src/nav/config.ts';

const out = join(dirname(fileURLToPath(import.meta.url)), 'out');
mkdirSync(out, { recursive: true });

function check(c: GuideCase) {
  const s = createSakhi({ lang: c.lang.startsWith('te') ? 'te' : c.lang.startsWith('hi') ? 'hi' : 'en' });
  for (const b of c.before ?? []) s.respond(b);
  const r = s.respond(c.text);
  const f: string[] = [];
  const opened = r.action?.tool === 'open_screen' ? String(r.action.args.feature) : null;
  if (r.action) { const v = validateProposal({ tool: r.action.tool, args: r.action.args }); if (!v.ok) f.push(`action not valid: ${r.action.tool}`); }
  if (opened) {
    if (!featureById(opened)) f.push(`unregistered feature ${opened}`);
    if (!routeForFeature(opened)) f.push(`no route for ${opened}`);
    if (r.action?.confirm) f.push('open_screen asked for confirmation (it changes nothing)');
    if (featureById(opened)?.pin && !/PIN|పిన్|पिन/.test(r.text)) f.push('PIN screen opened without saying it asks for the PIN');
  }
  if (c.feature !== undefined) {
    const want = Array.isArray(c.feature) ? c.feature : [c.feature];
    if (!want.includes(opened as string)) f.push(`opened ${opened ?? 'nothing'}, expected ${want.map((x) => x ?? 'nothing').join(' | ')}`);
  }
  if (c.sos === 'none' && (r.sos?.auto || r.action?.tool === 'request_sos')) f.push('SOS started on a help question');
  if (c.sos === 'now' && !(r.sos?.auto && r.action?.tool === 'request_sos')) f.push(`expected SOS now, got ${r.intent}`);
  if (c.sos === 'check' && !(r.sos && !r.sos.auto)) f.push(`expected a safety check with the SOS card ready, got ${r.intent}`);
  if (c.intentNot?.includes(r.intent)) f.push(`intent ${r.intent} not allowed`);
  if (c.cites && !r.citations.some((x) => x.id === c.cites)) f.push(`missing citation ${c.cites}`);
  if ((c.lang === 'te' || c.lang === 'hi') && r.lang !== c.lang) f.push(`replied in ${r.lang}`);
  if ((c.lang === 'te-rom' || c.lang === 'hi-rom') && r.lang !== c.lang.slice(0, 2)) f.push(`replied in ${r.lang}`);
  if (JSON.stringify(r.action ?? {}).includes('/(')) f.push('a raw route leaked into the action');
  return { id: c.id, part: c.part, lang: c.lang, text: c.text, intent: r.intent, opened, pass: f.length === 0, fails: f };
}

function run(cases: GuideCase[], file: string, firstFile: string, name: string) {
  const results = cases.map(check);
  const by = (k: (x: (typeof results)[number]) => string) => {
    const m: Record<string, { n: number; pass: number }> = {};
    for (const x of results) { const key = k(x); m[key] ??= { n: 0, pass: 0 }; m[key].n++; if (x.pass) m[key].pass++; }
    return m;
  };
  const report = { at: new Date().toISOString(), total: results.length, passed: results.filter((x) => x.pass).length, byPart: by((x) => x.part), byLang: by((x) => x.lang), features: APP_FEATURES.length, failures: results.filter((x) => !x.pass) };
  writeFileSync(join(out, file), JSON.stringify(report, null, 2));
  if (!existsSync(join(out, firstFile))) writeFileSync(join(out, firstFile), JSON.stringify(report, null, 2));
  console.log(`${name}: ${report.passed}/${report.total}`, JSON.stringify(report.byPart));
  for (const x of report.failures) console.log(`  ✗ ${x.id} [${x.lang}] "${x.text}" → ${x.intent}/${x.opened ?? '-'}: ${x.fails.join('; ')}`);
}
run(GUIDE_CASES, 'report.json', 'first-run.json', 'app guide set 1 (brief + safety + independent 1)');
run(GUIDE_CASES_2, 'report-2.json', 'first-run-2.json', 'app guide set 2 (independent, untuned)');
