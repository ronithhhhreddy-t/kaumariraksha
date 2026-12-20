// Offline SOS relay packets: a relay can check but not read; the server opens only registered, fresh, unseen packets.
import { describe, it, expect } from 'vitest';
import { sealSosPacket, relayAccept, openSosPacket, newRelayMemory, makeSigningKeys, makeInboxKeys, packetBytes, encodePacket, parsePacket, RELAY_MAX_BYTES, RELAY_MAX_TTL_MS, RELAY_RATE, type RelaySos } from '../src/relay.ts';

const T0 = Date.UTC(2026, 11, 16, 15, 0, 0);
const ORIGIN = '11111111-1111-4111-8111-111111111111';
const sos: RelaySos = { incidentId: 'inc_ab12cd34ef', kind: 'safety', silent: true, lat: 17.7231234, lng: 83.3012345, acc: 12.4, t: T0, battery: 0.41 };
const me = makeSigningKeys();
const inbox = makeInboxKeys();
const seal = (o: Partial<Parameters<typeof sealSosPacket>[1]> = {}) => sealSosPacket(sos, { originId: ORIGIN, signSecret: me.secret, inboxPublic: inbox.public, now: T0, ...o });
const server = (seen = new Set<string>(), key: string | null = me.public, now = T0 + 60_000) =>
  (raw: unknown) => openSosPacket(raw, { inboxSecret: inbox.secret, registeredPublicKey: (id) => (id === ORIGIN ? key : null), seen: (id) => seen.has(id), now });

describe('relay packets', () => {
  it('fits one BLE write and hides the SOS from the relay', () => {
    const p = seal();
    expect(packetBytes(p)).toBeLessThanOrEqual(RELAY_MAX_BYTES);
    const text = JSON.stringify(p);
    for (const secret of ['17.72', '83.30', 'inc_ab12', 'safety']) expect(text).not.toContain(secret);
  });

  it('relay accepts once, adds a hop, and the server decrypts the same SOS', () => {
    const mem = newRelayMemory();
    const r = relayAccept(encodePacket(seal()), mem, T0 + 1000);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.forward.h).toBe(1);
    const out = server()(encodePacket(r.forward));
    expect(out).toMatchObject({ ok: true, originId: ORIGIN, hops: 1 });
    if (out.ok) expect(out.sos).toMatchObject({ incidentId: sos.incidentId, kind: 'safety', silent: true, lat: 17.72312, lng: 83.30123, acc: 12 });
  });

  it('a second copy of the same packet is a duplicate at the relay and at the server', () => {
    const mem = newRelayMemory();
    const p = seal();
    expect(relayAccept(p, mem, T0).ok).toBe(true);
    expect(relayAccept(p, mem, T0 + 10)).toEqual({ ok: false, reason: 'duplicate' });
    expect(server(new Set([p.id]))(p)).toEqual({ ok: false, reason: 'duplicate' });
  });

  it('tampering with any signed field or the ciphertext is caught', () => {
    const p = seal();
    const flip = (s: string) => (s[5] === 'A' ? 'B' : 'A') + s.slice(1, 5) + (s[5] === 'A' ? 'B' : 'A') + s.slice(6);
    for (const bad of [{ ...p, x: p.x + 3600_000 }, { ...p, m: 3, h: 0, d: flip(p.d) }, { ...p, o: '22222222-2222-4222-8222-222222222222' }]) {
      const r = relayAccept(bad, newRelayMemory(), T0);
      expect(r.ok).toBe(false);
    }
  });

  it('a packet signed by a different key with its own pk passes a relay but not the server', () => {
    const other = makeSigningKeys();
    const p = sealSosPacket(sos, { originId: ORIGIN, signSecret: other.secret, inboxPublic: inbox.public, now: T0 });
    expect(relayAccept(p, newRelayMemory(), T0).ok).toBe(true); // the relay cannot know the registered key
    expect(server()(p)).toEqual({ ok: false, reason: 'bad_signature' });
    expect(server(new Set(), null)(p)).toEqual({ ok: false, reason: 'unknown_device' });
  });

  it('expired, future-dated and over-long packets are refused', () => {
    expect(relayAccept(seal(), newRelayMemory(), T0 + RELAY_MAX_TTL_MS + 1)).toEqual({ ok: false, reason: 'expired' });
    expect(relayAccept(seal({ now: T0 + 3600_000 }), newRelayMemory(), T0)).toEqual({ ok: false, reason: 'not_yet_valid' });
    expect(seal({ ttlMs: 99 * 3600_000 }).x - T0).toBe(RELAY_MAX_TTL_MS); // capped when sealing
  });

  it('stops at the hop limit', () => {
    let p = seal({ maxHops: 2 });
    for (let i = 0; i < 2; i++) { const r = relayAccept(p, newRelayMemory(), T0); expect(r.ok).toBe(true); if (r.ok) p = r.forward; }
    expect(relayAccept(p, newRelayMemory(), T0)).toEqual({ ok: false, reason: 'hop_limit' });
  });

  it('rate-limits one origin flooding a relay', () => {
    const mem = newRelayMemory();
    const results = Array.from({ length: RELAY_RATE.perOrigin + 2 }, (_, i) => relayAccept(seal({ now: T0 + i }), mem, T0 + i).ok);
    expect(results.filter(Boolean).length).toBe(RELAY_RATE.perOrigin);
  });

  it('rejects junk from Bluetooth without throwing', () => {
    for (const junk of [new Uint8Array(RELAY_MAX_BYTES + 1), 'not json', '[]', '{"v":1}', JSON.stringify({ ...seal(), extra: 1 }), JSON.stringify({ ...seal(), o: 'x' }), null, 42]) {
      expect(parsePacket(junk)).toBeNull();
      expect(relayAccept(junk, newRelayMemory(), T0).ok).toBe(false);
    }
  });
});
