// Phase 5 fusion (physiological signal), PIN rules / throttling / duress, SMS builder, ladder, arrival.
import { describe, it, expect } from 'vitest';
import { evaluate } from '../src/fusion.ts';
import { pinProblems, verifyPin, recordFailure, lockedFor, freshGuard, isSequence } from '../src/pins.ts';
import { makePinRecord } from '../src/crypto.ts';
import { buildSosSms, buildLocalSms, smsSegments, isGsm7, asciiName, medicalLine } from '../src/sms.ts';
import { schedule, startLadder, tickLadder } from '../src/ladder.ts';
import { startArrival, tickArrival, checkInArrival } from '../src/arrival.ts';
import { detectVoiceSos } from '../src/voice-match.ts';

const scream = [{ scream: 0.8, label: 'scream' }, { scream: 0.85, label: 'scream' }, { scream: 0.9, label: 'scream' }];
const day = { night: false, date: new Date(2026, 10, 24, 12) };

describe('fusion with heart rate (Phase 5)', () => {
  it('jogging: high HR + high steps = no trigger', () => {
    const r = evaluate({ physio: { hr: 165, baseline: 70, elevatedForS: 300, cadence: 160, motionEnergy: 0.8 }, context: day });
    expect(r.physio).toBe(false);
    expect(r.decision).toBe('ignore');
    expect(r.reasons.join()).toMatch(/exercise/);
  });
  it('panic attack while sitting: high HR alone = gentle check-in, never SOS', () => {
    const r = evaluate({ physio: { hr: 125, baseline: 72, elevatedForS: 45, cadence: 0, motionEnergy: 0.05 }, context: day });
    expect(r.physio).toBe(true);
    expect(r.decision).toBe('checkin');
  });
  it('scream + HR spike at night = countdown', () => {
    const r = evaluate({ frames: scream, physio: { hr: 130, baseline: 70, elevatedForS: 25, cadence: 10, motionEnergy: 0.2 }, context: { night: true } });
    expect(r.signals).toBe(3);
    expect(r.decision).toBe('countdown');
  });
  it('fall + no movement for 30 s = medical check-in', () => {
    const r = evaluate({ motion: { fall: true, stillForS: 32 }, context: day });
    expect(r.decision).toBe('checkin');
    expect(r.kind).toBe('medical');
  });
  it('fall then HR signal lost = physio + motion = countdown (medical)', () => {
    const r = evaluate({ motion: { fall: true, stillForS: 35 }, physio: { lostAfterFall: true }, context: day });
    expect(r.decision).toBe('countdown');
    expect(r.kind).toBe('medical');
  });
  it('wearable SOS button = immediate SOS', () => {
    expect(evaluate({ physio: { sosButton: true } }).decision).toBe('sos');
  });
  it('baby crying never counts as a distress sound', () => {
    const r = evaluate({ frames: scream.map((f) => ({ ...f, label: 'baby_cry' })), context: { night: true } });
    expect(r.sound).toBe(false);
    expect(r.decision).toBe('ignore');
  });
  it('argument + glass at home: check-in first (DV case)', () => {
    const r = evaluate({ frames: scream.map((f) => ({ ...f, label: 'glass' })), context: { night: true, atHome: true } });
    expect(r.decision).toBe('checkin');
  });
  it('festival crackers alone never trigger', () => {
    const r = evaluate({ frames: scream.map((f) => ({ ...f, label: 'cracker' })), context: { night: true }, festival: true });
    expect(r.decision).toBe('ignore');
  });
  it('Telugu movie fight on a phone speaker does not trigger', () => {
    const r = evaluate({ frames: scream.map((f) => ({ ...f, speaker: 0.7 })), motion: { peakG: 1.1 }, context: { night: true } });
    expect(r.decision).toBe('ignore');
  });
});

describe('voice SOS', () => {
  it('code word said calmly on a call', () => expect(detectVoiceSos('amma perugu teesukuravali')?.kind).toBe('codeword'));
  it('whispered bachao (ASR transcript)', () => expect(detectVoiceSos('bachao')?.kind).toBe('keyword'));
  it('normal sentence', () => expect(detectVoiceSos('amma I will be late today')).toBeNull());
});

