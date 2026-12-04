// The web SOS runs on the shared coordinator: alerts.js keeps no state machine, every change goes through
// agent.reduce, demo mode never produces a 112 / real-contact link, and a contact's answer stops the ladder.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';

vi.stubGlobal('navigator', { onLine: true, vibrate: () => true });
vi.stubGlobal('window', { addEventListener: () => {} });
vi.mock('../src/core/ui.js', () => ({ haptic: () => {} }));
vi.mock('../src/core/voice.js', () => ({ speak: () => {} }));
vi.mock('../src/core/i18n.js', () => ({ t: (k) => k, speechLang: () => 'en-IN' }));

const store = await import('../src/core/store.js');
const { setSetting } = await import('../src/core/settings.js');
const engine = await import('../src/core/sos-engine.js');
const alerts = await import('../src/core/alerts.js');
const { deviceToken } = await import('../src/core/sos-sync.js');

const CONTACTS = [
  { id: 'c1', name: 'Lakshmi', phone: '+91 98480 00001', order: 1 },
  { id: 'c2', name: 'Ravi', phone: '+91 98480 00002', order: 2 },
];

beforeEach(async () => {
  await store.wipeAll();
  store.set('contacts', CONTACTS);
  setSetting('demo', true);
  setSetting('demoPhone', '');
  setSetting('fastDemo', true);
  setSetting('useDemoLocation', true);
});

describe('web SOS on the coordinator', () => {
  it('alerts.js has no state machine of its own', () => {
    const src = readFileSync(new URL('../src/core/alerts.js', import.meta.url), 'utf8');
    expect(src).not.toMatch(/setTimeout|setInterval|ladderTimer|status: 'active'|finish\(/);
    expect(src).toMatch(/sos-engine\.js/);
  });

  it('hold → active incident with the planner steps; demo without a test number simulates every call and SMS', async () => {
    const inc = await alerts.trigger({ source: 'hold' });
    expect(inc.phase).toBe('active');
    expect(inc.plan.steps.map((s) => s.tool)).toEqual(expect.arrayContaining(['share_location', 'record_audio', 'open_sms_composer', 'call']));
    for (const s of inc.plan.steps.filter((x) => ['call', 'open_sms_composer', 'open_whatsapp'].includes(x.tool))) {
      expect(s.args.simulated).toBe(true);
      expect(engine.hrefFor(s, inc)).toBeNull();
    }
    await vi.waitFor(() => expect(engine.getLive().steps.call.state).toBe('simulated'));
    alerts.cancel('');
  });

  it('demo with a test number: every link goes to the test number, never 112 or a real contact', async () => {
    setSetting('demoPhone', '+91 55555 01234');
    const inc = await alerts.trigger({ source: 'hold' });
    const links = inc.plan.steps.map((s) => engine.hrefFor(s, inc)).filter(Boolean);
    expect(links.length).toBeGreaterThan(0);
    for (const l of links) {
      expect(l).toMatch(/915555501234/);
      expect(l).not.toMatch(/tel:112|98480/);
    }
    await vi.waitFor(() => expect(engine.getLive().steps['sms-0'].state).toBe('pending'));
    engine.tapStep('sms-0');
    expect(engine.getLive().steps['sms-0'].state).toBe('manual'); // composer opened, never "sent"
    alerts.cancel('');
  });

  it('"I am on my way" from a contact stops the ladder', async () => {
    await alerts.trigger({ source: 'hold' });
    alerts.acknowledge('Lakshmi', 'on_my_way');
    expect(engine.getLive().ladder.ackBy).toBe('Lakshmi');
    expect(engine.ladderEta(engine.getLive())).toBeNull();
    alerts.cancel('');
    expect(engine.getLive()).toBeNull();
    expect(store.list('incidents')[0].status).toBe('cancelled');
  });

  it('automatic triggers get the coordinator countdown; old source names are mapped', async () => {
    expect(engine.normaliseSource('safe-mode')).toBe('sound');
    expect(engine.normaliseSource('walk-with-me')).toBe('button');
    const inc = await alerts.trigger({ source: 'shake' });
    expect(inc.phase).toBe('countdown');
    alerts.cancel('');
    expect(store.list('incidents')[0].phase).toBe('cancelled');
  });

  it('silent SOS: no composer, no call', async () => {
    const inc = await alerts.trigger({ source: 'silent-button', silent: true });
    expect(inc.silent).toBe(true);
    expect(inc.plan.steps.some((s) => s.tool === 'call' || s.tool === 'open_sms_composer')).toBe(false);
    expect(engine.isVisible(inc)).toBe(false);
    alerts.cancel('');
  });

  it('device credential is "<uuid>.<32+ char secret>" and stable', async () => {
    const t1 = await deviceToken();
    expect(t1).toMatch(/^[0-9a-f-]{36}\.[A-Za-z0-9_-]{32,}$/);
    expect(await deviceToken()).toBe(t1);
  });
});
