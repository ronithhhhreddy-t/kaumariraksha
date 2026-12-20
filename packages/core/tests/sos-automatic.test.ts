// The automatic SOS: 5 s after a spoken trigger, everyone texted at once, new positions sent by themselves.
import { describe, it, expect } from 'vitest';
import { agent, buildPhase2SosSms, isPublicUrl, type Fix } from '../src/index.ts';

const { createIncident } = agent;
const reduce = (i: agent.Incident, e: object, at: number) => agent.reduce(i, { origin: 'system', ...e, at } as agent.Event);
const T0 = new Date(2026, 11, 19, 21, 0, 0).getTime();
const contacts = [1, 2, 3].map((i) => ({ name: `C${i}`, phone: `+91980000000${i}`, order: i }));
const env = { platform: 'android', network: '4g', signalBars: 4, battery: 0.8, backend: false, demo: false, fastDemo: false, demoPhone: '', canAutoSms: true, canAutoCall: false, bleRelay: false, watchReachable: false, callTarget: '112', siren: false, lang: 'en' } as agent.Env;
const fix = (o: object = {}) => ({ lat: 16.3067, lng: 80.4365, acc: 12, t: T0, src: 'gps', ...o }) as Fix;
const make = (o: object = {}) => createIncident({ id: 'i1', at: T0, source: 'hold', env, contacts, profile: { name: 'Sravani' }, fix: fix(), ...o } as never);
const sent = (inc: agent.Incident, at: number, f: Fix | null) => reduce(inc, { type: 'TOOL_RESULT', stepId: 'sms-0', ok: true, note: '', smsFix: f }, at).incident;
const smsRuns = (effects: agent.Effect[]) => effects.filter((e) => e.kind === 'run' && e.step.tool === 'send_sms');

