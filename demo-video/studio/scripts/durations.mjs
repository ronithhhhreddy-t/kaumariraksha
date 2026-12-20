// Writes src/clip-durations.json (seconds per clip in public/clips) and prints the
// voiceover lengths in public/vo, which set each scene's minimum duration.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ffprobe = createRequire(import.meta.url)('@ffprobe-installer/ffprobe').path;
const dur = (file) =>
  Number(spawnSync(ffprobe, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' }).stdout.trim());

const list = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => !f.startsWith('.')).sort() : []);

const clips = {};
for (const f of list(join(root, 'public', 'clips')).filter((f) => f.endsWith('.mp4'))) clips[f.replace(/\.mp4$/, '')] = dur(join(root, 'public', 'clips', f));
writeFileSync(join(root, 'src', 'clip-durations.json'), JSON.stringify(clips, null, 2) + '\n');
console.log(`${Object.keys(clips).length} clips -> src/clip-durations.json`);

for (const f of list(join(root, 'public', 'vo'))) { const d = dur(join(root, 'public', 'vo', f)); console.log(`vo ${f}  ${d.toFixed(2)} s  (${(d / 1.04).toFixed(2)} s at the mix tempo 1.04)`); }
