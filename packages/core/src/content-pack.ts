// Signed content packs. The admin portal publishes helplines, help points, schemes, laws, danger signs and
// model weights as a pack: one JSON file per type + a manifest with item hashes, signed with Ed25519.
// The apps ship the PUBLIC key, verify every pack, refuse unsigned / tampered ones and keep the last good
// pack for offline use. This stops a fake helpline number from ever reaching a phone.
import { ed25519 } from '@noble/curves/ed25519.js';
import { sha256Hex, utf8, b64, toHex } from './crypto.ts';

export interface PackManifest {
  format: 'mother001-pack';
  version: string;
  channel: 'demo' | 'beta' | 'stable';
  created_at: string;
  /** previous version this pack replaces (rollbacks point back) */
  supersedes?: string | null;
  rollback?: boolean;
  files: Record<string, { sha256: string; items: number }>;
  key_id: string;
}
export interface SignedPack { manifest: PackManifest; signature: string; files: Record<string, unknown> }

/** Canonical JSON: sorted keys, no whitespace — the same bytes on every platform. */
export function canonicalJSON(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonicalJSON).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonicalJSON(o[k])}`).join(',')}}`;
}

export function buildManifest(files: Record<string, unknown[]>, meta: Omit<PackManifest, 'format' | 'files'>): PackManifest {
  const out: PackManifest['files'] = {};
  for (const [name, items] of Object.entries(files)) out[name] = { sha256: sha256Hex(canonicalJSON(items)), items: items.length };
  return { format: 'mother001-pack', ...meta, files: out };
}

/** Sign (server-side only: the private key lives in the Edge Function / key ceremony, never in a browser). */
export function signManifest(manifest: PackManifest, privateKey: Uint8Array): string {
  return b64.from(ed25519.sign(utf8.encode(canonicalJSON(manifest)), privateKey));
}

export type PackCheck = { ok: true } | { ok: false; reason: 'bad-signature' | 'hash-mismatch' | 'missing-file' | 'unknown-key' | 'downgrade' | 'format' };

/** Verify signature, every file hash, and refuse downgrades unless the pack is a signed rollback. */
export function verifyPack(pack: SignedPack, publicKeys: Record<string, string>, installedVersion?: string | null): PackCheck {
  const m = pack?.manifest;
  if (!m || m.format !== 'mother001-pack') return { ok: false, reason: 'format' };
  const pub = publicKeys[m.key_id];
  if (!pub) return { ok: false, reason: 'unknown-key' };
  let sigOk = false;
  try { sigOk = ed25519.verify(b64.to(pack.signature), utf8.encode(canonicalJSON(m)), hexToBytes(pub)); } catch { sigOk = false; }
  if (!sigOk) return { ok: false, reason: 'bad-signature' };
  for (const [name, info] of Object.entries(m.files)) {
    if (!(name in pack.files)) return { ok: false, reason: 'missing-file' };
    if (sha256Hex(canonicalJSON(pack.files[name])) !== info.sha256) return { ok: false, reason: 'hash-mismatch' };
  }
  if (installedVersion && compareVersions(m.version, installedVersion) <= 0 && !m.rollback) return { ok: false, reason: 'downgrade' };
  return { ok: true };
}

export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number); const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) { const d = (pa[i] || 0) - (pb[i] || 0); if (d) return d; }
  return 0;
}

export function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}
export const publicKeyHex = (privateKey: Uint8Array): string => toHex(ed25519.getPublicKey(privateKey));

/** Content checks the publisher must pass before signing (A6.4). */
export function packChecks(files: Record<string, unknown[]>): string[] {
  const problems: string[] = [];
  const helplines = (files.helplines || []) as { number?: string; name?: { en?: string; te?: string; hi?: string } }[];
  for (const h of helplines) {
    if (!/^(\+91\d{10}|\d{3,5})$/.test(String(h.number))) problems.push(`Helpline ${h.number}: not E.164 or a short code`);
    if (!h.name?.en || !h.name?.te || !h.name?.hi) problems.push(`Helpline ${h.number}: missing a translation`);
  }
  const schemes = (files.schemes || []) as { id?: string; link?: string; verified_on?: string | null; status?: string }[];
  for (const s of schemes) {
    if (!/^https:\/\//.test(String(s.link))) problems.push(`Scheme ${s.id}: no official https link`);
    if (!s.verified_on && s.status !== 'unverified') problems.push(`Scheme ${s.id}: no verified_on date`);
  }
  return problems;
}
