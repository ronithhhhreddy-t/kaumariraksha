// Protected journey monitor: quiet on GPS noise and short excursions, asks once on a real deviation / stall /
// overdue trip, respects a confirmed detour, and only ever escalates to the check-in flow (never SOS directly).
import { describe, it, expect } from 'vitest';
import { startJourney, tickJourney, answerJourney, type JourneyPlan, type JourneyState, type JourneyAction } from '../src/journey.ts';

const T0 = 1_800_000_000_000;
// a straight route ~1.3 km north along a street in Visakhapatnam
const A = { lat: 17.7200, lng: 83.3000 }, B = { lat: 17.7320, lng: 83.3000 };
const plan = (mode: JourneyPlan['mode'] = 'walk'): JourneyPlan => ({ mode, route: [A, B], dest: B, startedAt: T0, etaMs: 20 * 60_000 });
const along = (f: number, east = 0) => ({ lat: A.lat + (B.lat - A.lat) * f, lng: A.lng + east }); // east in degrees (0.001 ≈ 106 m)

function run(p: JourneyPlan, fixes: { at: number; f: number; east?: number; acc?: number }[]): { s: JourneyState; actions: JourneyAction[] } {
  let s = startJourney(p, A); const actions: JourneyAction[] = [];
  for (const x of fixes) { const r = tickJourney(s, p, { ...along(x.f, x.east ?? 0), acc: x.acc ?? 10, t: T0 + x.at }, T0 + x.at); s = r.state; actions.push(r.action); }
  return { s, actions };
}
const kinds = (a: JourneyAction[]) => a.filter((x) => x.kind !== 'none').map((x) => x.kind);

describe('protected journey', () => {
  it('walking along the route raises nothing, then arrives', () => {
    const fixes = Array.from({ length: 20 }, (_, i) => ({ at: i * 60_000, f: i / 19 }));
    expect(kinds(run(plan(), fixes).actions)).toEqual(['arrived']);
  });
  it('GPS noise: inaccurate fixes far off the route are ignored', () => {
    const fixes = Array.from({ length: 10 }, (_, i) => ({ at: i * 20_000, f: 0.1 + i * 0.02, east: 0.004, acc: 400 }));
    expect(kinds(run(plan(), fixes).actions)).toEqual([]);
  });
  it('a single outlier or a short excursion does not ask', () => {
    expect(kinds(run(plan(), [{ at: 0, f: 0.1 }, { at: 20_000, f: 0.12, east: 0.003 }, { at: 40_000, f: 0.14 }]).actions)).toEqual([]);
    expect(kinds(run(plan(), [{ at: 0, f: 0.1, east: 0.002 }, { at: 20_000, f: 0.11, east: 0.002 }, { at: 40_000, f: 0.12, east: 0.002 }, { at: 60_000, f: 0.13 }]).actions)).toEqual([]);
  });
  it('a sustained deviation asks exactly once, with a reason', () => {
    const fixes = Array.from({ length: 8 }, (_, i) => ({ at: i * 20_000, f: 0.2, east: 0.003 + i * 0.0003 }));
    const { actions, s } = run(plan(), fixes);
    expect(kinds(actions)).toEqual(['ask']);
    expect(s.status).toBe('asking');
    expect((actions.find((a) => a.kind === 'ask') as { reason: string }).reason).toMatch(/Off the planned route/);
  });
  it('a vehicle on a parallel road (within its wider corridor) is not a deviation', () => {
    const fixes = Array.from({ length: 10 }, (_, i) => ({ at: i * 30_000, f: i / 12, east: 0.0011 })); // ~117 m east
    expect(kinds(run(plan('cab'), fixes).actions)).toEqual([]);
    expect(kinds(run(plan('walk'), fixes).actions)[0]).toBe('ask'); // (then escalates: nobody answered in this test)
  });
  it('no answer within 2 minutes escalates to the check-in flow (never SOS)', () => {
    let { s } = run(plan(), Array.from({ length: 8 }, (_, i) => ({ at: i * 20_000, f: 0.2, east: 0.004 })));
    const r = tickJourney(s, plan(), null, T0 + 160_000 + 121_000);
    expect(r.action.kind).toBe('escalate');
    s = r.state;
    expect(tickJourney(s, plan(), null, T0 + 600_000).action.kind).toBe('none'); // only once
  });
  it('"I am safe, taking a detour" stays quiet, then on-route resumes normal watching', () => {
    let { s } = run(plan(), Array.from({ length: 8 }, (_, i) => ({ at: i * 20_000, f: 0.2, east: 0.004 })));
    s = answerJourney(s, 'safe', T0 + 170_000).state;
    for (let i = 0; i < 10; i++) { const r = tickJourney(s, plan(), { ...along(0.25, 0.004), acc: 10, t: 0 }, T0 + 180_000 + i * 30_000); expect(r.action.kind).toBe('none'); s = r.state; }
    expect(s.status).toBe('detour');
    s = tickJourney(s, plan(), { ...along(0.3), acc: 10, t: 0 }, T0 + 500_000).state;
    expect(s.status).toBe('on_route');
  });
  it('"I need help" escalates immediately', () => {
    const s = startJourney(plan(), A);
    expect(answerJourney(s, 'help', T0).action.kind).toBe('escalate');
  });
  it('a cab that stops making progress for 8 minutes asks', () => {
    const fixes = Array.from({ length: 11 }, (_, i) => ({ at: i * 60_000, f: 0.3 }));
    expect(kinds(run(plan('cab'), fixes).actions)).toEqual(['ask']);
  });
  it('a trip far longer than planned asks once', () => {
    let s = startJourney(plan(), A); const p = plan(); const out: string[] = [];
    for (let i = 0; i < 50; i++) { const r = tickJourney(s, p, { ...along(Math.min(0.9, i * 0.02)), acc: 10, t: 0 }, T0 + i * 60_000); s = r.state; if (r.action.kind === 'ask') { out.push(r.action.reason); s = answerJourney(s, 'safe', T0 + i * 60_000).state; } }
    expect(out.filter((x) => /longer than planned/.test(x))).toHaveLength(1);
  });
});
