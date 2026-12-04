// v4: contact responses in the coordinator, honest delivery states, the sync payload and the outbox.
import { describe, it, expect } from 'vitest';
import { createIncident, dispatch } from '../src/agent/coordinator.ts';
import type { Env } from '../src/agent/types.ts';
import { sosPayload, deliveryOf, enqueue, due, settle, backoffMs, responsesToEvents, stableId, syncStatus, OUTBOX_MAX_OTHER } from '../src/sync.ts';

const T0 = new Date(2026, 10, 25, 21, 0, 0).getTime();
const contacts = [{ name: 'Amma', phone: '+915555500001', order: 1 }, { name: 'Ravi', phone: '+915555500002', order: 2 }];
const env = (o: Partial<Env> = {}): Env => ({ platform: 'ios', network: '4g', signalBars: 4, battery: 0.8, backend: true, demo: true, fastDemo: true, demoPhone: '', canAutoSms: false, canAutoCall: false, bleRelay: false, watchReachable: false, callTarget: '112', siren: false, lang: 'te', ...o });
const make = (o: Partial<Parameters<typeof createIncident>[0]> = {}) => createIncident({ id: 'inc_sync_1', at: T0, source: 'hold', env: env(), contacts, profile: { name: 'Sravani' }, fix: { lat: 17.72, lng: 83.30, acc: 10, t: T0 }, ...o }).incident;
const DEV = '11111111-1111-4111-8111-111111111111.' + 'a'.repeat(40);

describe('contact responses', () => {
  it('"on my way" and "contacting services" stop the ladder', () => {
    for (const response of ['on_my_way', 'contacting_services'] as const) {
      const inc = dispatch(make(), { type: 'ACK', by: 'Amma', response }, T0 + 5000, 'contact').incident;
      expect(inc.ladder!.ackBy).toBe('Amma');
      expect(dispatch(inc, { type: 'TICK' }, T0 + 60_000, 'system').effects.some((e) => e.kind === 'run')).toBe(false);
    }
  });
  it('"I cannot help" alerts the next person at the next tick instead of after 2 minutes', () => {
    const base = make({ env: env({ fastDemo: false }) });
    const inc = dispatch(base, { type: 'ACK', by: 'Amma', response: 'cannot_help' }, T0 + 5000, 'contact').incident;
    expect(inc.ladder!.ackBy).toBeNull();
    const r = dispatch(inc, { type: 'TICK' }, T0 + 6000, 'system');
    expect(r.effects.some((e) => e.kind === 'run' && e.step.args.name === 'Ravi')).toBe(true);
  });
  it('"I need more information" is logged and escalation continues', () => {
    const inc = dispatch(make(), { type: 'ACK', by: 'Amma', response: 'need_info' }, T0 + 5000, 'contact').incident;
    expect(inc.ladder!.ackBy).toBeNull();
    expect(inc.timeline.at(-1)!.text).toMatch(/more information” — escalation continues/);
  });
  it('a v3 ACK without a response still means "I\'m on it"', () => {
    expect(dispatch(make(), { type: 'ACK', by: 'Amma' }, T0 + 1, 'contact').incident.ladder!.ackBy).toBe('Amma');
  });
  it('the assistant cannot send an ACK', () => {
    const r = dispatch(make(), { type: 'ACK', by: 'Amma', response: 'on_my_way' }, T0 + 1, 'llm');
    expect(r.rejected).toBe('llm-not-allowed');
  });
});

describe('honest delivery states', () => {
  it('an opened composer is never reported as sent or delivered', () => {
    expect(deliveryOf({ tool: 'open_sms_composer', state: 'manual' })).toEqual({ channel: 'sms_composer', status: 'composer_opened' });
    expect(deliveryOf({ tool: 'call', state: 'done' })!.status).toBe('composer_opened');
    expect(deliveryOf({ tool: 'open_sms_composer', state: 'simulated' })!.status).toBe('simulated');
    expect(deliveryOf({ tool: 'send_sms', state: 'queued' })!.status).toBe('queued');
    expect(['delivered']).not.toContain(deliveryOf({ tool: 'send_sms', state: 'done' })!.status);
    expect(deliveryOf({ tool: 'share_location', state: 'done' })).toBeNull();
  });
});

