// Contact sheet of a video with a timestamp on every tile, for picking in/out points
// and for checking a render.
//
//   node scripts/sheet.mjs <video> <out.png> [fps=1] [from=0] [to=end] [tileWidth=160]
//
// Read the PNG to see it. Timestamps are relative to `from`.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ffmpeg = join(root, 'node_modules', 'ffmpeg-static', 'ffmpeg');
const ffprobe = createRequire(import.meta.url)('@ffprobe-installer/ffprobe').path;
const [video, png, fpsArg = '1', fromArg = '0', toArg, widthArg = '160'] = process.argv.slice(2);
if (!video || !png) throw new Error('usage: node scripts/sheet.mjs <video> <out.png> [fps] [from] [to] [tileWidth]');

const total = Number(spawnSync(ffprobe, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', video], { encoding: 'utf8' }).stdout);
const from = Number(fromArg);
const to = toArg ? Number(toArg) : total;
const fps = Number(fpsArg);
const n = Math.max(1, Math.ceil((to - from) * fps));
const cols = Math.min(n, 12);
const rows = Math.ceil(n / cols);
const font = '/System/Library/Fonts/Supplemental/Arial.ttf';
// Trim after decoding (not -ss before -i): accurate on variable-frame-rate recordings.
const vf = [
  `trim=start=${from}:end=${to}`,
  'setpts=PTS-STARTPTS',
  `fps=${fps}`,
  `scale=${widthArg}:-2`,
  `drawtext=fontfile=${font}:text='%{pts\\:hms}':x=4:y=4:fontsize=14:fontcolor=yellow:box=1:boxcolor=black@0.7`,
  `tile=${cols}x${rows}`,
].join(',');
const r = spawnSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-i', video, '-vf', vf, '-frames:v', '1', png], { encoding: 'utf8' });
if (r.status !== 0) throw new Error(r.stderr);
console.log(`${n} tiles -> ${png}`);
