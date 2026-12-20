// Turns src/timeline.json (seconds) into frame-exact scenes and phone clips.
// scripts/mix.mjs repeats the scene-start arithmetic for the audio, so keep the
// rounding here and there the same: Math.round(seconds * FPS) on running totals.
import { BRAND } from './brand';
import clipDurations from './clip-durations.json';
import data from './timeline.json';

export const FPS = 30;
const fr = (s: number) => Math.round(s * FPS);

export type Device = keyof typeof BRAND.devices;
const DEFAULT_DEVICE = Object.keys(BRAND.devices)[0] as Device;
export type SceneType = 'title' | 'phone' | 'browser';

type ClipSpec = { c: string; in: number; out: number; dur: number; d?: Device };
type SceneSpec = {
  id: string;
  type: SceneType;
  dur: number;
  vo?: string;
  voAt?: number;
  chimes?: number[];
  beats?: number[];
  kicker?: string;
  title: string;
  accentLine?: string;
  subtitle?: string;
  chips?: string[];
  image?: string;
  images?: string[];
  clips?: ClipSpec[];
};

export type Scene = SceneSpec & { index: number; from: number; frames: number; step: number };

export type PhoneClip = {
  key: string;
  clip: string;
  device: Device;
  from: number; // nominal first frame on screen
  to: number; // nominal end frame (exclusive)
  preroll: number; // frames drawn before `from` while fading in over the previous clip
  enter: 'rise' | 'dissolve' | 'swap';
  exit: 'none' | 'swap' | 'fall';
  exitFrames: number;
  trimBefore: number;
  playbackRate: number;
};

const specs = data.scenes as SceneSpec[];
const durs = clipDurations as Record<string, number>;

let acc = 0;
let step = 0;
export const scenes: Scene[] = specs.map((s, index) => {
  const from = fr(acc);
  acc += s.dur;
  if (s.type !== 'title') step += 1;
  return { ...s, index, from, frames: fr(acc) - from, step: s.type === 'title' ? 0 : step };
});
export const STEPS = step;
export const TOTAL_FRAMES = fr(acc);

const DISSOLVE = 8;
const SWAP = 16;
const FALL = 14;

type Placed = { clip: string; device: Device; from: number; to: number; srcIn: number; srcOut: number };
const placed: Placed[] = [];
for (const s of scenes) {
  if (s.type !== 'phone' || !s.clips) continue;
  let t = 0;
  s.clips.forEach((c, i) => {
    const from = s.from + fr(t);
    t += c.dur;
    const to = i === s.clips!.length - 1 ? s.from + s.frames : s.from + fr(t);
    // Never ask for a frame past the end of the file.
    const fileEnd = (durs[c.c] ?? c.out) - 1 / FPS;
    placed.push({ clip: c.c, device: c.d ?? DEFAULT_DEVICE, from, to, srcIn: c.in, srcOut: Math.min(c.out, fileEnd) });
  });
}

export const phoneClips: PhoneClip[] = placed.map((p, i) => {
  const prev = placed[i - 1];
  const next = placed[i + 1];
  const joinedPrev = prev && prev.to === p.from;
  const joinedNext = next && next.from === p.to;
  const enter = !joinedPrev ? 'rise' : prev.device === p.device ? 'dissolve' : 'swap';
  const preroll = enter === 'dissolve' ? DISSOLVE : enter === 'swap' ? SWAP : 0;
  const exit = !joinedNext ? 'fall' : next.device === p.device ? 'none' : 'swap';
  const exitFrames = exit === 'fall' ? FALL : exit === 'swap' ? SWAP : 0;
  const frames = p.to - p.from + preroll;
  return {
    key: `${p.clip}-${i}`,
    clip: p.clip,
    device: p.device,
    from: p.from,
    to: p.to,
    preroll,
    enter,
    exit,
    exitFrames,
    trimBefore: fr(p.srcIn),
    playbackRate: (p.srcOut - p.srcIn) / (frames / FPS),
  };
});

// Where the background glow sits for each kind of scene.
export const glowX = (type: SceneType) => (type === 'title' ? 960 : type === 'browser' ? 1330 : 1360);
