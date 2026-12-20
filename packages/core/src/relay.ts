// Offline SOS relay packets (the `relay_ble` step of the SOS planner). Pure logic, no Bluetooth here: the
// native transport (BLE GATT write on Android / Core Bluetooth on iPhone) only moves these bytes.
//
//   origin phone, no signal  → sealSosPacket(): the SOS summary is ENCRYPTED to the backend's relay key
//                              (X25519 + HKDF-SHA256 + AES-256-GCM) and SIGNED by the phone's own Ed25519 key
//   nearby relay phone       → relayAccept(): checks format, signature, expiry, hop limit, duplicates and rate;
//                              it can NOT read the location, name or contacts inside — it only stores and forwards
//   relay gets internet      → posts the packet unchanged; the server runs openSosPacket() with the origin
//                              device's REGISTERED public key (not the one in the packet) and its replay list
//
// Honest limits (docs/BLUETOOTH_SOS_ARCHITECTURE.md): this only helps when another phone running MOTHER:001 with
// relaying switched on is in Bluetooth range and its OS lets the app run; it is not a public emergency network and
// it never reaches the police by itself. `hops` is not signed (relays must change it); loops are stopped by the
// duplicate check and the signed expiry.
import { ed25519, x25519 } from '@noble/curves/ed25519.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { gcm } from '@noble/ciphers/aes.js';
import { canonicalJSON } from './content-pack.ts';
import { b64, randomBytes, utf8 } from './crypto.ts';

export const RELAY_VERSION = 1;
/** a packet lives at most 6 h (signed) and crosses at most 3 relays */
export const RELAY_MAX_TTL_MS = 6 * 3600_000;
export const RELAY_MAX_HOPS = 3;
/** fits one BLE GATT write after MTU negotiation (512-byte attribute limit) */
export const RELAY_MAX_BYTES = 512;

/** What a relayed SOS may carry. Nothing else: no names, phone numbers or contact list. */
export interface RelaySos { incidentId: string; kind: 'safety' | 'medical'; silent: boolean; lat: number | null; lng: number | null; acc: number | null; t: number; battery: number | null }
export interface RelayPacket {
  v: 1;
  /** random packet id: duplicate and replay check */
  id: string;
  /** origin device id (the same id as the device credential) */
  o: string;
  /** origin Ed25519 public key — lets relays check integrity; the server still uses the registered key */
  pk: string;
  c: number; // created (ms)
  x: number; // expires (ms)
  m: number; // max hops
  h: number; // hops so far (not signed)
  e: string; // ephemeral X25519 public key
  n: string; // AES-GCM nonce
  d: string; // ciphertext
  s: string; // Ed25519 signature over everything above except h and s
}

// core's own base64 (no btoa/atob: not every React Native engine has them), URL-safe and unpadded
const b64u = {
  from: (b: Uint8Array) => b64.from(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  to: (s: string) => b64.to(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)),
};
const B64U = /^[A-Za-z0-9_-]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The phone's signing key pair, made once and kept in the Keychain / Keystore. The public half is registered
 *  with the server on a normal (online) sync, before it is ever needed offline. */
export function makeSigningKeys(): { secret: string; public: string } {
  const sk = randomBytes(32);
  return { secret: b64u.from(sk), public: b64u.from(ed25519.getPublicKey(sk)) };
}
/** The server's relay inbox key pair (the app ships only the public half). */
export function makeInboxKeys(): { secret: string; public: string } {
  const sk = randomBytes(32);
  return { secret: b64u.from(sk), public: b64u.from(x25519.getPublicKey(sk)) };
}

const signedPart = (p: RelayPacket) => utf8.encode(canonicalJSON({ v: p.v, id: p.id, o: p.o, pk: p.pk, c: p.c, x: p.x, m: p.m, e: p.e, n: p.n, d: p.d }));
const aad = (p: Pick<RelayPacket, 'v' | 'id' | 'o' | 'c' | 'x'>) => utf8.encode(`${p.v}|${p.id}|${p.o}|${p.c}|${p.x}`);
const boxKey = (shared: Uint8Array, eph: Uint8Array) => hkdf(sha256, shared, eph, utf8.encode('mother001-relay-v1'), 32);

