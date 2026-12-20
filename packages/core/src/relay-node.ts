// One phone in the offline SOS relay: glue between the native radio (RelayRadio.swift / RelayRadio.kt, which only
// move bytes) and the protocol (relay.ts checks, relay-frames.ts framing). Same code on iPhone and Android, and the
// tests run it against simulated radios (tests/relay-node.test.ts).
//
//   originate(packet)    her own sealed SOS: kept and offered to every relay phone that comes into range
//   onPeer(id)           the radio saw a relay phone advertising → send what we hold that it has not had yet
//   onFrame(from, f)     data frame → reassemble → relayAccept (signature, expiry, hops, replay, rate) → keep + forward
//                        nack frame → resend only the missing frames (bounded)
//   upload()             with internet: post every held packet, unchanged, to the server inbox; drop it once stored
//
// Bounded everywhere: at most MAX_HELD packets, MAX_SEND_TRIES per packet per peer, packets expire with their
// signed expiry. A relay phone never opens a packet (it cannot: only the server's inbox key decrypts it).
import { encodePacket, newRelayMemory, relayAccept, type RelayMemory, type RelayPacket } from './relay.ts';
import { FRAME_DATA, FRAME_NACK, MIN_MTU, Reassembler, decodeNack, encodeNack, fragment, framesForNack } from './relay-frames.ts';

export interface RelayRadioPort {
  /** Connect if needed; resolves with the largest frame one acknowledged write carries (ATT MTU − 3). */
  connect(peer: string): Promise<{ ok: boolean; maxFrame: number; error?: string }>;
  /** One acknowledged write of one frame to a peer's inbox. */
  write(peer: string, frame: Uint8Array): Promise<{ ok: boolean; error?: string }>;
  /** Notify a connected central (used for NACKs back to the sender). */
  notify(peer: string, frame: Uint8Array): Promise<boolean>;
}
export interface RelayNodeOptions {
  now?: () => number;
  /** Posts one packet to the server inbox. true = stored (or already there), false = try again later. */
  upload?: (packet: RelayPacket) => Promise<boolean>;
  log?: (event: string, meta?: Record<string, string | number | boolean>) => void;
}
interface Held { packet: RelayPacket; bytes: Uint8Array; own: boolean; forward: boolean; sentTo: Set<string>; tries: Map<string, number> }
interface Sent { frames: Uint8Array[]; resends: number }

export const MAX_HELD = 32;
export const MAX_SEND_TRIES = 3;
export const PEER_FRESH_MS = 60_000;

export class RelayNode {
  readonly mem: RelayMemory = newRelayMemory();
  readonly stats = { originated: 0, accepted: 0, rejected: 0, sent: 0, sendFailed: 0, nacksSent: 0, resent: 0, uploaded: 0 };
  readonly rejections: Record<string, number> = {};
  private held = new Map<string, Held>();
  private peers = new Map<string, number>();
  private rx = new Map<string, Reassembler>();
  private sent = new Map<string, Sent>();
  private busy = new Set<string>();
  private nextMsg = Math.floor(Math.random() * 0xffff);
  private now: () => number;

  constructor(private radio: RelayRadioPort, private o: RelayNodeOptions = {}) { this.now = o.now ?? Date.now; }

  heldPackets(): RelayPacket[] { this.expire(); return [...this.held.values()].map((h) => h.packet); }

  /** Her own SOS packet. Marked as seen, so it is not accepted back from a relay. */
  originate(packet: RelayPacket) {
    this.mem.seen.set(packet.id, packet.x);
    this.keep(packet, true);
    this.stats.originated++;
    for (const peer of this.freshPeers()) void this.offer(peer);
  }

  onPeer(peer: string) {
    this.peers.set(peer, this.now());
    void this.offer(peer);
  }

