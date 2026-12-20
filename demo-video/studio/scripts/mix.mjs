// Builds the soundtrack from src/timeline.json and muxes it with the silent render:
// voiceover lines at their scene offsets, a soft whoosh at each scene change, a bell at
// each scene's `chimes` (scene-relative seconds), and a quiet synthesised pad that ducks
// under the voice. A limiter, then two-pass loudnorm to -16 LUFS, -1.5 dBTP.
//
//   node scripts/mix.mjs <silent-video-in> <final-out.mp4>
//
// Every sound is synthesised here, so there is nothing to license. Levels that worked:
// pad 0.08 (about -33 LUFS on its own), whoosh 0.45, bell 0.3.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ffmpeg = join(root, 'node_modules', 'ffmpeg-static', 'ffmpeg');
const work = join(root, '..', 'work', 'audio');
mkdirSync(work, { recursive: true });
const [videoIn, finalOut] = process.argv.slice(2);
if (!videoIn || !finalOut) throw new Error('usage: node scripts/mix.mjs <video-in> <final-out>');

const LEVEL = { pad: 0.08, whoosh: 0.32, bell: 0.22 };
// Voiceover tempo: 1.04 keeps the narrator natural but a touch brisker (pitch is kept by atempo).
export const VO_TEMPO = 1.04;
const FPS = 30;
const fr = (s) => Math.round(s * FPS);
const { scenes } = JSON.parse(readFileSync(join(root, 'src', 'timeline.json'), 'utf8'));
let acc = 0;
const placed = scenes.map((s) => {
  const start = fr(acc) / FPS;
  acc += s.dur;
  return { ...s, start };
});
const total = fr(acc) / FPS;

