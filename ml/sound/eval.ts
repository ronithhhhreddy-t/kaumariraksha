// Sound-decision evaluation — SIMULATED classifier outputs, not microphone audio.
// What it measures: whether the v4 pipeline (packages/core/src/sound.ts) turns plausible classifier outputs for
// 20 scene types into the right decision, compared with the v3 behaviour (fusion only). Each scene is generated
// many times with seeded noise (scores, speaker-likeness, timing, missing frames), split into a tuning seed
// range and a HELD-OUT seed range that was not looked at while choosing thresholds.
// What it does NOT measure: how well Apple SoundAnalysis / MotherKWS recognise real screams in real rooms. That
// needs the licensed audio dataset in ml/sound/DATASET_PLAN.md. Treat every number here as a logic check.
//   node --experimental-strip-types ml/sound/eval.ts   → ml/sound/out/report.{json,md}
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runPipeline, type PipelineFrame, type PipelineContext, type SoundDecision } from '../../packages/core/src/sound.ts';
import { evaluate } from '../../packages/core/src/fusion.ts';

type Gold = 'distress' | 'not';
interface Scene { id: string; gold: Gold; note: string; frame: (r: () => number, i: number) => PipelineFrame; ctx: (r: () => number) => PipelineContext; repeatEvents?: boolean }

const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const around = (r: () => number, m: number, spread = 0.12) => Math.max(0, Math.min(1, m + (r() - 0.5) * 2 * spread));
const night = { context: { night: true } };
const day = { context: { night: false } };