describe('sync payload', () => {
  it('carries trail, stable event ids and step states, and no phone numbers', () => {
    const p = sosPayload(make(), { deviceToken: DEV, platform: 'ios' });
    expect(p.incidentId).toBe('inc_sync_1');
    expect(p.location!.lat).toBeCloseTo(17.72);
    expect(p.events.length).toBeGreaterThan(0);
    expect(new Set(p.events.map((e) => e.id)).size).toBe(p.events.length);
    expect(JSON.stringify(p)).not.toContain('+9155555');
    expect(p.escalations.find((e) => e.id === 'sms-0')!.status).toBe('prepared');
  });
  it('event ids survive re-sends', () => {
    expect(stableId(T0, 'SOS triggered')).toBe(stableId(T0, 'SOS triggered'));
    expect(stableId(T0, 'a')).not.toBe(stableId(T0, 'b'));
  });
  it('a duress "cancel" is still reported to the server as active', () => {
    const inc = dispatch(make(), { type: 'CANCEL', pin: 'duress' }, T0 + 3000, 'user').incident;
    expect(inc.displayCancelled).toBe(true);
    const p = sosPayload(inc, { deviceToken: DEV, platform: 'ios' });
    expect(p.phase).toBe('active');
    expect(p.duress).toBe(true);
  });
  it('after a duress "cancel", her real-PIN stop reaches the server as cancelled (regression)', () => {
    const duressed = dispatch(make(), { type: 'CANCEL', pin: 'duress' }, T0 + 3000, 'user').incident;
    const stopped = dispatch(duressed, { type: 'CANCEL', pin: 'real' }, T0 + 60_000, 'user').incident;
    expect(stopped.phase).toBe('cancelled');
    const p = sosPayload(stopped, { deviceToken: DEV, platform: 'ios' });
    expect(p.phase).toBe('cancelled');
    expect(p.duress).toBe(true); // the record still says it was a duress SOS
  });
});

describe('outbox', () => {
  it('coalesces by key, retries with backoff and keeps a newer state queued during a send', () => {
    let box = enqueue([], { key: 'inc:1', kind: 'incident', payload: { v: 1 } }, T0);
    box = enqueue(box, { key: 'inc:1', kind: 'incident', payload: { v: 2 } }, T0 + 10);
    expect(box).toHaveLength(1);
    const sent = due(box, T0 + 10)[0];
    box = settle(box, 'inc:1', sent, false, T0 + 20, 'offline');
    expect(box[0].attempts).toBe(1);
    expect(due(box, T0 + 21)).toHaveLength(0);
    expect(due(box, T0 + 20 + backoffMs(1))).toHaveLength(1);
    const inflight = due(box, T0 + 10_000)[0];
    box = enqueue(box, { key: 'inc:1', kind: 'incident', payload: { v: 3 } }, T0 + 10_001);
    box = settle(box, 'inc:1', inflight, true, T0 + 10_002);
    expect(box).toHaveLength(1);
    expect((box[0].payload as { v: number }).v).toBe(3);
  });
  it('never drops an unsynced incident, caps other items', () => {
    let box = enqueue([], { key: 'inc:keep', kind: 'incident', payload: {} }, T0);
    for (let i = 0; i < OUTBOX_MAX_OTHER + 20; i++) box = enqueue(box, { key: `r:${i}`, kind: 'report', payload: {} }, T0 + i);
    expect(box.some((x) => x.key === 'inc:keep')).toBe(true);
    expect(box.filter((x) => x.kind !== 'incident')).toHaveLength(OUTBOX_MAX_OTHER);
    expect(due(box, T0 + 1e6)[0].key).toBe('inc:keep');
  });
  it('backoff grows to at most 5 minutes', () => {
    expect(backoffMs(1)).toBe(5000);
    expect(backoffMs(4)).toBe(40_000);
    expect(backoffMs(20)).toBe(300_000);
  });
  it('sync status is never green while something waits', () => {
    expect(syncStatus([], false, true, T0).level).toBe('off');
    expect(syncStatus([], true, true, T0).level).toBe('ok');
    const box = enqueue([], { key: 'inc:1', kind: 'incident', payload: {} }, T0);
    expect(syncStatus(box, true, false, T0).level).toBe('offline');
    expect(syncStatus(box, true, true, T0).level).toBe('pending');
  });
});

describe('server answers → ACK events', () => {
  it('turns new responses into ACK events once', () => {
    const r1 = responsesToEvents([{ by: 'Amma', response: 'on_my_way', at: '2026-11-25T15:30:00Z' }], new Set());
    expect(r1.events).toEqual([{ type: 'ACK', by: 'Amma', response: 'on_my_way' }]);
    const r2 = responsesToEvents([{ by: 'Amma', response: 'on_my_way', at: '2026-11-25T15:30:00Z' }], r1.seen);
    expect(r2.events).toHaveLength(0);
  });
});
