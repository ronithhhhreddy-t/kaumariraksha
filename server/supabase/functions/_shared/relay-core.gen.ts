// @ts-nocheck
// GENERATED from packages/core/src/relay.ts by scripts/relay-bundle.ts. Do not edit: run `npm run functions:relay`.

// packages/core/src/relay.ts
import { ed25519 as ed255192, x25519 } from "@noble/curves/ed25519.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { gcm as gcm2 } from "@noble/ciphers/aes.js";

// packages/core/src/content-pack.ts
import { ed25519 } from "@noble/curves/ed25519.js";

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
var utf8 = { encode: (s) => enc.encode(s), decode: (b) => dec.decode(b) };

// packages/core/src/content-pack.ts
function canonicalJSON(v) {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonicalJSON).join(",")}]`;
  const o = v;
  return `{${Object.keys(o).filter((k) => o[k] !== void 0).sort().map((k) => `${JSON.stringify(k)}:${canonicalJSON(o[k])}`).join(",")}}`;
}

// packages/core/src/relay.ts
var RELAY_VERSION = 1;
var RELAY_MAX_TTL_MS = 6 * 36e5;
var RELAY_MAX_HOPS = 3;
var RELAY_MAX_BYTES = 512;
var b64u = {
  from: (b) => b64.from(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""),
  to: (s) => b64.to(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - s.length % 4) % 4))
};
var B64U = /^[A-Za-z0-9_-]+$/;
var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function makeSigningKeys() {
  const sk = randomBytes(32);
  return { secret: b64u.from(sk), public: b64u.from(ed255192.getPublicKey(sk)) };
}
function makeInboxKeys() {
  const sk = randomBytes(32);
  return { secret: b64u.from(sk), public: b64u.from(x25519.getPublicKey(sk)) };
}
var signedPart = (p) => utf8.encode(canonicalJSON({ v: p.v, id: p.id, o: p.o, pk: p.pk, c: p.c, x: p.x, m: p.m, e: p.e, n: p.n, d: p.d }));
var aad = (p) => utf8.encode(`${p.v}|${p.id}|${p.o}|${p.c}|${p.x}`);
var boxKey = (shared, eph) => hkdf(sha256, shared, eph, utf8.encode("mother001-relay-v1"), 32);
function sealSosPacket(sos, o) {
  if (!UUID.test(o.originId)) throw new Error("origin id must be a uuid");
  const ttl = Math.min(o.ttlMs ?? RELAY_MAX_TTL_MS, RELAY_MAX_TTL_MS);
  const ephSk = randomBytes(32);
  const eph = x25519.getPublicKey(ephSk);
  const key = boxKey(x25519.getSharedSecret(ephSk, b64u.to(o.inboxPublic)), eph);
  const head = { v: 1, id: b64u.from(randomBytes(12)), o: o.originId.toLowerCase(), c: o.now, x: o.now + ttl };
  const nonce = randomBytes(12);
  const r5 = (v) => v == null ? null : Math.round(v * 1e5) / 1e5;
  const body = [sos.incidentId.slice(0, 40), sos.kind === "medical" ? "m" : "s", sos.silent ? 1 : 0, r5(sos.lat), r5(sos.lng), sos.acc == null ? null : Math.round(sos.acc), Math.round(sos.t / 1e3), sos.battery == null ? null : Math.round(sos.battery * 100)];
  const ct = gcm2(key, nonce, aad(head)).encrypt(utf8.encode(JSON.stringify(body)));
  const sk = b64u.to(o.signSecret);
  const p = { ...head, pk: b64u.from(ed255192.getPublicKey(sk)), m: Math.max(0, Math.min(o.maxHops ?? RELAY_MAX_HOPS, RELAY_MAX_HOPS)), h: 0, e: b64u.from(eph), n: b64u.from(nonce), d: b64u.from(ct), s: "" };
  p.s = b64u.from(ed255192.sign(signedPart(p), sk));
  return p;
}
var packetBytes = (p) => utf8.encode(JSON.stringify(p)).length;
var encodePacket = (p) => utf8.encode(JSON.stringify(p));
function parsePacket(raw) {
  let v = raw;
  try {
    if (raw instanceof Uint8Array) {
      if (raw.length > RELAY_MAX_BYTES) return null;
      v = JSON.parse(utf8.decode(raw));
    } else if (typeof raw === "string") {
      if (raw.length > RELAY_MAX_BYTES) return null;
      v = JSON.parse(raw);
    }
  } catch {
    return null;
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const p = v;
  const keys = ["v", "id", "o", "pk", "c", "x", "m", "h", "e", "n", "d", "s"];
  if (Object.keys(p).length !== keys.length || !keys.every((k) => k in p)) return null;
  if (p.v !== RELAY_VERSION || typeof p.o !== "string" || !UUID.test(p.o)) return null;
  for (const k of ["id", "pk", "e", "n", "d", "s"]) if (typeof p[k] !== "string" || !B64U.test(p[k])) return null;
  for (const k of ["c", "x", "m", "h"]) if (typeof p[k] !== "number" || !Number.isFinite(p[k]) || !Number.isInteger(p[k])) return null;
  if (p.m < 0 || p.m > RELAY_MAX_HOPS || p.h < 0) return null;
  return p;
}
function signatureOk(p, publicKey) {
  try {
    return ed255192.verify(b64u.to(p.s), signedPart(p), b64u.to(publicKey));
  } catch {
    return false;
  }
}
function timeCheck(p, now) {
  if (p.x - p.c > RELAY_MAX_TTL_MS || p.x <= p.c) return "format";
  if (p.c > now + 5 * 6e4) return "not_yet_valid";
  if (now > p.x) return "expired";
  return null;
}
var newRelayMemory = () => ({ seen: /* @__PURE__ */ new Map(), perOrigin: /* @__PURE__ */ new Map() });
var RELAY_RATE = { perOrigin: 6, total: 60, windowMs: 10 * 6e4 };
function relayAccept(raw, mem, now) {
  if ((raw instanceof Uint8Array || typeof raw === "string") && raw.length > RELAY_MAX_BYTES) return { ok: false, reason: "too_big" };
  const p = parsePacket(raw);
  if (!p) return { ok: false, reason: "format" };
  for (const [id, exp] of mem.seen) if (exp < now) mem.seen.delete(id);
  const t = timeCheck(p, now);
  if (t) return { ok: false, reason: t };
  if (mem.seen.has(p.id)) return { ok: false, reason: "duplicate" };
  if (p.h >= p.m) return { ok: false, reason: "hop_limit" };
  if (!signatureOk(p, p.pk)) return { ok: false, reason: "bad_signature" };
  const since = now - RELAY_RATE.windowMs;
  const mine = (mem.perOrigin.get(p.o) ?? []).filter((x) => x > since);
  const total = [...mem.perOrigin.values()].reduce((a, l) => a + l.filter((x) => x > since).length, 0);
  if (mine.length >= RELAY_RATE.perOrigin || total >= RELAY_RATE.total) return { ok: false, reason: "rate_limited" };
  mem.perOrigin.set(p.o, [...mine, now]);
  mem.seen.set(p.id, p.x);
  return { ok: true, forward: { ...p, h: p.h + 1 } };
}
function openSosPacket(raw, o) {
  const p = parsePacket(raw);
  if (!p) return { ok: false, reason: "format" };
  const t = timeCheck(p, o.now);
  if (t) return { ok: false, reason: t };
  const pk = o.registeredPublicKey(p.o);
  if (!pk) return { ok: false, reason: "unknown_device" };
  if (!signatureOk(p, pk)) return { ok: false, reason: "bad_signature" };
  if (o.seen(p.id)) return { ok: false, reason: "duplicate" };
  try {
    const eph = b64u.to(p.e);
    const key = boxKey(x25519.getSharedSecret(b64u.to(o.inboxSecret), eph), eph);
    const a = JSON.parse(utf8.decode(gcm2(key, b64u.to(p.n), aad(p)).decrypt(b64u.to(p.d))));
    const sos = { incidentId: a[0], kind: a[1] === "m" ? "medical" : "safety", silent: a[2] === 1, lat: a[3], lng: a[4], acc: a[5], t: a[6] * 1e3, battery: a[7] == null ? null : a[7] / 100 };
    return { ok: true, packetId: p.id, originId: p.o, sos, hops: p.h };
  } catch {
    return { ok: false, reason: "decrypt" };
  }
}
export {
  RELAY_MAX_BYTES,
  RELAY_MAX_HOPS,
  RELAY_MAX_TTL_MS,
  RELAY_RATE,
  RELAY_VERSION,
  encodePacket,
  makeInboxKeys,
  makeSigningKeys,
  newRelayMemory,
  openSosPacket,
  packetBytes,
  parsePacket,
  relayAccept,
  sealSosPacket
};
