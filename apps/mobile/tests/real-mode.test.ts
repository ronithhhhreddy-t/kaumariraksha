// Regressions found while testing on a real Android phone: the disguise that locked itself again and again, invented
// help points, demo mode left on from an older version, and SOS audio that must never be called "sent" too early.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { crypto as C, decryptEvidence, newEvidenceKeyPair, unwrapKey } from '@mother/core';

const files = vi.hoisted(() => new Map<string, Uint8Array | string>());
const secure = vi.hoisted(() => new Map<string, string>());
const server = vi.hoisted(() => ({ public: '' }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: { supabaseUrl: 'https://backend.test', supabaseKey: 'k', supabasePublishableKey: 'k', get evidencePublicKey() { return server.public; } } } } }));
vi.mock('expo-secure-store', () => ({ getItemAsync: async (k: string) => secure.get(k) ?? null, setItemAsync: async (k: string, v: string) => void secure.set(k, v), deleteItemAsync: async (k: string) => void secure.delete(k), WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1, AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 2 }));
vi.mock('expo-crypto', () => ({ randomUUID: () => globalThis.crypto.randomUUID(), getRandomBytes: (n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n)), getRandomValues: (a: Uint8Array<ArrayBuffer>) => globalThis.crypto.getRandomValues(a) }));
vi.mock('expo-file-system', () => ({
  Paths: { document: 'doc', cache: 'cache' },
  File: class { uri: string; constructor(...p: string[]) { this.uri = p.join('/'); } get exists() { return files.has(this.uri); } textSync() { return files.get(this.uri) as string; } bytesSync() { return files.get(this.uri) as Uint8Array; } write(d: string | Uint8Array) { files.set(this.uri, d); } create() {} delete() { files.delete(this.uri); } },
}));
vi.mock('react-native', () => ({ Platform: { OS: 'android', select: (o: Record<string, unknown>) => o.android }, AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) } }));
vi.mock('../src/map/service', () => ({ nearby: vi.fn(), search: vi.fn(async () => ({ ok: false, reason: 'offline' })) }));
vi.mock('../src/platform/auth', () => ({ accessToken: async () => null }));

const { faceDown } = await import('../src/state/session');
const store = await import('../src/state/store');
const help = await import('../src/map/near-help');
const { nearby, search } = await import('../src/map/service');
const ev = await import('../src/platform/evidence-upload');
const { flushNow } = await import('../src/platform/sync');

describe('disguise: what counts as "face down"', () => {
  it('an Android phone lying on its back (z = +1) is NOT face down', () => {
    expect(faceDown({ x: 0, y: 0, z: 1 }, 'android')).toBe(false);
    expect(faceDown({ x: 0, y: 0, z: -1 }, 'android')).toBe(true);
  });
  it('the iPhone has the opposite sign', () => {
    expect(faceDown({ x: 0, y: 0, z: -1 }, 'ios')).toBe(false);
    expect(faceDown({ x: 0, y: 0, z: 1 }, 'ios')).toBe(true);
  });
  it('held in the hand is never face down', () => {
    for (const os of ['android', 'ios']) expect(faceDown({ x: 0.1, y: 0.8, z: 0.55 }, os)).toBe(false);
  });
});

describe('demo mode left on by an older version', () => {
  it('is switched off when the saved data is loaded, and a demo SOS is dropped', async () => {
    const s = await store.loadState();
    expect(s.settings.demo).toBe(false);
    store.setSettings({ demo: true, fastDemo: true, useDemoLocation: true } as never);
    store.update(() => ({ incident: { id: 'inc_demo_1', demo: true, phase: 'active' } as never }), { now: true });
    await vi.waitFor(() => expect([...files.keys()].length).toBeGreaterThan(0));
    await new Promise((r) => setTimeout(r, 20));
    vi.resetModules();
    const again = await import('../src/state/store');
    const t = await again.loadState();
    expect([t.settings.demo, t.settings.fastDemo, t.settings.useDemoLocation, t.incident]).toEqual([false, false, false, null]);
    store.update(() => ({ incident: null }));
  });
});

