// Cut every segment in src/segments.json from the raw simulator recordings (../raw)
// into small constant-frame-rate proxies in public/clips/<id>.mp4, 600 px wide, 30 fps.
//
//   node scripts/proxies.mjs            all segments
//   node scripts/proxies.mjs s4a s9b    only these ids
//
// Why it is built this way:
// - Simulator recordings are variable frame rate. Input seeking (-ss before -i) lands a
//   second or more off on them, so each source is decoded once from the start and every
//   segment is trimmed on pts from that one decode.
// - fps=30 runs once on the whole decode, before any trim: the simulator writes a frame only when the
//   screen changes, so trimming the raw stream can catch no frame on a still screen. A second trim
//   still caps each clip's length.
// - `blur` boxes (proxy pixels, optional `from` in source seconds, optional radius `r`)
//   hide personal data: phone numbers, names, payment QR codes, dev-only buttons.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const raw = process.env.RAW_DIR ?? join(root, '..', 'raw');
const out = join(root, 'public', 'clips');
mkdirSync(out, { recursive: true });
const ffmpeg = join(root, 'node_modules', 'ffmpeg-static', 'ffmpeg');
const { segments } = JSON.parse(readFileSync(join(root, 'src', 'segments.json'), 'utf8'));
const only = process.argv.slice(2);

const sourcePath = (src) => {
  if (extname(src)) return join(raw, src);
  for (const ext of ['.mp4', '.mov']) if (existsSync(join(raw, src + ext))) return join(raw, src + ext);
  throw new Error(`no recording for ${src} in ${raw}`);
};

const bySrc = new Map();
for (const s of segments) {
  if (only.length && !only.includes(s.id)) continue;
  bySrc.set(s.src, [...(bySrc.get(s.src) ?? []), s]);
}

const run = (src, segs) =>
  new Promise((resolve, reject) => {
    // Constant 30 fps first, then trim: the simulator writes a frame only when the screen changes, so a trim of a
    // still stretch would catch no frame at all (and one empty output aborts the whole run).
    const parts = [`[0:v]fps=30,split=${segs.length}${segs.map((_, i) => `[i${i}]`).join('')}`];
    segs.forEach((s, i) => {
      const len = (s.to - s.from).toFixed(3);
      let chain = `[i${i}]trim=start=${s.from}:end=${s.to},setpts=PTS-STARTPTS,trim=duration=${len},scale=600:-2:flags=lanczos,setsar=1`;
      (s.blur ?? []).forEach((b, k) => {
        const n = `${i}_${k}`;
        const on = b.from !== undefined ? `:enable='gte(t,${(b.from - s.from).toFixed(3)})'` : '';
        const r = Math.min(b.r ?? 18, Math.floor(Math.min(b.w, b.h) / 2) - 1);
        const cr = Math.min(r, Math.floor(Math.min(b.w, b.h) / 4) - 1); // chroma planes are half size (4:2:0)
        chain += `,split[b${n}][c${n}];[c${n}]crop=${b.w}:${b.h}:${b.x}:${b.y},boxblur=luma_radius=${r}:luma_power=4:chroma_radius=${cr}:chroma_power=4[q${n}];[b${n}][q${n}]overlay=${b.x}:${b.y}${on}`;
      });
      parts.push(`${chain}[o${i}]`);
    });
    const args = ['-hide_banner', '-loglevel', 'error', '-y', '-i', sourcePath(src), '-filter_complex', parts.join(';')];
    segs.forEach((s, i) =>
      args.push('-map', `[o${i}]`, '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(out, `${s.id}.mp4`)),
    );
    const p = spawn(ffmpeg, args, { stdio: 'inherit' });
    p.on('exit', (code) => (code === 0 ? resolve(src) : reject(new Error(`${src} exited ${code}`))));
  });

const results = await Promise.allSettled([...bySrc].map(([src, segs]) => run(src, segs)));
for (const r of results) console.log(r.status === 'fulfilled' ? `ok ${r.value}` : `FAILED ${r.reason.message}`);
console.log('Now run: node scripts/durations.mjs');