  async onFrame(from: string, frame: Uint8Array): Promise<void> {
    if (frame[0] === FRAME_NACK) return this.onNack(from, frame);
    if (frame[0] !== FRAME_DATA) return;
    let r = this.rx.get(from);
    if (!r) { r = new Reassembler(); this.rx.set(from, r); }
    const res = r.push(frame, this.now());
    if (res.kind === 'complete') return this.receive(res.packet);
    // the sender's last frame arrived but something is missing → ask for exactly those frames once
    const msgId = (frame[1] << 8) | frame[2], seq = frame[3], count = frame[4];
    if (res.kind === 'partial' && seq === count - 1) {
      const missing = r.missing(msgId);
      if (missing.length && await this.radio.notify(from, encodeNack(msgId, missing))) this.stats.nacksSent++;
    }
  }

  /** Post held packets to the server inbox (call when online). A stored packet is no longer carried. */
  async upload(): Promise<number> {
    if (!this.o.upload) return 0;
    let n = 0;
    for (const [id, h] of this.held) {
      if (await this.o.upload(h.packet).catch(() => false)) { this.held.delete(id); this.stats.uploaded++; n++; }
    }
    return n;
  }

  private receive(bytes: Uint8Array) {
    const v = relayAccept(bytes, this.mem, this.now());
    if (!v.ok) { this.stats.rejected++; this.rejections[v.reason] = (this.rejections[v.reason] ?? 0) + 1; this.o.log?.('rejected', { reason: v.reason }); return; }
    this.stats.accepted++;
    this.o.log?.('accepted', { hops: v.forward.h });
    // hops now counts us: forward only if another hop is still allowed
    if (v.forward.h < v.forward.m) { this.keep(v.forward, false); for (const peer of this.freshPeers()) void this.offer(peer); }
    else this.keep(v.forward, false, false);
  }

  private keep(packet: RelayPacket, own: boolean, forward = true) {
    this.expire();
    if (this.held.size >= MAX_HELD) { // drop the relayed packet closest to expiry; never her own
      const victim = [...this.held.entries()].filter(([, h]) => !h.own).sort((a, b) => a[1].packet.x - b[1].packet.x)[0];
      if (!victim) return;
      this.held.delete(victim[0]);
    }
    this.held.set(packet.id, { packet, bytes: encodePacket(packet), own, forward, sentTo: new Set(), tries: new Map() });
  }

  private expire() { const t = this.now(); for (const [id, h] of this.held) if (h.packet.x <= t) this.held.delete(id); }
  private freshPeers() { const t = this.now(); return [...this.peers].filter(([, at]) => t - at < PEER_FRESH_MS).map(([p]) => p); }

  /** Send every held packet this peer has not had yet, one peer at a time (writes are sequential per peer). */
  private async offer(peer: string) {
    if (this.busy.has(peer)) return;
    this.busy.add(peer);
    try {
      this.expire();
      for (const h of this.held.values()) {
        if (!h.forward || h.sentTo.has(peer) || (h.tries.get(peer) ?? 0) >= MAX_SEND_TRIES) continue;
        h.tries.set(peer, (h.tries.get(peer) ?? 0) + 1);
        if (await this.sendTo(peer, h.bytes)) { h.sentTo.add(peer); this.stats.sent++; } else this.stats.sendFailed++;
      }
    } finally { this.busy.delete(peer); }
  }

  private async sendTo(peer: string, bytes: Uint8Array): Promise<boolean> {
    const c = await this.radio.connect(peer).catch(() => ({ ok: false, maxFrame: 0 }));
    if (!c.ok) return false;
    const msgId = this.nextMsg = (this.nextMsg + 1) & 0xffff;
    const frames = fragment(bytes, Math.max(MIN_MTU, c.maxFrame + 3), msgId);
    this.sent.set(`${peer}|${msgId}`, { frames, resends: 0 });
    if (this.sent.size > 64) this.sent.delete(this.sent.keys().next().value!);
    for (const f of frames) if (!(await this.radio.write(peer, f).catch(() => ({ ok: false }))).ok) return false;
    return true;
  }

  private async onNack(from: string, frame: Uint8Array) {
    const n = decodeNack(frame);
    const s = n && this.sent.get(`${from}|${n.msgId}`);
    if (!n || !s) return;
    const again = framesForNack(s.frames, n, s.resends);
    if (!again) return;
    s.resends++;
    for (const f of again) { if (!(await this.radio.write(from, f).catch(() => ({ ok: false }))).ok) return; this.stats.resent++; }
  }
}
