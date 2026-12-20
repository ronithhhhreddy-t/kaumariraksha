// SOS state machine and planner (Phase 4 + Phase 7 acceptance): triggers, countdown, cancel, duress,
// ladder timing, queue / retry, re-planning, resume after restart, 10 network/battery situations, and the
// proof that the LLM can't trigger or cancel an action.
import { describe, it, expect } from 'vitest';
import { createIncident, createCheckin, dispatch, reduce, templateSummary, COUNTDOWN_MS } from '../src/agent/coordinator.ts';
import { buildPlan, routeNumber, locationInterval } from '../src/agent/planner.ts';
import type { Env, Incident } from '../src/agent/types.ts';

const T0 = new Date(2026, 10, 24, 21, 42, 0).getTime();
const contacts = [{ name: 'Amma', phone: '+919800000001', order: 1 }, { name: 'Ravi', phone: '+919800000002', order: 2 }, { name: 'Lakshmi', phone: '+919800000003', order: 3 }];
const env = (o: Partial<Env> = {}): Env => ({ platform: 'android', network: '4g', signalBars: 4, battery: 0.8, backend: false, demo: true, fastDemo: true, demoPhone: '+919999900000', canAutoSms: true, canAutoCall: true, bleRelay: false, watchReachable: false, callTarget: '112', siren: false, lang: 'te', ...o });
const make = (o: Partial<Parameters<typeof createIncident>[0]> = {}) => createIncident({ id: 'inc1', at: T0, source: 'hold', env: env(), contacts, profile: { name: 'Sravani', medical: 'Blood B+' }, fix: { lat: 17.7231, lng: 83.3012, acc: 12 }, ...o });
const tools = (inc: Incident) => inc.plan.steps.map((s) => s.tool);

describe('triggers', () => {
  it('a hold starts immediately with a plan and runs every step', () => {
    const r = make();
    expect(r.incident.phase).toBe('active');
    expect(tools(r.incident)).toEqual(expect.arrayContaining(['share_location', 'record_audio', 'send_sms', 'call']));
    expect(r.effects.filter((e) => e.kind === 'run')).toHaveLength(r.incident.plan.steps.length);
    expect(r.incident.timeline.some((e) => e.kind === 'plan')).toBe(true);
  });
  for (const source of ['sound', 'shake', 'voice', 'codeword', 'fall', 'arrival-timer'] as const) {
    it(`automatic trigger "${source}" gets the 10 s countdown first`, () => {
      const r = make({ source });
      expect(r.incident.phase).toBe('countdown');
      expect(r.effects.some((e) => e.kind === 'run')).toBe(false);
      const after = dispatch(r.incident, { type: 'TICK' }, T0 + COUNTDOWN_MS, 'system');
      expect(after.incident.phase).toBe('active');
    });
  }
  for (const source of ['tile', 'widget', 'shortcut', 'siri', 'wearable', 'watch', 'typed'] as const) {
    it(`manual trigger "${source}" starts at once`, () => expect(make({ source }).incident.phase).toBe('active'));
  }
  it('duress PIN starts a silent SOS: no call, no composer, no voice', () => {
    const r = make({ source: 'duress-pin', env: env({ platform: 'ios', canAutoSms: false, canAutoCall: false }) });
    expect(r.incident.silent).toBe(true);
    expect(tools(r.incident)).not.toContain('call');
    expect(tools(r.incident)).not.toContain('open_sms_composer');
    expect(tools(r.incident)).not.toContain('speak_prompt');
    expect(r.effects.some((e) => e.kind === 'haptic')).toBe(false);
  });
  it('a second trigger joins the same incident (no duplicate)', () => {
    const r = make();
    const r2 = dispatch(r.incident, { type: 'TRIGGER', source: 'watch' }, T0 + 1000, 'watch');
    expect(r2.incident.id).toBe('inc1');
    expect(r2.effects.some((e) => e.kind === 'run')).toBe(false);
  });
  it('a manual trigger during the countdown confirms it at once', () => {
    const r = make({ source: 'sound' });
    expect(dispatch(r.incident, { type: 'TRIGGER', source: 'hold' }, T0 + 2000).incident.phase).toBe('active');
  });
});