describe('PIN rules', () => {
  it('rejects weak PINs', () => {
    expect(pinProblems('1234')).toContain('sequence');
    expect(pinProblems('0000')).toContain('repeat');
    expect(pinProblems('9876')).toContain('sequence');
    expect(pinProblems('2580')).toContain('common');
    expect(pinProblems('12')).toContain('length');
    expect(pinProblems('12a4')).toContain('digits');
    expect(pinProblems('1998', { birthYear: 1998 })).toContain('birthyear');
    expect(pinProblems('4826', { other: '4826' })).toContain('same');
    expect(pinProblems('4826')).toEqual([]);
    expect(isSequence('7890')).toBe(true);
  });
  it('demo PINs are allowed only when asked for', () => {
    expect(pinProblems('1234', { allowDemo: true })).toEqual([]);
    expect(pinProblems('9999', { allowDemo: true, other: '9999' })).toEqual(['same']);
  });
  it('throttles: 5 free tries, then 30 s doubling to 1 h', () => {
    let g = freshGuard();
    for (let i = 0; i < 4; i++) g = recordFailure(g, 0);
    expect(lockedFor(g, 0)).toBe(0);
    g = recordFailure(g, 0);
    expect(lockedFor(g, 0)).toBe(30_000);
    g = recordFailure(g, 0);
    expect(lockedFor(g, 0)).toBe(60_000);
    for (let i = 0; i < 10; i++) g = recordFailure(g, 0);
    expect(lockedFor(g, 0)).toBe(3600_000);
  });
  it('dual PIN: real, duress, wrong — and the SOS PIN never locks out', async () => {
    const records = { real: await makePinRecord('4826', 1000), duress: await makePinRecord('7391', 1000) };
    expect((await verifyPin('4826', records, null, 0)).result).toBe('real');
    expect((await verifyPin('7391', records, null, 0)).result).toBe('duress');
    const w = await verifyPin('1111', records, null, 0);
    expect(w.result).toBe('wrong');
    const locked = { fails: 7, until: 100_000 };
    expect((await verifyPin('4826', records, locked, 50)).result).toBe('locked');
    expect((await verifyPin('7391', records, locked, 50)).result).toBe('duress');
  });
});

describe('SMS builder', () => {
  const fix = { lat: 17.7231, lng: 83.3012, acc: 12 };
  const d = new Date(2026, 10, 24, 21, 42);
  it('first SMS is GSM-7 and fits one 160-char SMS', () => {
    const s = buildSosSms({ name: 'Sravani', fix, battery: 0.14, date: d });
    expect(s).toBe('SOS Sravani: need help. 17.72310,83.30120 acc12m 21:42 bat14% maps.google.com/?q=17.7231,83.3012');
    expect(isGsm7(s)).toBe(true);
    expect(smsSegments(s).segments).toBe(1);
  });
  it('stays one SMS with a long non-ASCII name and demo tag', () => {
    const s = buildSosSms({ name: 'శ్రావణి Venkata Lakshmi Narasimha Rao Garu', fix, battery: 0.5, date: d, demo: true, kind: 'medical' });
    expect(isGsm7(s)).toBe(true);
    expect(s.length).toBeLessThanOrEqual(160);
  });
  it('± would force UCS-2, which is why accuracy is written acc12m', () => {
    expect(smsSegments('±12m').encoding).toBe('UCS-2');
  });
  it('second message is in Telugu / Hindi with the medical line', () => {
    const te = buildLocalSms('te', { name: 'శ్రావణి', kind: 'medical', medical: medicalLine({ blood: 'B+', pregnant: true, weeks: 32 }) })!;
    expect(te).toContain('108');
    expect(te).toContain('B+');
    expect(smsSegments(te).encoding).toBe('UCS-2');
    expect(buildLocalSms('hi', { name: 'Sravani' })).toMatch(/मदद/);
    expect(buildLocalSms('en', { name: 'x' })).toBeNull();
  });
  it('asciiName strips accents', () => expect(asciiName('Srāvaṇi')).toBe('Sravani'));
});

describe('ladder + arrival timer', () => {
  it('schedule lists every contact then 112', () => {
    const s = schedule([{ name: 'A', phone: '1' }, { name: 'B', phone: '2' }], 0, 120_000);
    expect(s.map((x) => x.target.name)).toEqual(['A', 'B', '112']);
    expect(s[2].at).toBe(240_000);
  });
  it('tick does nothing before the interval', () => {
    const l = startLadder(0);
    expect(tickLadder(l, [{ name: 'A', phone: '1' }], 1000, 120_000)).toBe(l);
  });
  it('arrival timer alerts once after ETA + grace', () => {
    const t = startArrival(10, 'Home', 0, true);
    expect(tickArrival(t, 30_000, true).action).toBe('none');
    expect(tickArrival(t, 70_000, true).action).toBe('remind');
    const a = tickArrival(t, 81_000, true);
    expect(a.action).toBe('alert');
    expect(tickArrival(a.timer, 90_000, true).action).toBe('none');
    expect(tickArrival(checkInArrival(t, 10_000), 200_000, true).action).toBe('none');
  });
});