describe('countdown', () => {
  it('is 5 seconds for a spoken trigger and 10 for shake', () => {
    for (const s of ['voice', 'sound']) expect(make({ source: s }).incident.countdownEndsAt, s).toBe(T0 + 5_000);
    expect(make({ source: 'shake' }).incident.countdownEndsAt).toBe(T0 + 10_000);
  });
  it('turns into an active SOS by itself when no PIN is entered', () => {
    const c = make({ source: 'voice' }).incident;
    expect(reduce(c, { type: 'TICK' }, T0 + 4_900).incident.phase).toBe('countdown');
    const a = reduce(c, { type: 'TICK' }, T0 + 5_000);
    expect(a.incident.phase).toBe('active'); expect(smsRuns(a.effects)).toHaveLength(1);
  });
});
describe('texts', () => {
  it('the first text goes to every contact at once, without a tap', () => {
    const r = make(); const s = smsRuns(r.effects);
    expect(s).toHaveLength(1); expect((s[0] as { step: { args: { all?: boolean } } }).step.args.all).toBe(true);
    expect(r.incident.plan.steps.some((x) => x.tool === 'open_sms_composer')).toBe(false);
  });
  it('sends a new text once a position is found after the first went without one', () => {
    let i = sent(make({ fix: null }).incident, T0 + 500, null);
    i = reduce(i, { type: 'LOCATION', fix: fix({ t: T0 + 6_000 }) }, T0 + 6_000).incident;
    const r = reduce(i, { type: 'TICK' }, T0 + 6_500);
    expect(smsRuns(r.effects)).toHaveLength(1);
    expect(r.incident.smsLoc?.updates).toBe(1);
    expect(smsRuns(reduce(r.incident, { type: 'TICK' }, T0 + 7_500).effects)).toHaveLength(0); // not again straight away
  });
  it('never sends an old or rough position as a new one, and never exceeds its budget', () => {
    let i = sent(make({ fix: null }).incident, T0 + 500, null);
    for (const bad of [fix({ src: 'last', t: T0 + 6_000 }), fix({ acc: 900, t: T0 + 6_000 })]) { const j = reduce(i, { type: 'LOCATION', fix: bad }, T0 + 6_000).incident; expect(smsRuns(reduce(j, { type: 'TICK' }, T0 + 7_000).effects)).toHaveLength(0); }
    let n = 0;
    for (let k = 1; k <= 60; k++) { const at = T0 + k * 120_000; i = reduce(i, { type: 'LOCATION', fix: fix({ lat: 16.3067 + k * 0.02, t: at }) }, at).incident; const r = reduce(i, { type: 'TICK' }, at + 100); const runs = smsRuns(r.effects).filter((e) => (e as { step: { id: string } }).step.id.startsWith('loc-update')); n += runs.length; i = r.incident; if (runs.length) i = reduce(i, { type: 'TOOL_RESULT', stepId: (runs[0] as { step: { id: string } }).step.id, ok: true, note: '', smsFix: fix({ lat: 16.3067 + k * 0.02, t: at }) }, at + 200).incident; }
    expect(n).toBeGreaterThan(0); expect(n).toBeLessThanOrEqual(8);
  });
  it('demo mode never plans automatic position texts', () => { const i = sent(make({ env: { ...env, demo: true }, fix: null }).incident, T0, null); const j = reduce(i, { type: 'LOCATION', fix: fix({ t: T0 + 6_000 }) }, T0 + 6_000).incident; expect(smsRuns(reduce(j, { type: 'TICK' }, T0 + 7_000).effects)).toHaveLength(0); });
});
describe('what the text says', () => {
  const g = { lat: 16.3067, lng: 80.4365, accuracyM: 12 } as never;
  it('name, position and what to do; no invented position', () => {
    const t = buildPhase2SosSms(g, { name: 'Sravani' }); expect(t).toMatch(/Sravani needs help/); expect(t).toContain('https://maps.google.com/?q=16.306700,80.436500');
    const u = buildPhase2SosSms(null, { name: 'Sravani' }); expect(u).toMatch(/Location unavailable/); expect(u).not.toMatch(/maps\.google/);
  });
  it('a link that only opens on this computer is left out', () => {
    for (const u of ['http://localhost:5175/t/x', 'http://192.168.1.4/t', 'http://10.0.2.2/t', 'https://app.example/t']) { expect(isPublicUrl(u), u).toBe(false); expect(buildPhase2SosSms(g, { name: 'S', trackUrl: u })).not.toContain(u); }
    expect(buildPhase2SosSms(g, { name: 'S', trackUrl: 'https://kaumari.org/t/abc' })).toContain('Live: https://kaumari.org/t/abc');
  });
  it('update and reminder are different messages, plain ASCII', () => {
    const a = ['first', 'update', 'reminder'].map((kind) => buildPhase2SosSms(g, { name: 'శ్రావణి', kind } as never));
    expect(new Set(a).size).toBe(3); for (const t of a) expect(/^[\x20-\x7e]*$/.test(t), t).toBe(true);
  });
});
describe('cancel', () => {
  it('the AI and the duress PIN never end it; the real PIN tells everyone who was alerted', () => {
    const i = sent(make().incident, T0 + 500, fix());
    const llm = reduce(i, { type: 'CANCEL', pin: 'real', origin: 'llm' }, T0 + 2_000); expect(llm.incident.phase).toBe('active'); // the AI can never end it
    const duress = reduce(i, { type: 'CANCEL', pin: 'duress', origin: 'user' }, T0 + 2_000); expect(duress.incident.phase).toBe('active'); // looks cancelled, still running
    const ok = reduce(i, { type: 'CANCEL', pin: 'real', origin: 'user' }, T0 + 2_000); expect(['cancelled', 'ended', 'resolved', 'safe']).toContain(ok.incident.phase);
    const s = smsRuns(ok.effects); expect(s).toHaveLength(1); expect((s[0] as { step: { args: { all?: boolean; text?: string } } }).step.args).toMatchObject({ all: true }); expect(JSON.stringify(s[0])).toMatch(/I am safe now/);
  });
});
