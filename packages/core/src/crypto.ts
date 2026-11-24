// Portable crypto with the SAME record formats as the web app's WebCrypto code (apps/web/src/core/crypto.js),
// so web, iPhone and Apple Watch can read each other's PIN records and export files.
//
//   PIN record   { salt, verifySalt, hash, iterations }   PBKDF2-SHA-256, 250,000 rounds, 32-byte output
//   Encrypted    { v: 1, iv, ct }                         AES-256-GCM, 12-byte IV, ct = ciphertext‖tag
//   Evidence     SHA-256 hex
//
// Pure JS (@noble/*, audited, no native code) so it runs in Node tests, browsers and Hermes. Platforms
// can plug in a faster native PBKDF2 (CommonCrypto on iOS) with setPbkdf2().
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 as nobleSha256 } from '@noble/hashes/sha2.js';
import { gcm } from '@noble/ciphers/aes.js';

export const PBKDF2_ITERATIONS = 250_000;

export interface PinRecord { salt: string; verifySalt: string; hash: string; iterations: number }
export interface EncryptedBlob { v: 1; iv: string; ct: string }

type RandomFn = (n: number) => Uint8Array;
type Pbkdf2Fn = (password: string, salt: Uint8Array, iterations: number, length: number) => Promise<Uint8Array>;

let randomSource: RandomFn | null = null;
let pbkdf2Impl: Pbkdf2Fn | null = null;

/** React Native has no crypto.getRandomValues by default: the app registers expo-crypto here. */
export function setRandomSource(fn: RandomFn): void { randomSource = fn; }
/** Optional native PBKDF2 (e.g. CommonCrypto). Must give byte-identical output. */
export function setPbkdf2(fn: Pbkdf2Fn | null): void { pbkdf2Impl = fn; }

export function randomBytes(n: number): Uint8Array {
  if (randomSource) return randomSource(n);
  const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (c?.getRandomValues) return c.getRandomValues(new Uint8Array(n));
  throw new Error('No secure random source. Call setRandomSource() first.');
}

const enc = new TextEncoder();
const dec = new TextDecoder();

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export const b64 = {
  from(bytes: Uint8Array): string {
    let out = '';
    for (let i = 0; i < bytes.length; i += 3) {
      const a = bytes[i]; const b = bytes[i + 1]; const c = bytes[i + 2];
      const n = (a << 16) | ((b ?? 0) << 8) | (c ?? 0);
      out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (b === undefined ? '=' : B64[(n >> 6) & 63]) + (c === undefined ? '=' : B64[n & 63]);
    }
    return out;
  },
  to(str: string): Uint8Array {
    const clean = String(str).replace(/[^A-Za-z0-9+/]/g, '');
    const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
    let o = 0;
    for (let i = 0; i < clean.length; i += 4) {
      const n = (B64.indexOf(clean[i]) << 18) | (B64.indexOf(clean[i + 1]) << 12) | ((B64.indexOf(clean[i + 2] ?? 'A') & 63) << 6) | (B64.indexOf(clean[i + 3] ?? 'A') & 63);
      out[o++] = (n >> 16) & 255;
      if (i + 2 < clean.length) out[o++] = (n >> 8) & 255;
      if (i + 3 < clean.length) out[o++] = n & 255;
    }
    return out.subarray(0, o);
  },
};

export const toHex = (bytes: Uint8Array): string => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** SHA-256 of a string or bytes → hex. Used for evidence hashes and content-pack items. */
export function sha256Hex(input: string | Uint8Array): string {
  return toHex(nobleSha256(typeof input === 'string' ? enc.encode(input) : input));
}
export const sha256Bytes = (input: string | Uint8Array): Uint8Array => nobleSha256(typeof input === 'string' ? enc.encode(input) : input);

export async function pbkdf2(pin: string, salt: Uint8Array, iterations: number = PBKDF2_ITERATIONS, length = 32): Promise<Uint8Array> {
  if (pbkdf2Impl) return pbkdf2Impl(pin, salt, iterations, length);
  return pbkdf2Async(nobleSha256, enc.encode(pin), salt, { c: iterations, dkLen: length });
}

/** Constant-time comparison: always looks at every byte. */
export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

/** Create a PIN verifier record. The PIN itself is never stored. */
export async function makePinRecord(pin: string, iterations: number = PBKDF2_ITERATIONS): Promise<PinRecord> {
  const salt = randomBytes(16);
  const verifySalt = randomBytes(16);
  const bits = await pbkdf2(pin, verifySalt, iterations);
  return { salt: b64.from(salt), verifySalt: b64.from(verifySalt), hash: b64.from(bits), iterations };
}

export async function checkPin(pin: string, record: PinRecord | null | undefined): Promise<boolean> {
  if (!record || !pin) return false;
  const bits = await pbkdf2(pin, b64.to(record.verifySalt), record.iterations || PBKDF2_ITERATIONS);
  return timingSafeEqual(bits, b64.to(record.hash));
}

/** 32-byte AES key derived from the PIN and the record's key salt. Kept in memory only. */
export async function keyFromPinRecord(pin: string, record: PinRecord): Promise<Uint8Array> {
  return pbkdf2(pin, b64.to(record.salt), record.iterations || PBKDF2_ITERATIONS);
}

export function encryptBytes(key: Uint8Array, data: Uint8Array): { iv: string; ct: Uint8Array } {
  const iv = randomBytes(12);
  return { iv: b64.from(iv), ct: gcm(key, iv).encrypt(data) };
}
export function decryptBytes(key: Uint8Array, iv: string, ct: Uint8Array): Uint8Array {
  return gcm(key, b64.to(iv)).decrypt(ct);
}

export function encryptJSON(key: Uint8Array, value: unknown): EncryptedBlob {
  const { iv, ct } = encryptBytes(key, enc.encode(JSON.stringify(value)));
  return { v: 1, iv, ct: b64.from(ct) };
}
export function decryptJSON<T = unknown>(key: Uint8Array, blob: EncryptedBlob): T {
  return JSON.parse(dec.decode(decryptBytes(key, blob.iv, b64.to(blob.ct)))) as T;
}

/** Random URL-safe token (child QR tags, live-tracking links). Holds no personal data. */
export function token(n = 12): string {
  return b64.from(randomBytes(n)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Recovery code shown once at PIN setup: 4 groups of 4 from an unambiguous alphabet. */
export function recoveryCode(): string {
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const r = randomBytes(16);
  const chars = Array.from(r, (x) => A[x % A.length]).join('');
  return chars.match(/.{4}/g)!.join('-');
}

export const utf8 = { encode: (s: string) => enc.encode(s), decode: (b: Uint8Array) => dec.decode(b) };
