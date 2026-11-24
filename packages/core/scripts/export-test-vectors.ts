// Writes packages/core/test-vectors/*.json from the TypeScript implementation. The Swift WatchCore XCTest
// suite (apps/mobile/targets/WatchCoreTests) runs the SAME vectors, so the watch and the phone can never
// disagree about when an SOS fires, how a PIN is checked or what the SOS SMS says.
// Run: npm run vectors
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluate, type FusionInput } from '../src/fusion.ts';
import { buildSosSms, smsSegments } from '../src/sms.ts';
import { pinProblems, recordFailure, lockedFor } from '../src/pins.ts';
import { schedule, tickLadder, startLadder } from '../src/ladder.ts';
import { pbkdf2, b64 } from '../src/crypto.ts';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'test-vectors');
mkdirSync(out, { recursive: true });
const w = (name: string, data: unknown) => writeFileSync(join(out, name), JSON.stringify(data, null, 1) + '\n');

const scream = (label = 'scream', speaker = 0.1) => [0.8, 0.85, 0.9].map((s) => ({ scream: s, speaker, label }));
const fusionCases: { name: string; input: FusionInput }[] = [
  { name: 'tv scream at home', input: { frames: scream('scream', 0.8), motion: { peakG: 1 }, context: { night: false } } },
  { name: 'scream + shake at night', input: { frames: scream(), motion: { peakG: 3.2 }, context: { night: true } } },
  { name: 'festival cracker', input: { frames: scream('cracker'), context: { night: true }, festival: true } },
  { name: 'phone playing media', input: { frames: scream(), phonePlaying: true, context: { night: true }, motion: { peakG: 3 } } },
  { name: 'jogging', input: { physio: { hr: 165, baseline: 70, elevatedForS: 300, cadence: 160, motionEnergy: 0.8 }, context: { night: false } } },
  { name: 'panic while sitting', input: { physio: { hr: 125, baseline: 72, elevatedForS: 45, cadence: 0, motionEnergy: 0.05 }, context: { night: false } } },
  { name: 'scream + hr spike at night', input: { frames: scream(), physio: { hr: 130, baseline: 70, elevatedForS: 25, cadence: 10, motionEnergy: 0.2 }, context: { night: true } } },
  { name: 'fall + still', input: { motion: { fall: true, stillForS: 32 }, context: { night: false } } },
  { name: 'fall + hr lost', input: { motion: { fall: true, stillForS: 35 }, physio: { lostAfterFall: true }, context: { night: false } } },
  { name: 'watch sos button', input: { physio: { sosButton: true } } },
  { name: 'baby crying', input: { frames: scream('baby_cry'), context: { night: true } } },
  { name: 'glass at home', input: { frames: scream('glass'), context: { night: true, atHome: true } } },
  { name: 'only one loud frame', input: { frames: [{ scream: 0.9 }, { scream: 0.1 }, { scream: 0.2 }], context: { night: true } } },
  { name: 'red zone running', input: { motion: { running: true }, context: { night: false, score: 30 } } },
  { name: 'quiet day', input: { context: { night: false } } },
];
w('fusion.json', fusionCases.map((c) => {
  const r = evaluate(c.input);
  return { name: c.name, input: c.input, expect: { decision: r.decision, kind: r.kind, signals: r.signals, sound: r.sound, physio: r.physio } };
}));

const d = new Date(2026, 10, 24, 21, 42);
const smsCases = [
  { name: 'Sravani', fix: { lat: 17.7231, lng: 83.3012, acc: 12 }, battery: 0.14, kind: 'safety' as const, demo: false },
  { name: 'Sravani', fix: { lat: 17.7231, lng: 83.3012, acc: 12 }, battery: 0.14, kind: 'safety' as const, demo: true },
  { name: 'Lakshmi Narasimha Venkata Durga Devi', fix: { lat: 18.3273, lng: 82.8775, acc: 48 }, battery: 0.05, kind: 'medical' as const, demo: false },
  { name: 'శ్రావణి', fix: null, battery: null, kind: 'safety' as const, demo: false },
];
w('sms.json', smsCases.map((c) => {
  const text = buildSosSms({ ...c, date: d });
  return { input: { ...c, hour: 21, minute: 42 }, expect: { text, segments: smsSegments(text).segments, encoding: smsSegments(text).encoding } };
}));

const pins = ['1234', '0000', '9876', '2580', '12', '12a4', '4826', '7391', '1998', '135790'];
w('pins.json', {
  rules: pins.map((p) => ({ pin: p, birthYear: 1998, problems: pinProblems(p, { birthYear: 1998 }) })),
  throttle: Array.from({ length: 9 }, (_, i) => i + 1).map((fails) => {
    let g = { fails: 0, until: 0 };
    for (let i = 0; i < fails; i++) g = recordFailure(g, 0);
    return { fails, lockedMs: lockedFor(g, 0) };
  }),
});

// PBKDF2 vector with low iterations so XCTest runs fast; the watch uses the same CommonCrypto call at 250k.
const salt = new Uint8Array(16).map((_, i) => i * 7 + 3);
const bits = await pbkdf2('4826', salt, 1000, 32);
w('pbkdf2.json', [{ password: '4826', salt: b64.from(salt), iterations: 1000, length: 32, expect: b64.from(bits) }]);

const contacts = [{ name: 'Amma', phone: '1' }, { name: 'Ravi', phone: '2' }];
let l = startLadder(0);
const ticks: { t: number; index: number }[] = [];
for (const t of [10_000, 20_000, 30_000, 40_000, 60_000, 80_000]) { l = tickLadder(l, contacts, t, 20_000); ticks.push({ t, index: l.index }); }
w('ladder.json', { contacts, interval: 20_000, schedule: schedule(contacts, 0, 20_000).map((s) => ({ at: s.at, name: s.target.name })), ticks });
console.log(`test vectors written to ${out}`);