const run = (args, quiet = true) => {
  const r = spawnSync(ffmpeg, ['-hide_banner', ...(quiet ? ['-loglevel', 'error'] : []), '-y', ...args], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
  return r.stderr;
};

// --- Sound design.
const whoosh = join(work, 'whoosh.wav');
run([
  '-f', 'lavfi', '-i', 'anoisesrc=color=pink:duration=1.1:amplitude=0.6:seed=7',
  '-af', 'highpass=f=300,lowpass=f=4200,afade=t=in:d=0.55:curve=qsin,afade=t=out:st=0.55:d=0.55:curve=qsin,aecho=0.6:0.4:40:0.25,pan=stereo|c0=c0|c1=c0',
  '-ar', '48000', whoosh,
]);
const bell = join(work, 'bell.wav');
const partials = [
  [523.25, 0.42, 1.6],
  [1046.5, 0.18, 2.4],
  [1569.75, 0.1, 3.4],
  [2637.0, 0.05, 5.0],
  [784.0, 0.12, 2.0],
];
const bellExpr = partials.map(([f, a, d]) => `${a}*sin(2*PI*${f}*t)*exp(-${d}*t)`).join('+');
run([
  '-f', 'lavfi', '-i', `aevalsrc='(${bellExpr})*min(1,t*200)':s=48000:d=4`,
  '-af', 'aecho=0.7:0.5:60|110:0.3|0.2,lowpass=f=6000,pan=stereo|c0=c0|c1=c0',
  bell,
]);
const pad = join(work, 'pad.wav');
const tones = [
  [130.81, 0.32, 0.05],
  [196.22, 0.22, 0.07],
  [261.63, 0.16, 0.04],
  [327.03, 0.07, 0.09],
  [392.44, 0.06, 0.06],
];
const padExpr = tones.map(([f, a, r]) => `${a}*(0.75+0.25*sin(2*PI*${r}*t))*sin(2*PI*${f}*t)`).join('+');
run([
  '-f', 'lavfi', '-i', `aevalsrc='${padExpr}':s=48000:d=${total.toFixed(2)}`,
  '-af', `lowpass=f=900,chorus=0.6:0.9:50|60:0.4|0.32:0.25|0.4:2|1.3,afade=t=in:d=3,afade=t=out:st=${(total - 4).toFixed(2)}:d=4,pan=stereo|c0=c0|c1=c0`,
  pad,
]);

// --- Mix.
const inputs = [];
const parts = [];
const add = (file) => {
  inputs.push('-i', file);
  return inputs.length / 2 - 1;
};
const ms = (s) => Math.max(0, Math.round(s * 1000));

const voLabels = [];
for (const s of placed) {
  if (!s.vo) continue;
  const i = add(join(root, 'public', 'vo', `${s.vo}.mp3`));
  parts.push(`[${i}:a]atempo=${VO_TEMPO},aresample=48000,pan=stereo|c0=c0|c1=c0,highpass=f=70,acompressor=threshold=0.125:ratio=2.5:attack=8:release=200:makeup=1.4,adelay=${ms(s.start + (s.voAt ?? 0.5))}:all=1[vo${i}]`);
  voLabels.push(`[vo${i}]`);
}
if (!voLabels.length) throw new Error('no scene has a "vo" line');
parts.push(`${voLabels.join('')}amix=inputs=${voLabels.length}:normalize=0:duration=longest,apad=whole_dur=${total.toFixed(3)},asplit=2[vo][sc]`);

const fx = [];
const cuts = placed.slice(1).map((s) => s.start);
if (cuts.length) {
  const wi = add(whoosh);
  parts.push(`[${wi}:a]asplit=${cuts.length}${cuts.map((_, k) => `[w${k}]`).join('')}`);
  cuts.forEach((t, k) => {
    parts.push(`[w${k}]volume=${LEVEL.whoosh},adelay=${ms(t - 0.5)}:all=1[wd${k}]`);
    fx.push(`[wd${k}]`);
  });
}
const bellTimes = placed.flatMap((s) => (s.chimes ?? []).map((c) => s.start + c));
if (bellTimes.length) {
  const bi = add(bell);
  parts.push(`[${bi}:a]asplit=${bellTimes.length}${bellTimes.map((_, k) => `[b${k}]`).join('')}`);
  bellTimes.forEach((t, k) => {
    parts.push(`[b${k}]volume=${LEVEL.bell},adelay=${ms(t)}:all=1[bd${k}]`);
    fx.push(`[bd${k}]`);
  });
}
const pi = add(pad);
parts.push(`[${pi}:a]volume=${LEVEL.pad}[padin]`);
parts.push(`[padin][sc]sidechaincompress=threshold=0.015:ratio=5:attack=60:release=700:makeup=1[pad]`);
parts.push(
  `[vo][pad]${fx.join('')}amix=inputs=${2 + fx.length}:normalize=0:duration=first,atrim=duration=${total.toFixed(3)},alimiter=limit=0.7:attack=3:release=60:level=false,aformat=channel_layouts=stereo[mix]`,
);

const rawMix = join(work, 'mix-raw.wav');
run([...inputs, '-filter_complex', parts.join(';'), '-map', '[mix]', '-ar', '48000', '-c:a', 'pcm_s24le', rawMix]);

// --- Loudness, two passes.
const target = 'I=-16:TP=-1.5:LRA=11';
const log = run(['-i', rawMix, '-af', `loudnorm=${target}:print_format=json`, '-f', 'null', '-'], false);
const m = JSON.parse(log.slice(log.lastIndexOf('{'), log.lastIndexOf('}') + 1));
const mixed = join(work, 'mix.wav');
run([
  '-i', rawMix,
  '-af', `loudnorm=${target}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true,aresample=48000,aformat=channel_layouts=stereo`,
  '-c:a', 'pcm_s24le', mixed,
]);

run(['-i', videoIn, '-i', mixed, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', finalOut]);
console.log(`mix measured ${m.input_i} LUFS, ${m.input_tp} dBTP before normalising -> ${finalOut}`);
