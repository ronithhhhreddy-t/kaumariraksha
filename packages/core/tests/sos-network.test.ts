// Phase 2: SOS with no mobile network. Texts are queued (never "sent"), the emergency dialler stays one tap away,
// and nothing is ever dialled without her tap.
import { describe, it, expect } from 'vitest';
import { buildPlan } from '../src/agent/planner.ts';
import { understandTeluguPair } from '../src/listen-words.ts';
import type { Env } from '../src/agent/types.ts';

const contacts = [{ name: 'Amma', phone: '+919800000001', order: 1 }];
const env = (o: Partial<Env> = {}): Env => ({ platform: 'android', network: '4g', signalBars: 4, battery: 0.8, backend: false, demo: false, fastDemo: false, demoPhone: '', canAutoSms: true, canAutoCall: false, bleRelay: false, watchReachable: false, callTarget: 'contact1', siren: false, lang: 'te', ...o });
const inc = { kind: 'safety' as const, silent: false, contacts, ladder: [] as never[] };

describe('SOS plan without a mobile network', () => {
  it('airplane mode: says texts are queued and adds a tap-to-call emergency dialler step', () => {
    const p = buildPlan(inc as never, env({ airplane: true, cellular: 'off', network: 'none', signalBars: 0 }));
    expect(p.notes.join(' ')).toMatch(/Airplane mode: SMS are queued \(not sent\)/);
    const call = p.steps.find((s) => s.id === 'call-emergency');
    expect(call?.needsTap).toBe(true);
    expect((call?.args as { emergencyDialler?: boolean }).emergencyDialler).toBe(true);
  });
  it('Wi-Fi with internet: the note says the server alert goes over Wi-Fi', () => {
    const p = buildPlan(inc as never, env({ airplane: true, cellular: 'off', wifiInternet: true }));
    expect(p.notes.join(' ')).toMatch(/over Wi-Fi/);
  });
  it('normal network: no emergency-dialler step and no queued note', () => {
    const p = buildPlan(inc as never, env({ cellular: 'in_service' }));
    expect(p.steps.some((s) => s.id === 'call-emergency')).toBe(false);
    expect(p.notes.join(' ')).not.toMatch(/queued/);
  });
  it('no step ever places a call without a tap', () => {
    for (const e of [env({ airplane: true }), env({ cellular: 'no_service' }), env()]) {
      for (const s of buildPlan(inc as never, e).steps.filter((x) => x.tool === 'call')) expect(s.needsTap).toBe(true);
    }
  });
});

describe('understandTeluguPair (grammar proposes, free-form vetoes)', () => {
  it('accepts a help phrase both recognisers agree on', () => {
    expect(understandTeluguPair('నాకు సహాయం కావాలి', 'నాకు సహాయం కావాలి').kind).toBe('emergency');
  });
  it('rejects a grammar hit when the free-form text is about homework', () => {
    expect(understandTeluguPair('సహాయం చేయండి', 'హోంవర్క్ లో సహాయం చేయి').kind).not.toBe('emergency');
  });
  it('rejects a grammar hit on a question', () => {
    expect(understandTeluguPair('కాపాడండి', 'నన్ను కాపాడతావా').kind).not.toBe('emergency');
  });
});

describe('airplane mode: 112 call step goes through the emergency dialler', () => {
  it('when the planned call is already 112, that step is marked for the dialler and runs now', () => {
    const p = buildPlan(inc as never, env({ airplane: true, cellular: 'off', network: 'none', signalBars: 0, callTarget: '112' }));
    const call = p.steps.find((s) => s.id === 'call');
    expect((call?.args as { emergencyDialler?: boolean }).emergencyDialler).toBe(true);
    expect(call?.when).toBe('now');
    expect(call?.needsTap).toBe(true);
    expect(p.steps.some((s) => s.id === 'call-emergency')).toBe(false);
  });
  it('with a normal network the 112 call is not sent to the dialler', () => {
    const p = buildPlan(inc as never, env({ cellular: 'in_service', callTarget: '112' }));
    expect((p.steps.find((s) => s.id === 'call')?.args as { emergencyDialler?: boolean }).emergencyDialler).toBeUndefined();
  });
});

describe('Sakhi hands-free ignores one-word room noise', () => {
  it('keeps real answers and help words, drops stray single words', async () => {
    const { handsFreeWorthy } = await import('../src/listen-words.ts');
    for (const t of ['yes', 'No', 'haan', 'అవును', 'नहीं', 'help', 'how do I file an FIR']) expect(handsFreeWorthy(t)).toBe(true);
    for (const t of ['bhai', 'Ek', '', 'the']) expect(handsFreeWorthy(t)).toBe(false);
  });
});