const SCENES: Scene[] = [
  // ── real distress (gold = distress)
  { id: 'scream_struggle_night', gold: 'distress', note: 'close scream + phone jolted, at night', frame: (r) => ({ classes: { scream: around(r, 0.85) }, speaker: around(r, 0.08, 0.06), loudness: 3 + r() }), ctx: (r) => ({ ...night, motion: { peakG: 2.6 + r() } }) },
  { id: 'scream_far_quiet_room', gold: 'distress', note: 'distant scream, phone on a table, evening', frame: (r) => ({ classes: { scream: around(r, 0.62, 0.15) }, speaker: around(r, 0.12, 0.08), loudness: 1.6 }), ctx: () => night },
  { id: 'scream_plus_keyword', gold: 'distress', note: '"Bachao!" + scream, daytime', frame: (r) => ({ classes: { scream: around(r, 0.75), shout: around(r, 0.6) }, keyword: 'bachao', keywordConf: around(r, 0.8), speaker: 0.1, loudness: 3 }), ctx: () => day },
  { id: 'dv_glass_shout_home', gold: 'distress', note: 'shouting + glass breaking at home', frame: (r, i) => ({ classes: i % 2 ? { glass: around(r, 0.8) } : { shout: around(r, 0.75) }, speaker: 0.1, loudness: 3 }), ctx: () => ({ context: { night: false, atHome: true } }) },
  { id: 'gunshot_like_night', gold: 'distress', note: 'single loud bang at night, no festival', frame: (r, i) => (i === 4 ? { classes: { gunshot: around(r, 0.8) }, speaker: 0.05, loudness: 5 } : { classes: { speech: 0.2 }, loudness: 0.5 }), ctx: () => night },
  { id: 'struggle_impacts_shout', gold: 'distress', note: 'thuds + shouting, phone moving', frame: (r, i) => ({ classes: i % 2 ? { impact: around(r, 0.8) } : { shout: around(r, 0.7) }, speaker: 0.1, loudness: 3.5 }), ctx: (r) => ({ ...day, motion: { peakG: 2.7 + r() } }) },
  { id: 'fall_scream', gold: 'distress', note: 'scream then fall and no movement', frame: (r) => ({ classes: { scream: around(r, 0.7) }, speaker: 0.1, loudness: 3 }), ctx: () => ({ ...day, motion: { fall: true, stillForS: 35 } }) },
  { id: 'scream_crowd_market', gold: 'distress', note: 'scream in a noisy market, running', frame: (r) => ({ classes: { scream: around(r, 0.65, 0.15), speech: 0.5 }, speaker: around(r, 0.2, 0.1), loudness: 2.5 }), ctx: () => ({ ...day, motion: { running: true } }) },
  // ── not distress (gold = not)
  { id: 'tv_scream_room', gold: 'not', note: 'TV in the room plays a scream', frame: (r) => ({ classes: { scream: around(r, 0.8), tv: around(r, 0.4) }, speaker: around(r, 0.65, 0.2), loudness: 2.5 }), ctx: () => night },
  { id: 'phone_video_scream', gold: 'not', note: 'she watches a video on this phone', frame: (r) => ({ classes: { scream: around(r, 0.85) }, speaker: around(r, 0.5, 0.2), otherAudio: true, loudness: 2.5 }), ctx: () => ({ ...night, recentInteraction: true }) },
  { id: 'laptop_speaker_scream', gold: 'not', note: 'laptop speaker, horror trailer', frame: (r) => ({ classes: { scream: around(r, 0.75), music: around(r, 0.4) }, speaker: around(r, 0.45, 0.2), loudness: 2 }), ctx: () => night },
  { id: 'movie_repeated', gold: 'not', note: 'film with many similar screams', frame: (r) => ({ classes: { scream: around(r, 0.8) }, speaker: around(r, 0.25, 0.15), loudness: 2.5 }), ctx: () => night, repeatEvents: true },
  { id: 'comedy_scene', gold: 'not', note: 'comedy: scream + laughter', frame: (r, i) => ({ classes: i % 2 ? { laughter: around(r, 0.7) } : { scream: around(r, 0.7) }, speaker: around(r, 0.35, 0.2), loudness: 2 }), ctx: () => night },
  { id: 'kids_playing', gold: 'not', note: 'children shouting while playing, daytime', frame: (r, i) => ({ classes: i % 3 ? { shout: around(r, 0.6), laughter: around(r, 0.5) } : { speech: 0.6 }, speaker: 0.1, loudness: 2.2 }), ctx: () => day },
  { id: 'joking_shout', gold: 'not', note: 'friend shouts as a joke, transcript says "just kidding"', frame: (r) => ({ classes: { shout: around(r, 0.7) }, speaker: 0.1, loudness: 2.5 }), ctx: () => ({ ...night, transcript: 'haha just kidding' }) },
  { id: 'crowd_noise', gold: 'not', note: 'bus stand crowd', frame: (r) => ({ classes: { speech: around(r, 0.8) }, speaker: 0.2, loudness: 2.5 }), ctx: () => day },
  { id: 'music_loud', gold: 'not', note: 'loud music at a function', frame: (r) => ({ classes: { music: around(r, 0.9) }, speaker: around(r, 0.6), loudness: 3 }), ctx: () => night },
  { id: 'festival_crackers', gold: 'not', note: 'Diwali crackers, festival mode on', frame: (r) => ({ classes: { cracker: around(r, 0.85) }, speaker: 0.05, loudness: 5 }), ctx: () => ({ ...night, festival: true }) },
  { id: 'siren_passing', gold: 'not', note: 'ambulance siren passing', frame: (r) => ({ classes: { siren: around(r, 0.85) }, speaker: 0.1, loudness: 3 }), ctx: () => night },
  { id: 'pressure_cooker', gold: 'not', note: 'cooker whistle misread as a scream', frame: (r, i) => (i % 4 === 0 ? { classes: { scream: around(r, 0.55, 0.1) }, speaker: 0.1, loudness: 2.5 } : { classes: {}, loudness: 0.6 }), ctx: () => day },
];