export interface SealOptions { originId: string; signSecret: string; inboxPublic: string; now: number; ttlMs?: number; maxHops?: number }
export function sealSosPacket(sos: RelaySos, o: SealOptions): RelayPacket {
  if (!UUID.test(o.originId)) throw new Error('origin id must be a uuid');
  const ttl = Math.min(o.ttlMs ?? RELAY_MAX_TTL_MS, RELAY_MAX_TTL_MS);
  const ephSk = randomBytes(32);
  const eph = x25519.getPublicKey(ephSk);
  const key = boxKey(x25519.getSharedSecret(ephSk, b64u.to(o.inboxPublic)), eph);
  const head = { v: 1 as const, id: b64u.from(randomBytes(12)), o: o.originId.toLowerCase(), c: o.now, x: o.now + ttl };
  const nonce = randomBytes(12);
  // round coordinates to ~1 m: enough for help to find her, fewer bytes over Bluetooth
  // positional array, not an object: key names would cost ~80 bytes after base64 and break the 512-byte limit
  const r5 = (v: number | null) => (v == null ? null : Math.round(v * 1e5) / 1e5);
  const body = [sos.incidentId.slice(0, 40), sos.kind === 'medical' ? 'm' : 's', sos.silent ? 1 : 0, r5(sos.lat), r5(sos.lng), sos.acc == null ? null : Math.round(sos.acc), Math.round(sos.t / 1000), sos.battery == null ? null : Math.round(sos.battery * 100)];
  const ct = gcm(key, nonce, aad(head)).encrypt(utf8.encode(JSON.stringify(body)));
  const sk = b64u.to(o.signSecret);
  const p: RelayPacket = { ...head, pk: b64u.from(ed25519.getPublicKey(sk)), m: Math.max(0, Math.min(o.maxHops ?? RELAY_MAX_HOPS, RELAY_MAX_HOPS)), h: 0, e: b64u.from(eph), n: b64u.from(nonce), d: b64u.from(ct), s: '' };
  p.s = b64u.from(ed25519.sign(signedPart(p), sk));
  return p;
}

export const packetBytes = (p: RelayPacket) => utf8.encode(JSON.stringify(p)).length;
export const encodePacket = (p: RelayPacket) => utf8.encode(JSON.stringify(p));

export type RelayReject = 'format' | 'too_big' | 'bad_signature' | 'expired' | 'not_yet_valid' | 'hop_limit' | 'duplicate' | 'rate_limited';

/** Parse untrusted bytes / JSON from Bluetooth. Returns null for anything that is not exactly a packet. */
export function parsePacket(raw: Uint8Array | string | unknown): RelayPacket | null {
  let v: unknown = raw;
  try {
    if (raw instanceof Uint8Array) { if (raw.length > RELAY_MAX_BYTES) return null; v = JSON.parse(utf8.decode(raw)); }
    else if (typeof raw === 'string') { if (raw.length > RELAY_MAX_BYTES) return null; v = JSON.parse(raw); }
  } catch { return null; }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const p = v as Record<string, unknown>;
  const keys = ['v', 'id', 'o', 'pk', 'c', 'x', 'm', 'h', 'e', 'n', 'd', 's'];
  if (Object.keys(p).length !== keys.length || !keys.every((k) => k in p)) return null;
  if (p.v !== RELAY_VERSION || typeof p.o !== 'string' || !UUID.test(p.o)) return null;
  for (const k of ['id', 'pk', 'e', 'n', 'd', 's']) if (typeof p[k] !== 'string' || !B64U.test(p[k] as string)) return null;
  for (const k of ['c', 'x', 'm', 'h']) if (typeof p[k] !== 'number' || !Number.isFinite(p[k]) || !Number.isInteger(p[k])) return null;
  if ((p.m as number) < 0 || (p.m as number) > RELAY_MAX_HOPS || (p.h as number) < 0) return null;
  return p as unknown as RelayPacket;
}

