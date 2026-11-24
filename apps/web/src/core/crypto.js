// Web Crypto helpers: PIN-derived keys (PBKDF2-SHA-256 → AES-GCM), a device key for data at rest,
// and SHA-256 hashing for tamper-evident evidence.
import { getKey, putKey } from './store.js';

const enc = new TextEncoder();
const dec = new TextDecoder();
export const PBKDF2_ITERATIONS = 250_000;

export const b64 = {
  from(buf) {
    const bytes = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
  },
  to(str) {
    const bin = atob(str);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  },
};

export const randomBytes = (n) => crypto.getRandomValues(new Uint8Array(n));

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** SHA-256 of a string, ArrayBuffer, TypedArray or Blob → hex string. */
export async function sha256(input) {
  let data;
  if (typeof input === 'string') data = enc.encode(input);
  else if (input instanceof Blob) data = await input.arrayBuffer();
  else data = input;
  return hex(await crypto.subtle.digest('SHA-256', data));
}

async function pbkdf2Bits(pin, salt, iterations = PBKDF2_ITERATIONS) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, 256);
}

/** Derive an AES-GCM key from a PIN. The key is non-extractable and lives only in memory. */
export async function deriveKey(pin, salt, iterations = PBKDF2_ITERATIONS) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Create a PIN verifier record {salt, hash, iterations}. The PIN itself is never stored. */
export async function makePinRecord(pin) {
  const salt = randomBytes(16);
  const verifySalt = randomBytes(16);
  const bits = await pbkdf2Bits(pin, verifySalt);
  return { salt: b64.from(salt), verifySalt: b64.from(verifySalt), hash: b64.from(bits), iterations: PBKDF2_ITERATIONS };
}

/** Constant-time-ish compare of a PIN against a stored record. */
export async function checkPin(pin, record) {
  if (!record || !pin) return false;
  const bits = new Uint8Array(await pbkdf2Bits(pin, b64.to(record.verifySalt), record.iterations || PBKDF2_ITERATIONS));
  const want = b64.to(record.hash);
  if (bits.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < bits.length; i++) diff |= bits[i] ^ want[i];
  return diff === 0;
}

export async function keyFromPinRecord(pin, record) {
  return deriveKey(pin, b64.to(record.salt), record.iterations || PBKDF2_ITERATIONS);
}

/** Encrypt any JSON-serialisable value. Returns {iv, ct} (base64). */
export async function encryptJSON(key, value) {
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(value)));
  return { v: 1, iv: b64.from(iv), ct: b64.from(ct) };
}

export async function decryptJSON(key, blob) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64.to(blob.iv) }, key, b64.to(blob.ct));
  return JSON.parse(dec.decode(pt));
}

export async function encryptBytes(key, buf) {
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, buf);
  return { iv: b64.from(iv), data: new Blob([ct]) };
}

export async function decryptBytes(key, iv, blob) {
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64.to(iv) }, key, await blob.arrayBuffer());
}

let deviceKeyPromise = null;
/** A random, non-extractable device key kept in IndexedDB. Encrypts the journal and evidence at rest. */
export function deviceKey() {
  if (!deviceKeyPromise) {
    deviceKeyPromise = (async () => {
      let k = await getKey('device');
      if (!k) {
        k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
        await putKey('device', k);
      }
      return k;
    })();
  }
  return deviceKeyPromise;
}

/** Random URL-safe token (for QR tags, trip links). */
export function token(n = 12) {
  return b64.from(randomBytes(n)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