describe('cancel and duress', () => {
  it('normal PIN in the countdown cancels with nothing sent', () => {
    const r = make({ source: 'shake' });
    const c = dispatch(r.incident, { type: 'CANCEL', pin: 'real' }, T0 + 3000);
    expect(c.incident.phase).toBe('cancelled');
    expect(c.effects.some((e) => e.kind === 'run')).toBe(false);
  });
  it('SOS PIN in the countdown fakes a cancel and starts a silent SOS', () => {
    const r = make({ source: 'shake' });
    const c = dispatch(r.incident, { type: 'CANCEL', pin: 'duress' }, T0 + 3000);
    expect(c.incident.displayCancelled).toBe(true);
    expect(c.incident.phase).toBe('active');
    expect(c.incident.silent).toBe(true);
    expect(c.effects.some((e) => e.kind === 'run')).toBe(true);
  });
  it('SOS PIN during an active SOS keeps it running silently', () => {
    const c = dispatch(make().incident, { type: 'CANCEL', pin: 'duress' }, T0 + 5000);
    expect(c.incident.phase).toBe('active');
    expect(c.incident.displayCancelled).toBe(true);
    expect(c.effects.some((e) => e.kind === 'stop-all')).toBe(false);
  });
  it('normal PIN during an active SOS stops everything and tells contact 1', () => {
    const c = dispatch(make().incident, { type: 'CANCEL', pin: 'real' }, T0 + 5000);
    expect(c.incident.phase).toBe('cancelled');
    expect(c.effects.some((e) => e.kind === 'stop-all')).toBe(true);
    expect(c.effects.some((e) => e.kind === 'run' && e.step.id === 'safe-msg')).toBe(true);
  });
});

describe('the LLM can never start, cancel or steer an SOS', () => {
  const blocked = [{ type: 'TRIGGER', source: 'typed' }, { type: 'CANCEL', pin: 'real' }, { type: 'ACK', by: 'x' }, { type: 'RESOLVE', by: 'x' }, { type: 'ENV', env: { network: 'none' } }, { type: 'TOOL_RESULT', stepId: 'sms-0', ok: true }, { type: 'CHECKIN_REPLY', answer: 'ok' }] as const;
  for (const ev of blocked) {
    it(`rejects ${ev.type} from origin llm`, () => {
      const inc = make().incident;
      const r = reduce(inc, { ...ev, at: T0 + 1, origin: 'llm' } as never);
      expect(r.rejected).toBe('llm-not-allowed');
      expect(r.effects).toHaveLength(0);
      expect(r.incident.phase).toBe(inc.phase);
      expect(r.incident.steps).toEqual(inc.steps);
    });
  }
  it('the LLM may only reword the summary', () => {
    const r = reduce(make().incident, { type: 'LLM_TEXT', field: 'summary', text: 'సారాంశం', at: T0 + 1, origin: 'llm' });
    expect(r.incident.summary).toBe('సారాంశం');
    expect(r.effects.some((e) => e.kind === 'run')).toBe(false);
  });
});

describe('escalation ladder', () => {
  it('climbs contact 1 → 2 → 3 → 112 every 20 s in fast demo, and stops on acknowledgement', () => {
    let inc = make().incident;
    const seen: string[] = [];
    for (let s = 1; s <= 5; s++) {
      const r = dispatch(inc, { type: 'TICK' }, T0 + s * 20_000, 'system');
      inc = r.incident;
      for (const e of r.effects) if (e.kind === 'run') seen.push(String(e.step.args.name ?? e.step.args.label));
    }
    expect(seen).toEqual(['Ravi', 'Lakshmi', '112']);
    expect(inc.ladder!.index).toBe(3);
    const fresh = make().incident;
    const ack = dispatch(fresh, { type: 'ACK', by: 'Amma' }, T0 + 5000, 'contact').incident;
    const after = dispatch(ack, { type: 'TICK' }, T0 + 60_000, 'system');
    expect(after.effects.some((e) => e.kind === 'run')).toBe(false);
    expect(after.incident.ladder!.ackBy).toBe('Amma');
  });
  it('uses 2 minutes outside fast demo', () => {
    const inc = make({ env: env({ fastDemo: false }) }).incident;
    expect(dispatch(inc, { type: 'TICK' }, T0 + 60_000, 'system').effects).toHaveLength(0);
    expect(dispatch(inc, { type: 'TICK' }, T0 + 120_000, 'system').effects.some((e) => e.kind === 'run')).toBe(true);
  });
});