function signatureOk(p: RelayPacket, publicKey: string): boolean {
  try { return ed25519.verify(b64u.to(p.s), signedPart(p), b64u.to(publicKey)); } catch { return false; }
}
function timeCheck(p: RelayPacket, now: number): RelayReject | null {
  if (p.x - p.c > RELAY_MAX_TTL_MS || p.x <= p.c) return 'format';
  if (p.c > now + 5 * 60_000) return 'not_yet_valid'; // clocks drift; more than 5 min in the future is not drift
  if (now > p.x) return 'expired';
  return null;
}

/** Per-relay memory: packet ids already seen (until they expire) and how many it took from each origin. */
export interface RelayMemory { seen: Map<string, number>; perOrigin: Map<string, number[]> }
export const newRelayMemory = (): RelayMemory => ({ seen: new Map(), perOrigin: new Map() });
/** at most 6 packets per origin per 10 minutes, 60 in all per 10 minutes, on one relay */
export const RELAY_RATE = { perOrigin: 6, total: 60, windowMs: 10 * 60_000 };

/** A relay phone decides whether to keep and forward a packet. On accept it returns the packet with hops + 1. */
export function relayAccept(raw: unknown, mem: RelayMemory, now: number): { ok: true; forward: RelayPacket } | { ok: false; reason: RelayReject } {
  if ((raw instanceof Uint8Array || typeof raw === 'string') && raw.length > RELAY_MAX_BYTES) return { ok: false, reason: 'too_big' };
  const p = parsePacket(raw);
  if (!p) return { ok: false, reason: 'format' };
  for (const [id, exp] of mem.seen) if (exp < now) mem.seen.delete(id);
  const t = timeCheck(p, now);
  if (t) return { ok: false, reason: t };
  if (mem.seen.has(p.id)) return { ok: false, reason: 'duplicate' };
  if (p.h >= p.m) return { ok: false, reason: 'hop_limit' };
  if (!signatureOk(p, p.pk)) return { ok: false, reason: 'bad_signature' };
  const since = now - RELAY_RATE.windowMs;
  const mine = (mem.perOrigin.get(p.o) ?? []).filter((x) => x > since);
  const total = [...mem.perOrigin.values()].reduce((a, l) => a + l.filter((x) => x > since).length, 0);
  if (mine.length >= RELAY_RATE.perOrigin || total >= RELAY_RATE.total) return { ok: false, reason: 'rate_limited' };
  mem.perOrigin.set(p.o, [...mine, now]);
  mem.seen.set(p.id, p.x);
  return { ok: true, forward: { ...p, h: p.h + 1 } };
}

/** Server side: verify against the origin's REGISTERED key, refuse replays, then decrypt. */
export function openSosPacket(raw: unknown, o: { inboxSecret: string; registeredPublicKey: (originId: string) => string | null; seen: (packetId: string) => boolean; now: number }):
  { ok: true; packetId: string; originId: string; sos: RelaySos; hops: number } | { ok: false; reason: RelayReject | 'unknown_device' | 'decrypt' } {
  const p = parsePacket(raw);
  if (!p) return { ok: false, reason: 'format' };
  const t = timeCheck(p, o.now);
  if (t) return { ok: false, reason: t };
  const pk = o.registeredPublicKey(p.o);
  if (!pk) return { ok: false, reason: 'unknown_device' };
  if (!signatureOk(p, pk)) return { ok: false, reason: 'bad_signature' };
  if (o.seen(p.id)) return { ok: false, reason: 'duplicate' };
  try {
    const eph = b64u.to(p.e);
    const key = boxKey(x25519.getSharedSecret(b64u.to(o.inboxSecret), eph), eph);
    const a = JSON.parse(utf8.decode(gcm(key, b64u.to(p.n), aad(p)).decrypt(b64u.to(p.d)))) as [string, 's' | 'm', 0 | 1, number | null, number | null, number | null, number, number | null];
    const sos: RelaySos = { incidentId: a[0], kind: a[1] === 'm' ? 'medical' : 'safety', silent: a[2] === 1, lat: a[3], lng: a[4], acc: a[5], t: a[6] * 1000, battery: a[7] == null ? null : a[7] / 100 };
    return { ok: true, packetId: p.id, originId: p.o, sos, hops: p.h };
  } catch { return { ok: false, reason: 'decrypt' }; }
}
