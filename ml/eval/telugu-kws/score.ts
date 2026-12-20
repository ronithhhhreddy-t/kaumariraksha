// Scores a decode run with the app's own decision rule (understandHeard), so the numbers match what the phone does.
//   node --experimental-strip-types ml/eval/telugu-kws/score.ts <run-name>
import { readFileSync, writeFileSync } from 'node:fs';
import { understandHeard, understandTeluguPair } from '../../../packages/core/src/listen-words.ts';

type Row = { group: string; text: string; rate: number; snr: number | null; mode: string; heard: string; ms: number; audio_s: number };
const run = process.argv[2] ?? 'first-run';
const dir = new URL('./out/', import.meta.url);
const { rows } = JSON.parse(readFileSync(new URL(`${run}.json`, dir), 'utf8')) as { rows: Row[] };

const out: Record<string, unknown> = {};
const lines: string[] = [`# Telugu offline KWS — ${run} (synthetic voice, NOT real-world validation)`, ''];
const sosOf = (t: string) => understandHeard(t).kind === 'emergency';
const key = (x: Row) => `${x.group}|${x.text}|${x.rate}|${x.snr}`;
const freeBy = new Map(rows.filter((x) => x.mode === 'free').map((x) => [key(x), x.heard] as const));
// combined = what VoskTelugu does on the phone: the grammar recogniser proposes, the free-form transcript of the same
// audio vetoes when it shows the help word sat inside a longer ordinary sentence (the grammar drops unknown words).
const combined = (grammar: string, free: string) => understandTeluguPair(grammar, free).kind === 'emergency';
for (const mode of ['free', 'grammar', 'combined']) {
  const r = rows.filter((x) => x.mode === (mode === 'combined' ? 'grammar' : mode)).map((x) => ({ ...x, heard: mode === 'combined' ? `${x.heard} ‖ ${freeBy.get(key(x)) ?? ''}` : x.heard, sos: mode === 'combined' ? combined(x.heard, freeBy.get(key(x)) ?? '') : sosOf(x.heard) }));
  const em = r.filter((x) => x.group === 'emergency');
  const nm = r.filter((x) => x.group === 'normal');
  const ho = r.filter((x) => x.group === 'normal_heldout');
  const pct = (n: number, d: number) => `${n}/${d} (${d ? Math.round((100 * n) / d) : 0} %)`;
  const tp = em.filter((x) => x.sos).length;
  const fpN = nm.filter((x) => x.sos).length;
  const fpH = ho.filter((x) => x.sos).length;
  const rtf = r.reduce((a, x) => a + x.ms / 1000 / x.audio_s, 0) / r.length;
  out[mode] = { detected: tp, emergency: em.length, falseOnNormal: fpN, normal: nm.length, falseOnHeldout: fpH, heldout: ho.length, realTimeFactor: +rtf.toFixed(3) };
  lines.push(`## ${mode === 'free' ? 'Free-form (no grammar)' : mode === 'grammar' ? 'App grammar (TE_KWS_GRAMMAR)' : 'Combined: grammar proposes, free-form vetoes (shipped policy)'}`, '',
    `- Emergency detected: ${pct(tp, em.length)}`,
    `- False SOS on tuning normals: ${pct(fpN, nm.length)}`,
    `- False SOS on held-out normals: ${pct(fpH, ho.length)}`,
    ...(['clean', 15, 10] as const).map((c) => { const e = em.filter((x) => (x.snr ?? 'clean') === c); return `- Emergency detected at SNR ${c}${c === 'clean' ? '' : ' dB white noise'}: ${pct(e.filter((x) => x.sos).length, e.length)}`; }),
    `- Mean real-time factor on this Mac: ${rtf.toFixed(3)} (decode time / audio length)`, '',
    '| group | said | rate | SNR | heard | SOS |', '|---|---|---|---|---|---|',
    ...r.filter((x) => (x.group === 'emergency') !== x.sos).map((x) => `| ${x.group} | ${x.text} | ${x.rate} | ${x.snr ?? 'clean'} | ${x.heard || '∅'} | ${x.sos ? 'yes' : 'no'} |`), '');
}
writeFileSync(new URL(`${run}.md`, dir), lines.join('\n'));
writeFileSync(new URL(`${run}.score.json`, dir), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
