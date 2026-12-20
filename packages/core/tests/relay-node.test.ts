// Relay node over SIMULATED radios: origin → relay → relay → server inbox. This proves the glue (framing, NACK
// resend, checks, store-and-forward, upload); it is NOT evidence that two real phones exchange packets over the air
// (docs/BLUETOOTH_RELAY_HARDWARE_TEST_REPORT.md lists the physical two-device tests).
import { describe, it, expect } from 'vitest';
import { makeInboxKeys, makeSigningKeys, openSosPacket, sealSosPacket, RELAY_RATE, type RelayPacket, type RelaySos } from '../src/relay.ts';
import { RelayNode, MAX_HELD, MAX_SEND_TRIES, type RelayRadioPort } from '../src/relay-node.ts';
import { FRAME_DATA } from '../src/relay-frames.ts';

const T0 = Date.UTC(2026, 11, 16, 15, 0, 0);
let now = T0;
const clock = () => now;
const inbox = makeInboxKeys();
const sign = makeSigningKeys();
const ORIGIN = '11111111-1111-4111-8111-111111111111';
const sos = (id = 'inc_relaytest1'): RelaySos => ({ incidentId: id, kind: 'safety', silent: true, lat: 17.7, lng: 83.3, acc: 15, t: now, battery: 0.3 });
const seal = (id?: string, o: Partial<{ maxHops: number; ttlMs: number; signSecret: string; originId: string }> = {}) =>
  sealSosPacket(sos(id), { originId: o.originId ?? ORIGIN, signSecret: o.signSecret ?? sign.secret, inboxPublic: inbox.public, now, maxHops: o.maxHops, ttlMs: o.ttlMs });

/** A tiny "air": nodes by name; a write from A to B lands in B.onFrame(A, …), a notify from B to A in A.onFrame(B, …). */
function air(opts: { maxFrame?: number; corrupt?: (from: string, to: string, f: Uint8Array, n: number) => Uint8Array | null; down?: Set<string> } = {}) {
  const nodes = new Map<string, RelayNode>();
  let n = 0;
  const port = (me: string): RelayRadioPort => ({
    connect: async (peer) => (opts.down?.has(peer) || !nodes.has(peer) ? { ok: false, maxFrame: 0, error: 'connect failed' } : { ok: true, maxFrame: opts.maxFrame ?? 182 }),
    write: async (peer, f) => {
      if (opts.down?.has(peer)) return { ok: false, error: 'disconnected' };
      const g = opts.corrupt ? opts.corrupt(me, peer, f, n++) : f;
      if (g) await nodes.get(peer)!.onFrame(me, g);
      return { ok: true }; // the ATT write was acknowledged even if the bytes were damaged on the way
    },
    notify: async (peer, f) => { await nodes.get(peer)?.onFrame(me, f); return true; },
  });
  const add = (name: string, upload?: (p: RelayPacket) => Promise<boolean>) => { const node = new RelayNode(port(name), { now: clock, upload }); nodes.set(name, node); return node; };
  return { add, nodes };
}
const settle = () => new Promise((r) => setTimeout(r, 0));