describe('queue, retry and re-plan', () => {
  it('a queued SMS retries every 30 s and immediately when the network returns', () => {
    let inc = make({ env: env({ network: 'none', signalBars: 0 }) }).incident;
    inc = dispatch(inc, { type: 'TOOL_RESULT', stepId: 'sms-0', ok: false, state: 'queued', note: 'no signal' }, T0 + 1000, 'system').incident;
    expect(inc.steps['sms-0'].state).toBe('queued');
    expect(dispatch(inc, { type: 'TICK' }, T0 + 20_000, 'system').effects.some((e) => e.kind === 'run' && e.step.id === 'sms-0')).toBe(false);
    expect(dispatch(inc, { type: 'TICK' }, T0 + 31_000, 'system').effects.some((e) => e.kind === 'run' && e.step.id === 'sms-0')).toBe(true);
    const back = dispatch(inc, { type: 'ENV', env: { network: '3g', signalBars: 2 } }, T0 + 5000, 'system');
    expect(back.effects.some((e) => e.kind === 'run' && e.step.id === 'sms-0')).toBe(true);
    expect(back.incident.timeline.at(-1)!.text).toMatch(/Re-planned/);
  });
  it('the Bluetooth relay stops retrying once the server has the SOS', () => {
    let inc = make({ env: env({ network: 'none', signalBars: 0, bleRelay: true, backend: true }) }).incident;
    inc = dispatch(inc, { type: 'TOOL_RESULT', stepId: 'ble', ok: true, state: 'queued', note: 'handed to relay' }, T0 + 1000, 'system').incident;
    expect(dispatch(inc, { type: 'TICK' }, T0 + 62_000, 'system').effects.some((e) => e.kind === 'run' && e.step.id === 'ble')).toBe(true);
    inc = dispatch(inc, { type: 'ENV', env: { network: 'wifi', signalBars: 4 } }, T0 + 2000, 'system').incident; // signal back: server step added
    inc = dispatch(inc, { type: 'TOOL_RESULT', stepId: 'backend', ok: true, state: 'done', note: 'Server has the SOS' }, T0 + 3000, 'system').incident;
    if (inc.steps.ble.state === 'running') inc = dispatch(inc, { type: 'TOOL_RESULT', stepId: 'ble', ok: true, state: 'queued', note: 'handed to relay' }, T0 + 3000, 'system').incident;
    const r = dispatch(inc, { type: 'TICK' }, T0 + 62_000, 'system');
    expect(r.effects.some((e) => e.kind === 'run' && e.step.id === 'ble')).toBe(false);
    expect(r.incident.steps.ble.state).toBe('skipped');
  });
  it('battery drop below 15 % slows location to every 60 s', () => {
    const inc = make().incident;
    const r = dispatch(inc, { type: 'ENV', env: { battery: 0.12 } }, T0 + 10_000, 'system');
    expect(r.effects).toContainEqual({ kind: 'location-interval', ms: 60_000 });
  });
  it('resumes after an app kill: running steps are re-run', () => {
    const inc = JSON.parse(JSON.stringify(make().incident)) as Incident;
    const r = dispatch(inc, { type: 'RESUME' }, T0 + 90_000, 'system');
    expect(r.incident.phase).toBe('active');
    expect(r.effects.filter((e) => e.kind === 'run').length).toBeGreaterThan(2);
    expect(r.incident.timeline.at(-1)!.text).toMatch(/Resumed/);
  });
  it('resume after the countdown ran out activates the SOS', () => {
    const inc = make({ source: 'sound' }).incident;
    expect(dispatch(inc, { type: 'RESUME' }, T0 + 60_000, 'system').incident.phase).toBe('active');
  });
});

describe('check-ins', () => {
  const ci = (onTimeout: 'medical-sos' | 'countdown' | 'none') => createCheckin({ id: 'c1', at: T0, source: 'fall', env: env(), contacts, profile: { name: 'Sravani' }, question: 'Are you okay?', onTimeout, reason: 'fall' });
  it('fall + no answer in 30 s → medical SOS (108)', () => {
    const r = dispatch(ci('medical-sos').incident, { type: 'TICK' }, T0 + 30_000, 'system');
    expect(r.incident.phase).toBe('active');
    expect(r.incident.kind).toBe('medical');
    const call = r.incident.plan.steps.find((s) => s.tool === 'call')!;
    expect(call.args.label).toBe('108');
  });
  it('"I\'m OK" dismisses the check-in', () => {
    expect(dispatch(ci('medical-sos').incident, { type: 'CHECKIN_REPLY', answer: 'ok' }, T0 + 5000).incident.phase).toBe('dismissed');
  });
  it('DV check-in escalates to a countdown, heart rate alone never to an SOS', () => {
    expect(dispatch(ci('countdown').incident, { type: 'TICK' }, T0 + 31_000, 'system').incident.phase).toBe('countdown');
    expect(dispatch(ci('none').incident, { type: 'TICK' }, T0 + 31_000, 'system').incident.phase).toBe('dismissed');
  });
});