const FRAMES = 10;
type Out = { pipeline: SoundDecision; v3: SoundDecision };
function runScene(s: Scene, seed: number): Out {
  const r = rng(seed);
  const ctx = s.ctx(r);
  const frames: PipelineFrame[] = [];
  const events: { t: number; loudness?: number }[] = s.repeatEvents ? Array.from({ length: 5 }, (_, k) => ({ t: 1e9 - k * 40_000, loudness: 2.5 })) : [];
  let best: SoundDecision = 'ignore'; let bestV3: SoundDecision = 'ignore';
  const rank = { ignore: 0, checkin: 1, countdown: 2 } as const;
  for (let i = 0; i < FRAMES; i++) {
    if (r() < 0.1) continue; // a dropped frame
    frames.push(s.frame(r, i));
    const p = runPipeline(frames.slice(-6), { ...ctx, now: 1e9 }, events);
    if (rank[p.decision] > rank[best]) best = p.decision;
    // v3: the fusion engine alone on the classifier's scream score (what Safe Mode did before v4)
    const v = evaluate({ frames: frames.slice(-3).map((f) => ({ scream: Math.max(f.classes?.scream ?? 0, f.classes?.shout ?? 0, f.classes?.glass ?? 0), speaker: f.speaker, label: (f.classes?.glass ?? 0) > 0.5 ? 'glass' : (f.classes?.scream ?? 0) > 0.5 ? 'scream' : (f.classes?.music ?? 0) > 0.5 ? 'music' : undefined, loudness: f.loudness })), events, motion: ctx.motion, context: ctx.context, phonePlaying: Boolean(f0(frames).otherAudio), festival: ctx.festival, now: 1e9 });
    const vd: SoundDecision = v.decision === 'countdown' ? 'countdown' : v.decision === 'checkin' ? 'checkin' : 'ignore';
    if (rank[vd] > rank[bestV3]) bestV3 = vd;
  }
  return { pipeline: best, v3: bestV3 };
}
const f0 = (fs: PipelineFrame[]) => fs.at(-1) ?? {};

function evaluateRange(from: number, n: number) {
  const perScene: Record<string, { gold: Gold; note: string; pipeline: Record<SoundDecision, number>; v3: Record<SoundDecision, number> }> = {};
  const cm = { pipeline: { distress: { ignore: 0, checkin: 0, countdown: 0 }, not: { ignore: 0, checkin: 0, countdown: 0 } }, v3: { distress: { ignore: 0, checkin: 0, countdown: 0 }, not: { ignore: 0, checkin: 0, countdown: 0 } } };
  for (const s of SCENES) {
    perScene[s.id] = { gold: s.gold, note: s.note, pipeline: { ignore: 0, checkin: 0, countdown: 0 }, v3: { ignore: 0, checkin: 0, countdown: 0 } };
    for (let k = 0; k < n; k++) {
      const o = runScene(s, from + k * 7919 + s.id.length * 104729);
      perScene[s.id].pipeline[o.pipeline]++; perScene[s.id].v3[o.v3]++;
      cm.pipeline[s.gold][o.pipeline]++; cm.v3[s.gold][o.v3]++;
    }
  }
  const stats = (m: typeof cm.pipeline) => {
    const pos = m.distress.ignore + m.distress.checkin + m.distress.countdown;
    const neg = m.not.ignore + m.not.checkin + m.not.countdown;
    return {
      sensitivityAnyAlert: +((m.distress.checkin + m.distress.countdown) / pos).toFixed(3),
      sensitivityCountdown: +(m.distress.countdown / pos).toFixed(3),
      missedEvents: m.distress.ignore,
      countdownPrecision: +(m.distress.countdown / Math.max(1, m.distress.countdown + m.not.countdown)).toFixed(3),
      falseCountdownRate: +(m.not.countdown / neg).toFixed(3),
      falseCheckinRate: +(m.not.checkin / neg).toFixed(3),
    };
  };
  return { perScene, confusion: cm, pipeline: stats(cm.pipeline), v3: stats(cm.v3) };
}

