// Bluetooth LE framing for relay packets (docs/BLUETOOTH_RELAY_DEVICE_TEST_REPORT.md).
// A sealed relay packet (relay.ts, ≤ 512 bytes) rarely fits one BLE write: the ATT MTU starts at 23 bytes and
// iOS negotiates ~185. So the radio layer sends it as numbered frames and the receiver reassembles:
//   data frame: [0xB1][msgId u16][seq u8][count u8][crc16 u16][chunk…]   crc16 = CRC-16/CCITT over header[0..5] + chunk
//   nack frame: [0xB2][msgId u16][n u8][seq…]                             "I am missing these frames"
// Corrupted frames are dropped (the CRC), duplicates ignored, stale partial messages time out, and the sender
// re-sends only what a NACK lists, a bounded number of times. Integrity of the whole packet is still proven by
// its Ed25519 signature after reassembly (parsePacket / verifyPacket); the CRC only catches radio corruption early.
import { RELAY_MAX_BYTES } from './relay.ts';

export const FRAME_DATA = 0xb1;
export const FRAME_NACK = 0xb2;
export const FRAME_HEADER = 7;
export const ATT_OVERHEAD = 3; // opcode + handle in every ATT write/notification
export const MIN_MTU = 23;
export const REASSEMBLY_TIMEOUT_MS = 10_000;
export const MAX_PARTIALS = 8;
export const MAX_RESENDS = 3;

export function crc16(bytes: Uint8Array, crc = 0xffff): number {
  for (const b of bytes) {
    crc ^= b << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}

const chunkSize = (mtu: number) => Math.max(MIN_MTU, Math.floor(mtu)) - ATT_OVERHEAD - FRAME_HEADER;

/** Split one encoded packet into data frames that each fit a BLE write at this MTU. */
export function fragment(packet: Uint8Array, mtu: number, msgId: number): Uint8Array[] {
  if (packet.length === 0 || packet.length > RELAY_MAX_BYTES) throw new Error('packet size out of range');
  const size = chunkSize(mtu);
  const count = Math.ceil(packet.length / size);
  if (count > 255) throw new Error('too many frames');
  const frames: Uint8Array[] = [];
  for (let seq = 0; seq < count; seq++) {
    const chunk = packet.subarray(seq * size, (seq + 1) * size);
    const f = new Uint8Array(FRAME_HEADER + chunk.length);
    f.set([FRAME_DATA, (msgId >> 8) & 0xff, msgId & 0xff, seq, count]);
    f.set(chunk, FRAME_HEADER);
    const c = crc16(chunk, crc16(f.subarray(0, 5)));
    f[5] = c >> 8; f[6] = c & 0xff;
    frames.push(f);
  }
  return frames;
}

export const encodeNack = (msgId: number, missing: number[]) =>
  Uint8Array.from([FRAME_NACK, (msgId >> 8) & 0xff, msgId & 0xff, Math.min(missing.length, 255), ...missing.slice(0, 255)]);
export function decodeNack(f: Uint8Array): { msgId: number; missing: number[] } | null {
  if (f.length < 4 || f[0] !== FRAME_NACK || f.length !== 4 + f[3]) return null;
  return { msgId: (f[1] << 8) | f[2], missing: [...f.subarray(4)] };
}

/** Frames the sender should write again for a NACK, or null once this message has used up its resends. */
export function framesForNack(frames: Uint8Array[], nack: { missing: number[] }, resendsSoFar: number): Uint8Array[] | null {
  if (resendsSoFar >= MAX_RESENDS) return null;
  return nack.missing.filter((s) => s < frames.length).map((s) => frames[s]);
}

interface Partial { count: number; parts: (Uint8Array | undefined)[]; got: number; first: number }
export type FrameResult = { kind: 'complete'; msgId: number; packet: Uint8Array } | { kind: 'partial' } | { kind: 'dropped'; reason: 'format' | 'crc' | 'duplicate' | 'too_big' | 'busy' | 'mismatch' };

/** Receiver side: one per peer connection. Feed it every data frame; it hands back the whole packet once. */
export class Reassembler {
  private partials = new Map<number, Partial>();
  private done = new Map<number, number>(); // msgId → when completed (late duplicates are ignored, not re-delivered)
  stats = { frames: 0, crc: 0, duplicate: 0, timedOut: 0, completed: 0 };

  push(f: Uint8Array, now: number): FrameResult {
    this.sweep(now);
    this.stats.frames++;
    if (f.length <= FRAME_HEADER || f[0] !== FRAME_DATA) return { kind: 'dropped', reason: 'format' };
    const msgId = (f[1] << 8) | f[2], seq = f[3], count = f[4];
    if (count === 0 || seq >= count) return { kind: 'dropped', reason: 'format' };
    const chunk = f.subarray(FRAME_HEADER);
    if (crc16(chunk, crc16(f.subarray(0, 5))) !== ((f[5] << 8) | f[6])) { this.stats.crc++; return { kind: 'dropped', reason: 'crc' }; }
    if (this.done.has(msgId)) { this.stats.duplicate++; return { kind: 'dropped', reason: 'duplicate' }; }
    let p = this.partials.get(msgId);
    if (!p) {
      if (this.partials.size >= MAX_PARTIALS) return { kind: 'dropped', reason: 'busy' };
      p = { count, parts: new Array(count), got: 0, first: now };
      this.partials.set(msgId, p);
    }
    if (p.count !== count) return { kind: 'dropped', reason: 'mismatch' };
    if (p.parts[seq]) { this.stats.duplicate++; return { kind: 'dropped', reason: 'duplicate' }; }
    p.parts[seq] = chunk.slice();
    p.got++;
    if (p.got < p.count) return { kind: 'partial' };
    this.partials.delete(msgId);
    const total = p.parts.reduce((n, c) => n + c!.length, 0);
    if (total > RELAY_MAX_BYTES) return { kind: 'dropped', reason: 'too_big' };
    const packet = new Uint8Array(total);
    let o = 0;
    for (const c of p.parts) { packet.set(c!, o); o += c!.length; }
    this.done.set(msgId, now);
    this.stats.completed++;
    return { kind: 'complete', msgId, packet };
  }

  /** Sequence numbers still missing for a message (what to put in a NACK). */
  missing(msgId: number): number[] {
    const p = this.partials.get(msgId);
    return p ? [...p.parts.keys()].filter((i) => !p.parts[i]) : [];
  }
  pending(): number[] { return [...this.partials.keys()]; }

  sweep(now: number) {
    for (const [id, p] of this.partials) if (now - p.first > REASSEMBLY_TIMEOUT_MS) { this.partials.delete(id); this.stats.timedOut++; }
    for (const [id, t] of this.done) if (now - t > 6 * REASSEMBLY_TIMEOUT_MS) this.done.delete(id);
  }
}
