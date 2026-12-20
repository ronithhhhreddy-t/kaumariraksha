// NFR.1: Measures real local SOS workflow initiation latency (target < 5000 ms)
// plus offline voice keyword match, danger-sign check, and rights Q&A match latency.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import * as agent from '../packages/core/src/agent/index.ts';
import { matchSosPhrase, selectEmergencyContacts, buildPhase2SosSms, SosTimingTracker } from '../packages/core/src/voice-sos.ts';
import { assessDangerSigns } from '../packages/core/src/maternal.ts';
import { matchRightsQuestion } from '../packages/core/src/rights-matcher.ts';

const iterations = 100;
const sosTimes: number[] = [];
const voiceTimes: number[] = [];
const dangerTimes: number[] = [];
const rightsTimes: number[] = [];

for (let i = 0; i < iterations; i++) {
  const tVoice = performance.now();
  matchSosPhrase('సఖి సహాయం');
  voiceTimes.push(performance.now() - tVoice);

  const tracker = new SosTimingTracker(Date.now());
  const t0 = performance.now();
  const contacts = selectEmergencyContacts([
    { name: 'Kavitha', phone: '+915555501001' },
    { name: 'Lakshmi', phone: '+915555501002' },
    { name: 'Ravi', phone: '+915555501003' },
  ], 3);
  const fix = { lat: 17.6868, lng: 83.2185, acc: 12, t: Date.now() };
  tracker.mark('location');
  agent.createIncident({
    id: `perf_${i}`,
    at: Date.now(),
    source: 'voice',
    env: {
      platform: 'android', network: 'none', signalBars: 0, battery: 0.72, backend: false,
      demo: true, fastDemo: true, demoPhone: '+915555501001', canAutoSms: false, canAutoCall: false,
      bleRelay: false, watchReachable: false, callTarget: '112', siren: true, lang: 'te', pregnantOrInfant: false,
    },
    contacts: contacts.valid.map((c, idx) => ({ id: `c${idx}`, name: c.name, phone: c.phone, relation: 'Family', primary: idx === 0 })),
    profile: { name: 'Ananya (Demo)', medical: '' },
    fix,
  });
  tracker.mark('stateCreated');
  buildPhase2SosSms({ lat: fix.lat, lng: fix.lng, accuracyM: fix.acc }, { demo: true });
  tracker.mark('smsInitiated');
  sosTimes.push(performance.now() - t0);

  const tDanger = performance.now();
  assessDangerSigns({ 'p-bleed': 'yes' }, fix);
  dangerTimes.push(performance.now() - tDanger);

  const tRights = performance.now();
  matchRightsQuestion('పని చేసే చోట నన్ను ఎవరైనా వేధిస్తే నేను ఏం చేయాలి?');
  rightsTimes.push(performance.now() - tRights);
}

const stats = (arr: number[]) => {
  const s = [...arr].sort((a, b) => a - b);
  const r = (n: number) => Math.round(n * 1000) / 1000;
  return {
    medianMs: r(s[Math.floor(s.length / 2)]),
    p95Ms: r(s[Math.min(s.length - 1, Math.ceil(s.length * 0.95) - 1)]),
    maxMs: r(s[s.length - 1]),
  };
};

const report = {
  generatedAt: new Date().toISOString(),
  environment: `Node ${process.version} (${process.platform}/${process.arch}) — logic benchmark (excludes GPS cold-fix & cellular SMS modem latency)`,
  iterations,
  sosWorkflowInit: stats(sosTimes),
  voiceKeywordMatch: stats(voiceTimes),
  maternalDangerCheck: stats(dangerTimes),
  rightsQaMatch: stats(rightsTimes),
  meets5sTarget: Math.max(...sosTimes) < 5000,
};

mkdirSync('docs/evidence', { recursive: true });
writeFileSync(join('docs/evidence', 'perf-sos.json'), JSON.stringify(report, null, 2));
console.log('=== NFR.1 Offline Core Performance Benchmark ===');
console.log(`SOS workflow init : median=${report.sosWorkflowInit.medianMs}ms p95=${report.sosWorkflowInit.p95Ms}ms max=${report.sosWorkflowInit.maxMs}ms (target < 5000ms)`);
console.log(`Voice phrase match: median=${report.voiceKeywordMatch.medianMs}ms p95=${report.voiceKeywordMatch.p95Ms}ms`);
console.log(`Danger-sign check : median=${report.maternalDangerCheck.medianMs}ms p95=${report.maternalDangerCheck.p95Ms}ms`);
console.log(`Rights Q&A match  : median=${report.rightsQaMatch.medianMs}ms p95=${report.rightsQaMatch.p95Ms}ms`);
if (!report.meets5sTarget) process.exit(1);