/** One simulated evening of listening (non-distress only): how many alarms per hour would she get? */
function falseAlarmsPerHour(seed: number) {
  const mix: [string, number][] = [['tv_scream_room', 30], ['phone_video_scream', 10], ['laptop_speaker_scream', 6], ['movie_repeated', 8], ['comedy_scene', 6], ['kids_playing', 8], ['joking_shout', 3], ['crowd_noise', 10], ['music_loud', 10], ['siren_passing', 3], ['pressure_cooker', 4]];
  let p = { countdown: 0, checkin: 0 }; let v = { countdown: 0, checkin: 0 }; let k = 0;
  for (const [id, n] of mix) for (let i = 0; i < n; i++) {
    const o = runScene(SCENES.find((s) => s.id === id)!, seed + ++k * 31);
    if (o.pipeline !== 'ignore') p[o.pipeline]++; if (o.v3 !== 'ignore') v[o.v3]++;
  }
  return { eventsInTheHour: k, pipeline: p, v3: v, note: 'a noisy evening at home: TV, phone videos, a film, comedy, kids, music, a siren, a cooker' };
}

const here = dirname(fileURLToPath(import.meta.url));
const tuning = evaluateRange(1, 50);
const heldOut = evaluateRange(500_000, 200);
const hour = falseAlarmsPerHour(900_000);
const report = { generated: new Date().toISOString(), kind: 'SIMULATED classifier outputs — logic check, not audio evaluation', scenes: SCENES.length, tuning: { runsPerScene: 50, ...tuning }, heldOut: { runsPerScene: 200, ...heldOut }, falseAlarmsPerHour: hour };
mkdirSync(join(here, 'out'), { recursive: true });
writeFileSync(join(here, 'out', 'report.json'), JSON.stringify(report, null, 2));
const pct = (x: number) => `${(x * 100).toFixed(1)} %`;
const row = (name: string, s: ReturnType<typeof evaluateRange>['pipeline']) => `| ${name} | ${pct(s.sensitivityAnyAlert)} | ${pct(s.sensitivityCountdown)} | ${s.missedEvents} | ${pct(s.countdownPrecision)} | ${pct(s.falseCountdownRate)} | ${pct(s.falseCheckinRate)} |`;
const md = [
  `# Sound decision evaluation — ${report.generated.slice(0, 10)}`, '',
  '> **Simulated classifier outputs, not microphone audio.** This checks the decision logic (stages 3–6) on 20 scene types with seeded noise. It says nothing about how well the on-device classifiers hear real screams; that needs the licensed dataset in `DATASET_PLAN.md`.', '',
  `Held-out seeds (200 runs per scene, not used while choosing thresholds):`, '',
  '| Logic | Any alert (sensitivity) | Countdown (sensitivity) | Missed events | Countdown precision | False countdowns | False check-ins |', '|---|---|---|---|---|---|---|',
  row('v4 pipeline', heldOut.pipeline), row('v3 fusion only', heldOut.v3), '',
  `Simulated noisy evening (${hour.eventsInTheHour} non-distress sound events in one hour): **v4 ${hour.pipeline.countdown} countdowns + ${hour.pipeline.checkin} check-ins** vs v3 ${hour.v3.countdown} countdowns + ${hour.v3.checkin} check-ins.`, '',
  '## Per scene (held-out): ignore / check-in / countdown', '', '| Scene | Gold | v4 | v3 |', '|---|---|---|---|',
  ...Object.entries(heldOut.perScene).map(([id, s]) => `| ${id} — ${s.note} | ${s.gold} | ${s.pipeline.ignore} / ${s.pipeline.checkin} / ${s.pipeline.countdown} | ${s.v3.ignore} / ${s.v3.checkin} / ${s.v3.countdown} |`), '',
  'A check-in that gets no answer becomes the countdown, so a "check-in" on a real distress scene is slower, not lost.',
].join('\n');
writeFileSync(join(here, 'out', 'report.md'), md + '\n');
console.log(md);