describe('planner: 10 network / battery situations', () => {
  const base = { kind: 'safety' as const, silent: false, contacts, ladder: null };
  const cases: [string, Partial<Env>, (p: ReturnType<typeof buildPlan>) => void][] = [
    ['good 4G Android', {}, (p) => { expect(p.locationIntervalMs).toBe(5000); expect(p.steps.map((s) => s.tool)).toContain('send_sms'); }],
    ['no data, weak signal (ghat road)', { network: 'none', signalBars: 1 }, (p) => { expect(p.locationIntervalMs).toBe(30_000); expect(p.steps.find((s) => s.id === 'call')!.reason).toMatch(/2 bars/); expect(p.steps.map((s) => s.tool)).toContain('show_compass_to_help_point'); }],
    ['no signal at all, BLE relay', { network: 'none', signalBars: 0, bleRelay: true }, (p) => { expect(p.steps.map((s) => s.tool)).toContain('relay_ble'); expect(p.steps.find((s) => s.id === 'sms-0')!.reason).toMatch(/queued/); }],
    ['2G with backend', { network: '2g', signalBars: 2, backend: true }, (p) => { const b = p.steps.find((s) => s.tool === 'notify_backend')!; expect(b.args).toMatchObject({ lite: true, timeoutMs: 9000 }); expect(p.locationIntervalMs).toBe(30_000); }],
    ['battery 12 %', { battery: 0.12 }, (p) => expect(p.locationIntervalMs).toBe(60_000)],
    ['battery 4 %', { battery: 0.04 }, (p) => { expect(p.steps.map((s) => s.tool)).not.toContain('record_audio'); expect(p.notes.join(' ')).toMatch(/5%/); }],
    ['iOS on Wi-Fi', { platform: 'ios', network: 'wifi', canAutoSms: false, canAutoCall: false }, (p) => { expect(p.steps.find((s) => s.id === 'sms-0')!.tool).toBe('open_sms_composer'); expect(p.steps.map((s) => s.tool)).toContain('open_whatsapp'); }],
    ['iOS + backend + watch', { platform: 'ios', network: '4g', backend: true, canAutoSms: false, watchReachable: true }, (p) => { expect(p.steps.map((s) => s.tool)).toEqual(expect.arrayContaining(['notify_backend', 'notify_watch'])); }],
    ['SMS failed before → data first', { backend: true, channelHistory: { sms: 'fail' } }, (p) => expect(p.steps[0].tool).toBe('notify_backend')],
    ['siren on, no signal', { network: 'none', signalBars: 0, siren: true }, (p) => expect(p.steps.map((s) => s.tool)).toContain('siren')],
  ];
  for (const [name, e, check] of cases) it(name, () => check(buildPlan(base, env(e))));
  it('medical SOS for a pregnant user calls 102', () => {
    expect(buildPlan({ ...base, kind: 'medical' }, env({ pregnantOrInfant: true })).steps.find((s) => s.tool === 'call')!.args.label).toBe('102');
  });
});

describe('demo mode never dials real numbers', () => {
  it('routes 112 to the test number or simulates it', () => {
    expect(routeNumber('112', { demo: true, demoPhone: '+919999900000' }).number).toBe('+919999900000');
    expect(routeNumber('112', { demo: true, demoPhone: '' })).toMatchObject({ number: null, simulated: true });
    expect(routeNumber('112', { demo: false, demoPhone: '' }).number).toBe('112');
  });
  it('no step in a demo plan targets an emergency number', () => {
    const p = buildPlan({ kind: 'medical', silent: false, contacts, ladder: null }, env());
    for (const s of p.steps) expect(['112', '108', '102', '181', '1098']).not.toContain(s.args.to);
  });
  it('location interval rules', () => {
    expect(locationInterval(env({ battery: 0.1, charging: true }))).toBe(5000);
  });
});

describe('incident summary', () => {
  it('has the seven responder fields', () => {
    const s = templateSummary(make().incident);
    for (const f of ['Who:', 'Where:', 'When:', 'What was detected:', 'Route:', 'Last check-in:', 'Shared with:']) expect(s).toContain(f);
  });
});

describe('user-facing timeline wording (redesign, 27 Nov 2026)', () => {
  it('step results read in plain language: no tool names, "opened" is not "sent", demo says nothing was sent', () => {
    let inc = make({ env: env({ canAutoSms: false }) }).incident;
    const ids = inc.plan.steps.map((s) => s.id);
    inc = dispatch(inc, { type: 'TOOL_RESULT', stepId: 'sms-0', ok: true }, T0 + 500, 'system').incident;
    for (const id of ids.filter((x) => x !== 'sms-0')) inc = dispatch(inc, { type: 'TOOL_RESULT', stepId: id, ok: true, state: 'simulated' }, T0 + 800, 'system').incident;
    const lines = inc.timeline.filter((e) => e.kind !== 'plan').map((e) => e.text);
    for (const l of lines) expect(l, l).not.toMatch(/open sms composer|open whatsapp|share location|record audio|notify backend|speak prompt|notify watch|_/);
    expect(lines.some((l) => /Message to Amma — opened, tap Send/.test(l))).toBe(true);
    expect(lines.some((l) => /simulated \(demo, nothing sent\)/.test(l))).toBe(true);
  });
});
