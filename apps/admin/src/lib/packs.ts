// Content packs: build → automated checks → sign (Ed25519) → release channel → rollback.
// PRODUCTION signs inside the `publish-pack` Edge Function with a key from the key ceremony (docs/SECURITY.md);
// the private key never reaches a browser. In DEMO only, a clearly labelled demo key signs locally so the
// whole flow can be shown — apps refuse demo-key packs unless they are in demo mode.
import { pack, crypto as C } from '@mother/core';

const DEMO_PRIVATE = C.sha256Bytes('MOTHER001 DEMO SIGNING KEY — NOT FOR PRODUCTION');
export const DEMO_KEYS: Record<string, string> = { 'demo-2026': pack.publicKeyHex(DEMO_PRIVATE) };

export function buildPack(files: Record<string, unknown[]>, version: string, channel: 'demo' | 'beta' | 'stable', extra: { rollback?: boolean; supersedes?: string | null } = {}) {
  const manifest = pack.buildManifest(files, { version, channel, created_at: new Date().toISOString(), key_id: 'demo-2026', ...extra });
  return { manifest, files };
}
export function signPackDemo(p: ReturnType<typeof buildPack>): pack.SignedPack {
  return { manifest: p.manifest, files: p.files, signature: pack.signManifest(p.manifest, DEMO_PRIVATE) };
}
