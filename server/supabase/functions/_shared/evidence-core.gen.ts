// @ts-nocheck
// GENERATED from packages/core/src/evidence.ts by scripts/relay-bundle.ts. Do not edit: run `npm run functions:relay`.

// packages/core/src/evidence.ts
import { x25519 } from "@noble/curves/ed25519.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { gcm as gcm2 } from "@noble/ciphers/aes.js";

// packages/core/src/crypto.ts
import { pbkdf2Async } from "@noble/hashes/pbkdf2.js";
import { sha256 as nobleSha256 } from "@noble/hashes/sha2.js";
import { gcm } from "@noble/ciphers/aes.js";
var randomSource = null;
function randomBytes(n) {
  if (randomSource) return randomSource(n);
  const c = globalThis.crypto;
  if (c?.getRandomValues) return c.getRandomValues(new Uint8Array(n));
  throw new Error("No secure random source. Call setRandomSource() first.");
}
var enc = new TextEncoder();
var dec = new TextDecoder();
var B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
var b64 = {
  from(bytes) {
    let out = "";
    for (let i = 0; i < bytes.length; i += 3) {
      const a = bytes[i];
      const b = bytes[i + 1];
      const c = bytes[i + 2];
      const n = a << 16 | (b ?? 0) << 8 | (c ?? 0);
      out += B64[n >> 18 & 63] + B64[n >> 12 & 63] + (b === void 0 ? "=" : B64[n >> 6 & 63]) + (c === void 0 ? "=" : B64[n & 63]);
    }
    return out;
  },
  to(str) {
    const clean = String(str).replace(/[^A-Za-z0-9+/]/g, "");
    const out = new Uint8Array(Math.floor(clean.length * 3 / 4));
    let o = 0;
    for (let i = 0; i < clean.length; i += 4) {
      const n = B64.indexOf(clean[i]) << 18 | B64.indexOf(clean[i + 1]) << 12 | (B64.indexOf(clean[i + 2] ?? "A") & 63) << 6 | B64.indexOf(clean[i + 3] ?? "A") & 63;
      out[o++] = n >> 16 & 255;
      if (i + 2 < clean.length) out[o++] = n >> 8 & 255;
      if (i + 3 < clean.length) out[o++] = n & 255;
    }
    return out.subarray(0, o);
  }
};
var toHex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
function sha256Hex(input) {
  return toHex(nobleSha256(typeof input === "string" ? enc.encode(input) : input));
}

// packages/core/src/evidence.ts
var EVIDENCE_CIPHER = "aes-256-gcm/chunked-v1";
var DEFAULT_CHUNK = 1 << 20;
var enc2 = new TextEncoder();
var b64u = {
  from: (b) => b64.from(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
  to: (s) => b64.to(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - s.length % 4) % 4))
};
function newEvidenceKeyPair() {
  const sk = randomBytes(32);
  const pk = x25519.getPublicKey(sk);
  return { secret: b64u.from(sk), public: b64u.from(pk), keyId: toHex(sha256(pk)).slice(0, 16) };
}
var nonce = (i) => {
  const n = new Uint8Array(12);
  new DataView(n.buffer).setUint32(8, i);
  return n;
};
var aad = (id, i, count) => enc2.encode(`${id}|${i}|${count}`);
var chunkName = (i) => `c${String(i + 1).padStart(6, "0")}`;
var evidencePath = (ownerId, evidenceId, i) => `${ownerId}/${evidenceId}/${chunkName(i)}`;
var manifestOf = (chunkHashes) => sha256Hex(chunkHashes.join(""));
function encryptEvidence(id, data, chunkSize = DEFAULT_CHUNK, dek = randomBytes(32)) {
  if (!data.length) throw new Error("empty evidence");
  const count = Math.ceil(data.length / chunkSize);
  const chunks = [];
  for (let i = 0; i < count; i++) chunks.push(gcm2(dek, nonce(i), aad(id, i, count)).encrypt(data.subarray(i * chunkSize, (i + 1) * chunkSize)));
  const chunkHashes = chunks.map((c) => sha256Hex(c));
  return { dek, chunks, chunkHashes, manifest: manifestOf(chunkHashes), size: data.length, chunkSize };
}
function decryptEvidence(id, dek, chunks, manifest) {
  if (manifest && manifestOf(chunks.map((c) => sha256Hex(c))) !== manifest) throw new Error("evidence integrity check failed");
  const parts = chunks.map((c, i) => gcm2(dek, nonce(i), aad(id, i, chunks.length)).decrypt(c));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
var kek = (shared, ephPub, recipPub) => {
  const salt = new Uint8Array(64);
  salt.set(ephPub);
  salt.set(recipPub, 32);
  return hkdf(sha256, shared, salt, enc2.encode("mother001 evidence wrap v1"), 32);
};
function wrapKey(dek, recipientPublic, keyId) {
  const recip = b64u.to(recipientPublic);
  const esk = randomBytes(32), epk = x25519.getPublicKey(esk);
  const iv = randomBytes(12);
  const ct = gcm2(kek(x25519.getSharedSecret(esk, recip), epk, recip), iv).encrypt(dek);
  const packed = new Uint8Array(12 + ct.length);
  packed.set(iv);
  packed.set(ct, 12);
  return { eph: b64u.from(epk), key: b64u.from(packed), keyId };
}
function unwrapKey(w, recipientSecret) {
  const sk = b64u.to(recipientSecret), epk = b64u.to(w.eph), packed = b64u.to(w.key);
  return gcm2(kek(x25519.getSharedSecret(sk, epk), epk, x25519.getPublicKey(sk)), packed.subarray(0, 12)).decrypt(packed.subarray(12));
}
function deriveFileKey(secret, contentSha256) {
  return hkdf(sha256, b64u.to(secret), enc2.encode(contentSha256), enc2.encode("mother001 evidence file key v1"), 32);
}
function evidenceIdFor(ownerId, contentSha256) {
  const h = toHex(sha256(enc2.encode(`${ownerId}|${contentSha256}`)));
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${"89ab"[parseInt(h[16], 16) & 3]}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
function contentHmac(secret, data) {
  const k = hkdf(sha256, b64u.to(secret), new Uint8Array(0), enc2.encode("mother001 evidence dedupe v1"), 32);
  return toHex(hmac(sha256, k, data));
}
async function uploadChunks(store, ownerId, evidenceId, chunks, opts = {}) {
  const tries = opts.maxTries ?? 3, sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const have = new Set(await store.list(`${ownerId}/${evidenceId}`));
  let uploaded = 0, skipped = 0;
  for (let i = 0; i < chunks.length; i++) {
    if (have.has(chunkName(i))) skipped++;
    else {
      for (let t = 1; ; t++) {
        try {
          await store.put(evidencePath(ownerId, evidenceId, i), chunks[i]);
          break;
        } catch (e) {
          if (t >= tries) throw Object.assign(new Error(`chunk ${i + 1} of ${chunks.length} failed: ${e.message}`), { uploadedSoFar: uploaded + skipped });
          await sleep(500 * 2 ** (t - 1));
        }
      }
      uploaded++;
    }
    opts.onProgress?.(uploaded + skipped, chunks.length);
  }
  return { uploaded, skipped, total: chunks.length };
}
export {
  DEFAULT_CHUNK,
  EVIDENCE_CIPHER,
  chunkName,
  contentHmac,
  decryptEvidence,
  deriveFileKey,
  encryptEvidence,
  evidenceIdFor,
  evidencePath,
  manifestOf,
  newEvidenceKeyPair,
  unwrapKey,
  uploadChunks,
  wrapKey
};