describe('relay node (simulated radios)', () => {
  it('origin → relay → relay → server: the inbox opens the SOS with the registered key; relays never could', async () => {
    now = T0;
    const stored: RelayPacket[] = [];
    const a = air({ maxFrame: 20 }); // smallest MTU: many frames per packet
    const her = a.add('her'), r1 = a.add('r1'), r2 = a.add('r2', async (p) => { stored.push(p); return true; });
    her.originate(seal());
    her.onPeer('r1'); await settle();
    r1.onPeer('r2'); await settle();
    expect(r1.stats.accepted).toBe(1);
    expect(r2.stats.accepted).toBe(1);
    expect(r2.heldPackets()[0].h).toBe(2);
    expect(await r2.upload()).toBe(1);
    const opened = openSosPacket(stored[0], { inboxSecret: inbox.secret, registeredPublicKey: (o) => (o === ORIGIN ? sign.public : null), seen: () => false, now });
    expect(opened.ok && opened.sos.incidentId).toBe('inc_relaytest1');
    expect(opened.ok && opened.hops).toBe(2);
    expect(r2.heldPackets()).toHaveLength(0); // stored on the server → no longer carried
  });

  it('a packet coming back to a phone that already has it is a duplicate, not a loop', async () => {
    now = T0;
    const a = air();
    const her = a.add('her'), r1 = a.add('r1');
    her.originate(seal('inc_loop00001'));
    her.onPeer('r1'); await settle();
    r1.onPeer('her'); await settle();
    expect(her.rejections.duplicate).toBe(1);
    expect(her.stats.accepted).toBe(0);
  });

  it('a corrupted frame is caught by the CRC, NACKed and re-sent; the packet still arrives intact', async () => {
    now = T0;
    const a = air({ maxFrame: 40, corrupt: (_f, _t, f, n) => (n === 2 && f[0] === FRAME_DATA ? Uint8Array.from(f, (b, i) => (i === 10 ? b ^ 0xff : b)) : f) });
    const her = a.add('her'), r1 = a.add('r1');
    her.originate(seal('inc_crc000001'));
    her.onPeer('r1'); await settle(); await settle();
    expect(r1.stats.nacksSent).toBe(1);
    expect(her.stats.resent).toBe(1);
    expect(r1.stats.accepted).toBe(1);
  });

  it('hop limit: a packet that used its last hop is kept for upload but not forwarded', async () => {
    now = T0;
    const a = air();
    const her = a.add('her'), r1 = a.add('r1'), r2 = a.add('r2');
    her.originate(seal('inc_hops00001', { maxHops: 1 }));
    her.onPeer('r1'); await settle();
    r1.onPeer('r2'); await settle();
    expect(r1.stats.accepted).toBe(1);
    expect(r1.heldPackets()).toHaveLength(1);
    expect(r2.stats.accepted + r2.stats.rejected).toBe(0); // never offered
  });

  it('forged, tampered and expired packets are rejected by the relay', async () => {
    now = T0;
    const a = air();
    const her = a.add('her'), r1 = a.add('r1');
    const forged = { ...seal('inc_forge0001'), d: seal('inc_other0001').d }; // ciphertext swapped → signature fails
    her.originate(forged);
    her.originate(seal('inc_exp000001', { ttlMs: 60_000 }));
    now = T0 + 120_000;
    her.originate(seal('inc_fresh0001'));
    her.onPeer('r1'); await settle();
    expect(r1.rejections.bad_signature).toBe(1);
    expect(r1.stats.accepted).toBe(1); // only the fresh, genuine one (the expired one is no longer even held)
  });

  it('a flooding origin is rate limited per relay', async () => {
    now = T0;
    const a = air();
    const her = a.add('her'), r1 = a.add('r1');
    for (let i = 0; i < RELAY_RATE.perOrigin + 3; i++) her.originate(seal(`inc_flood${String(i).padStart(4, '0')}`));
    her.onPeer('r1'); await settle();
    expect(r1.stats.accepted).toBe(RELAY_RATE.perOrigin);
    expect(r1.rejections.rate_limited).toBe(3);
  });

  it('an unreachable peer is retried a bounded number of times', async () => {
    now = T0;
    const down = new Set(['r1']);
    const a = air({ down });
    const her = a.add('her'); a.add('r1');
    her.originate(seal('inc_down00001'));
    for (let i = 0; i < MAX_SEND_TRIES + 2; i++) { her.onPeer('r1'); await settle(); }
    expect(her.stats.sendFailed).toBe(MAX_SEND_TRIES);
    expect(her.heldPackets()).toHaveLength(1); // still held for the next phone or for upload
  });

  it('memory is bounded and her own SOS is never the one dropped', () => {
    now = T0;
    const a = air();
    const r = a.add('r');
    r.originate(seal('inc_own000001'));
    const other = makeSigningKeys();
    for (let i = 0; i < MAX_HELD + 5; i++) (r as unknown as { keep(p: RelayPacket, own: boolean): void }).keep(seal(`inc_held${String(i).padStart(5, '0')}`, { signSecret: other.secret, originId: `22222222-2222-4222-8222-${String(i).padStart(12, '0')}` }), false);
    const ids = r.heldPackets().map((p) => p.id);
    expect(ids).toHaveLength(MAX_HELD);
    expect(r.heldPackets().some((p) => p.o === ORIGIN)).toBe(true);
  });

  it('upload failures keep the packet for the next try', async () => {
    now = T0;
    const a = air();
    let online = false;
    const r = a.add('r', async () => online);
    r.originate(seal('inc_upload001'));
    expect(await r.upload()).toBe(0);
    online = true;
    expect(await r.upload()).toBe(1);
  });
});
