// BLE framing: a sealed relay packet survives small MTUs, loss, reordering, corruption and duplicates, and the
// reassembled bytes still verify as the original signed packet.
import { describe, it, expect } from 'vitest';
import { sealSosPacket, makeSigningKeys, makeInboxKeys, encodePacket, relayAccept, newRelayMemory, RELAY_MAX_BYTES, type RelaySos } from '../src/relay.ts';
import { fragment, Reassembler, encodeNack, decodeNack, framesForNack, crc16, MIN_MTU, ATT_OVERHEAD, REASSEMBLY_TIMEOUT_MS, MAX_RESENDS, MAX_PARTIALS } from '../src/relay-frames.ts';

const T0 = Date.UTC(2026, 11, 16, 15, 0, 0);
const sos: RelaySos = { incidentId: 'inc_ab12cd34ef', kind: 'safety', silent: true, lat: 17.7231234, lng: 83.3012345, acc: 12.4, t: T0, battery: 0.41 };
const keys = makeSigningKeys();
const packet = encodePacket(sealSosPacket(sos, { originId: '11111111-1111-4111-8111-111111111111', signSecret: keys.secret, inboxPublic: makeInboxKeys().public, now: T0 }));
// deterministic "random" for loss / reorder simulation
const rng = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

describe('relay frames', () => {
  it('CRC-16/CCITT matches the standard check value', () => {
    expect(crc16(new TextEncoder().encode('123456789'))).toBe(0x29b1);
  });

  it.each([MIN_MTU, 27, 64, 185, 247, 517])('every frame fits a BLE write at MTU %i and reassembles exactly', (mtu) => {
    const frames = fragment(packet, mtu, 0x1234);
    for (const f of frames) expect(f.length).toBeLessThanOrEqual(mtu - ATT_OVERHEAD);
    const r = new Reassembler();
    const out = frames.map((f) => r.push(f, T0));
    const done = out.at(-1)!;
    expect(done.kind).toBe('complete');
    if (done.kind === 'complete') {
      expect(done.packet).toEqual(packet);
      expect(relayAccept(done.packet, newRelayMemory(), T0 + 1000).ok).toBe(true); // still a valid signed packet
    }
  });

  it('reassembles out of order and ignores duplicates', () => {
    const frames = fragment(packet, 64, 7);
    const r = new Reassembler();
    const order = [...frames.keys()].reverse();
    let last;
    for (const i of order) { last = r.push(frames[i], T0); if (i === order[1]) expect(r.push(frames[i], T0)).toEqual({ kind: 'dropped', reason: 'duplicate' }); }
    expect(last!.kind).toBe('complete');
    expect(r.push(frames[0], T0)).toEqual({ kind: 'dropped', reason: 'duplicate' }); // late copy after completion: never delivered twice
  });

  it('drops a corrupted frame (CRC) and completes after the NACKed resend', () => {
    const frames = fragment(packet, 64, 9);
    const bad = frames[2].slice(); bad[10] ^= 0x40;
    const r = new Reassembler();
    frames.forEach((f, i) => { if (i === 2) expect(r.push(bad, T0)).toEqual({ kind: 'dropped', reason: 'crc' }); else r.push(f, T0); });
    expect(r.missing(9)).toEqual([2]);
    const nack = decodeNack(encodeNack(9, r.missing(9)))!;
    expect(nack).toEqual({ msgId: 9, missing: [2] });
    const again = framesForNack(frames, nack, 0)!;
    expect(r.push(again[0], T0 + 50).kind).toBe('complete');
  });

  it('a lossy, reordering link delivers within the resend budget', () => {
    const rand = rng(42);
    let delivered = 0;
    for (let trial = 0; trial < 50; trial++) {
      const frames = fragment(packet, 27, trial);
      const r = new Reassembler();
      let send = frames, resends = 0, got: Uint8Array | null = null;
      while (!got) {
        for (const f of [...send].sort(() => rand() - 0.5)) {
          if (rand() < 0.2) continue; // 20 % of frames lost in the air
          const out = r.push(f, T0 + resends * 200);
          if (out.kind === 'complete') got = out.packet;
        }
        if (got) break;
        const next = framesForNack(frames, decodeNack(encodeNack(trial, r.missing(trial)))!, resends++);
        if (!next) break;
        send = next;
      }
      if (got) { expect(got).toEqual(packet); delivered++; }
    }
    expect(delivered).toBeGreaterThanOrEqual(45); // a resend budget, not a promise: the rest retry on the next encounter
  });

  it('stops resending after the budget', () => {
    const frames = fragment(packet, 64, 1);
    expect(framesForNack(frames, { missing: [0] }, MAX_RESENDS)).toBeNull();
    expect(framesForNack(frames, { missing: [0, 999] }, 0)).toHaveLength(1); // unknown seq ignored
  });

  it('times out stale partial messages and caps concurrent ones', () => {
    const r = new Reassembler();
    r.push(fragment(packet, 64, 5)[0], T0);
    expect(r.pending()).toEqual([5]);
    r.sweep(T0 + REASSEMBLY_TIMEOUT_MS + 1);
    expect(r.pending()).toEqual([]);
    expect(r.stats.timedOut).toBe(1);
    for (let i = 0; i < MAX_PARTIALS; i++) r.push(fragment(packet, 64, 100 + i)[0], T0);
    expect(r.push(fragment(packet, 64, 999)[0], T0)).toEqual({ kind: 'dropped', reason: 'busy' });
  });

  it('rejects malformed frames and oversize packets', () => {
    const r = new Reassembler();
    expect(r.push(new Uint8Array([0xb1, 0, 1, 0]), T0)).toEqual({ kind: 'dropped', reason: 'format' });
    expect(r.push(Uint8Array.from([0xb1, 0, 1, 3, 2, 0, 0, 1]), T0)).toEqual({ kind: 'dropped', reason: 'format' }); // seq ≥ count
    expect(() => fragment(new Uint8Array(RELAY_MAX_BYTES + 1), 185, 1)).toThrow();
    expect(() => fragment(new Uint8Array(0), 185, 1)).toThrow();
    expect(decodeNack(Uint8Array.from([0xb2, 0, 1, 3, 1]))).toBeNull(); // length does not match n
  });
});
