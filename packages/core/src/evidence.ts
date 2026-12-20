// Encrypted evidence upload (format "aes-256-gcm/chunked-v1"; server side: migration 0014_evidence_storage.sql).
//
//   file key (DEK)  32 random bytes, one per file, never leaves the phone unwrapped
//   chunk i         AES-256-GCM(DEK, nonce = 0^8‖u32be(i), aad = "<evidence id>|<i>|<count>")  → reordering,
//                   swapping chunks between files or dropping the tail all fail to decrypt
//   manifest        SHA-256 over the hex SHA-256 of every encrypted chunk (integrity before decrypting)
//   key wrap        X25519(ephemeral, recipient) → HKDF-SHA256 → AES-256-GCM(DEK); one wrap per reader
//   dedupe          HMAC-SHA256(key derived from her secret, plaintext): same file → same value, reveals nothing
//
// Who can decrypt: only holders of a recipient secret key — by default just her own device. The server, its
// administrators and the service role hold ciphertext and wraps they cannot open.
import { x25519 } from '@noble/curves/ed25519.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { gcm } from '@noble/ciphers/aes.js';
import { b64, randomBytes, sha256Hex, toHex } from './crypto.ts';

export const EVIDENCE_CIPHER = 'aes-256-gcm/chunked-v1';
export const DEFAULT_CHUNK = 1 << 20; // 1 MiB: small enough to retry cheaply on a bad network
const enc = new TextEncoder();
const b64u = {
  from: (b: Uint8Array) => b64.from(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  to: (s: string) => b64.to(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)),
};

export interface EvidenceKeyPair { secret: string; public: string; keyId: string }
export function newEvidenceKeyPair(): EvidenceKeyPair {
  const sk = randomBytes(32);
  const pk = x25519.getPublicKey(sk);
  return { secret: b64u.from(sk), public: b64u.from(pk), keyId: toHex(sha256(pk)).slice(0, 16) };
}

const nonce = (i: number) => { const n = new Uint8Array(12); new DataView(n.buffer).setUint32(8, i); return n; };
const aad = (id: string, i: number, count: number) => enc.encode(`${id}|${i}|${count}`);
export const chunkName = (i: number) => `c${String(i + 1).padStart(6, '0')}`;
export const evidencePath = (ownerId: string, evidenceId: string, i: number) => `${ownerId}/${evidenceId}/${chunkName(i)}`;
export const manifestOf = (chunkHashes: string[]) => sha256Hex(chunkHashes.join(''));

export interface EncryptedEvidence { dek: Uint8Array; chunks: Uint8Array[]; chunkHashes: string[]; manifest: string; size: number; chunkSize: number }
export function encryptEvidence(id: string, data: Uint8Array, chunkSize = DEFAULT_CHUNK, dek: Uint8Array = randomBytes(32)): EncryptedEvidence {
  if (!data.length) throw new Error('empty evidence');
  const count = Math.ceil(data.length / chunkSize);
  const chunks: Uint8Array[] = [];
  for (let i = 0; i < count; i++) chunks.push(gcm(dek, nonce(i), aad(id, i, count)).encrypt(data.subarray(i * chunkSize, (i + 1) * chunkSize)));
  const chunkHashes = chunks.map((c) => sha256Hex(c));
  return { dek, chunks, chunkHashes, manifest: manifestOf(chunkHashes), size: data.length, chunkSize };
}

/** Throws on any tampering, a missing or reordered chunk, or a wrong key. */
export function decryptEvidence(id: string, dek: Uint8Array, chunks: Uint8Array[], manifest?: string): Uint8Array {
  if (manifest && manifestOf(chunks.map((c) => sha256Hex(c))) !== manifest) throw new Error('evidence integrity check failed');
  const parts = chunks.map((c, i) => gcm(dek, nonce(i), aad(id, i, chunks.length)).decrypt(c));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

export interface KeyWrap { eph: string; key: string; keyId: string }
const kek = (shared: Uint8Array, ephPub: Uint8Array, recipPub: Uint8Array) => {
  const salt = new Uint8Array(64); salt.set(ephPub); salt.set(recipPub, 32);
  return hkdf(sha256, shared, salt, enc.encode('mother001 evidence wrap v1'), 32);
};
export function wrapKey(dek: Uint8Array, recipientPublic: string, keyId: string): KeyWrap {
  const recip = b64u.to(recipientPublic);
  const esk = randomBytes(32), epk = x25519.getPublicKey(esk);
  const iv = randomBytes(12);
  const ct = gcm(kek(x25519.getSharedSecret(esk, recip), epk, recip), iv).encrypt(dek);
  const packed = new Uint8Array(12 + ct.length); packed.set(iv); packed.set(ct, 12);
  return { eph: b64u.from(epk), key: b64u.from(packed), keyId };
}
export function unwrapKey(w: { eph: string; key: string }, recipientSecret: string): Uint8Array {
  const sk = b64u.to(recipientSecret), epk = b64u.to(w.eph), packed = b64u.to(w.key);
  return gcm(kek(x25519.getSharedSecret(sk, epk), epk, x25519.getPublicKey(sk)), packed.subarray(0, 12)).decrypt(packed.subarray(12));
}

/** Per-file key derived from her secret and the file's SHA-256: a resumed upload (even after a restart) produces
 *  the same chunks, so chunks already on the server stay valid. Different file → different key. */
export function deriveFileKey(secret: string, contentSha256: string): Uint8Array {
  return hkdf(sha256, b64u.to(secret), enc.encode(contentSha256), enc.encode('mother001 evidence file key v1'), 32);
}
/** Stable UUID-shaped id for (owner, file), so a restart resumes the same evidence record. */
export function evidenceIdFor(ownerId: string, contentSha256: string): string {
  const h = toHex(sha256(enc.encode(`${ownerId}|${contentSha256}`)));
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${'89ab'[parseInt(h[16], 16) & 3]}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export function contentHmac(secret: string, data: Uint8Array): string {
  const k = hkdf(sha256, b64u.to(secret), new Uint8Array(0), enc.encode('mother001 evidence dedupe v1'), 32);
  return toHex(hmac(sha256, k, data));
}

/* ───────── resumable upload: one object per chunk; a retry or a restart skips what is already there ───────── */
export interface EvidenceStore { list(prefix: string): Promise<string[]>; put(path: string, bytes: Uint8Array): Promise<void> }
export interface UploadResult { uploaded: number; skipped: number; total: number }
export async function uploadChunks(store: EvidenceStore, ownerId: string, evidenceId: string, chunks: Uint8Array[],
  opts: { onProgress?: (done: number, total: number) => void; maxTries?: number; sleep?: (ms: number) => Promise<void> } = {}): Promise<UploadResult> {
  const tries = opts.maxTries ?? 3, sleep = opts.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const have = new Set(await store.list(`${ownerId}/${evidenceId}`));
  let uploaded = 0, skipped = 0;
  for (let i = 0; i < chunks.length; i++) {
    if (have.has(chunkName(i))) skipped++;
    else {
      for (let t = 1; ; t++) {
        try { await store.put(evidencePath(ownerId, evidenceId, i), chunks[i]); break; }
        catch (e) { if (t >= tries) throw Object.assign(new Error(`chunk ${i + 1} of ${chunks.length} failed: ${(e as Error).message}`), { uploadedSoFar: uploaded + skipped }); await sleep(500 * 2 ** (t - 1)); }
      }
      uploaded++;
    }
    opts.onProgress?.(uploaded + skipped, chunks.length);
  }
  return { uploaded, skipped, total: chunks.length };
}