describe('help near her', () => {
  const at = { lat: 17.385, lng: 78.4867 };
  const p = (id: string, name: string, dLat: number) => ({ id, kind: 'hospital' as const, name, address: '', lat: at.lat + dLat, lng: at.lng, phone: null, hours: null, source: 'maps', verified: false });
  it('is sorted by distance, without doubles and without far-away places', () => {
    const l = help.sortHelp(at, [p('b', 'B', 0.02), p('a', 'A', 0.01), p('a2', 'a', 0.0101), p('far', 'Visakhapatnam PHC', 2)]);
    expect(l.map((x) => x.id)).toEqual(['a', 'b']);
  });
  it('never shows an unconfirmed built-in point as real help', () => {
    for (const x of help.confirmedPoints()) expect(x.verified, x.id).toBe(true);
  });
  it('offline with nothing saved: an empty list, not an invented one', async () => {
    vi.mocked(nearby).mockResolvedValue({ ok: false, reason: 'offline' } as never);
    const r = await help.nearbyHelp(at, { force: true });
    expect(r.places.filter((x) => !x.verified)).toEqual([]);
    expect(r.problem).toBe('offline');
  });
  it('a village: goes on to the next town, never asks for more than the server allows, and skips what is no real help', async () => {
    const pl = (id: string, name: string, d: number) => ({ id, name, address: '', lat: at.lat + d, lng: at.lng });
    vi.mocked(nearby).mockImplementation(async (q) => ({ ok: true, provider: 'tomtom', places: q.category === 'hospital' && q.radiusM === 5000 ? [pl('phc', 'Primary Health Centre', 0.04)] : [] }) as never);
    vi.mocked(search).mockImplementation(async (q) => ({ ok: true, provider: 'tomtom', places: /police/.test(q.query) ? [pl('ps', 'Police Station, Nextown', 0.15), pl('x', 'Station Cafe', 0.1)] : [pl('phc', 'Primary Health Centre', 0.04), pl('gh', 'Government Hospital', 0.12), pl('eye', 'Eye Hospital', 0.05)] }) as never);
    const r = await help.nearbyHelp(at, { force: true });
    expect(r.places.map((x) => x.id)).toEqual(['phc', 'gh', 'ps']); expect(r.problem).toBeNull();
    expect(Math.max(...vi.mocked(nearby).mock.calls.map((c) => c[0].radiusM ?? 0))).toBeLessThanOrEqual(10_000);
    vi.mocked(search).mockResolvedValue({ ok: false, reason: 'offline' } as never);
  });
  it('a look-up that fails half-way does not wipe the saved hospitals', async () => {
    store.update(() => ({ helpCache: { ...at, at: 1, attribution: '', places: [p('h', 'City Hospital', 0.01)] } }));
    vi.mocked(nearby).mockImplementation(async (q) => (q.category === 'pharmacy' ? { ok: true, provider: 'osm', places: [{ id: 'm', name: 'Medico', address: '', lat: at.lat, lng: at.lng }] } : { ok: false, reason: 'offline' }) as never);
    const r = await help.nearbyHelp(at, { force: true });
    expect(r.places.map((x) => x.id)).toEqual(expect.arrayContaining(['h', 'm']));
  });
});

describe('SOS audio to the control room', () => {
  const key = new Uint8Array(32).fill(7);
  const audio = new Uint8Array(5000).map((_, i) => i % 250);
  const pair = newEvidenceKeyPair();
  const put = (id: string) => {
    const e = C.encryptBytes(key, audio) as unknown as { iv: string; data: Uint8Array };
    const data = (Object.values(e).find((v) => v instanceof Uint8Array)) as Uint8Array;
    files.set(`vault/${id}`, data);
    store.update((s) => ({ vault: [...s.vault, { id, kind: 'recording', incidentId: 'inc_9', createdAt: Date.now(), file: `vault/${id}`, sha256: C.sha256Hex(audio), enc: { iv: e.iv } } as never] }));
  };
  beforeEach(() => { server.public = pair.public; ev.setEvidenceKeySource(async () => key); store.update(() => ({ vault: [], evidenceQueue: [] })); });

  it('sends nothing while the switch is off', async () => {
    const f = vi.spyOn(globalThis, 'fetch');
    store.setSettings({ shareEvidence: false });
    put('clip_off'); await ev.uploadEvidenceChunk({ id: 'clip_off', incidentId: 'inc_9', at: 1, sha256: '' });
    expect(f).not.toHaveBeenCalled();
    f.mockRestore();
  });
  it('offline: stays queued and is not "sent"; after the server confirms, it is', async () => {
    store.setSettings({ shareEvidence: true });
    put('clip_0009');
    const f = vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('offline'));
    await ev.uploadEvidenceChunk({ id: 'clip_0009', incidentId: 'inc_9', at: 1, sha256: '' });
    expect(ev.evidenceStatus('inc_9')).toMatchObject({ saved: 1, sent: 0 });
    expect(store.getState().evidenceQueue).toEqual(['clip_0009']);
    f.mockResolvedValueOnce(new Response('{}', { status: 200 }));
    await ev.flushEvidence();
    expect(ev.evidenceStatus('inc_9')).toMatchObject({ saved: 1, sent: 1 });
    const init = f.mock.calls.at(-1)![1]!;
    const m = JSON.parse(Buffer.from((init.headers as Record<string, string>)['x-mother-meta'], 'base64url').toString());
    const body = new Uint8Array(init.body as ArrayBuffer);
    expect(Buffer.from(body).includes(Buffer.from(audio.slice(0, 64)))).toBe(false); // only ciphertext leaves the phone
    expect([...decryptEvidence(m.id, unwrapKey({ eph: m.eph, key: m.key }, pair.secret), [body], m.manifest)]).toEqual([...audio]);
    f.mockRestore();
  });
  it('a clip the server refuses for good is not retried for ever and not called sent', async () => {
    store.setSettings({ shareEvidence: true });
    put('clip_0010');
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 403 }));
    await ev.uploadEvidenceChunk({ id: 'clip_0010', incidentId: 'inc_9', at: 1, sha256: '' });
    expect(store.getState().evidenceQueue).toEqual([]);
    expect(ev.evidenceStatus('inc_9').sent).toBe(0);
    f.mockRestore();
  });
});

describe('the network comes back', () => {
  it('an SOS that was waiting out its back-off is sent at once', async () => {
    store.update(() => ({ outbox: [{ key: 'inc:inc_7', kind: 'incident', payload: { phase: 'active' }, attempts: 5, nextAt: Date.now() + 300_000, lastError: 'network', createdAt: 1 }] as never }));
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }));
    await flushNow();
    expect(f).toHaveBeenCalledTimes(1);
    expect(store.getState().outbox).toEqual([]);
    f.mockRestore();
  });
});
