// SOS audio: the generated crypto bundle is current, what the phone seals is what the function opens, and the clip
// description from the phone is checked strictly.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { encryptEvidence, newEvidenceKeyPair, wrapKey } from '../../../packages/core/src/evidence.ts';
import { buildEvidenceBundle, EVIDENCE_BUNDLE_PATH } from '../../../scripts/relay-bundle.ts';
import { decryptEvidence, sha256Hex, unwrapKey } from '../functions/_shared/evidence-open.ts';
import { MAX_CLIP_BYTES, parseClipMeta } from '../functions/_shared/logic.ts';

const b64u = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const good = { id: 'clip_0001', incidentId: 'inc_1', at: Date.now(), size: 90_000, sha256: 'a'.repeat(64), manifest: 'b'.repeat(64), eph: 'E'.repeat(43), key: 'K'.repeat(80), mime: 'audio/mp4' };

describe('evidence function', () => {
  it('bundle is up to date with packages/core/src/evidence.ts (run `npm run functions:relay` if not)', async () => {
    expect(readFileSync(EVIDENCE_BUNDLE_PATH, 'utf8')).toBe(await buildEvidenceBundle());
  });
  it('opens what the phone sealed, and the upload checks hold for it', () => {
    const server = newEvidenceKeyPair();
    const audio = new Uint8Array(90_001).map((_, i) => (i * 31) % 251);
    const e = encryptEvidence('clip_0001', audio, audio.length);
    const w = wrapKey(e.dek, server.public, 'srv1');
    expect(e.chunks).toHaveLength(1);
    expect(e.chunks[0].length).toBe(audio.length + 16);                  // the size check in receive()
    expect(sha256Hex(sha256Hex(e.chunks[0]))).toBe(e.manifest);     // the transit check in receive()
    const back = decryptEvidence('clip_0001', unwrapKey({ eph: w.eph, key: w.key }, server.secret), e.chunks, e.manifest);
    expect(sha256Hex(back)).toBe(sha256Hex(audio));
    expect(() => unwrapKey({ eph: w.eph, key: w.key }, newEvidenceKeyPair().secret)).toThrow();
    expect(() => decryptEvidence('clip_0002', unwrapKey({ eph: w.eph, key: w.key }, server.secret), e.chunks, e.manifest)).toThrow();
  });
  it('accepts a correct clip description and refuses anything odd', () => {
    expect(parseClipMeta(b64u(good))?.id).toBe('clip_0001');
    for (const bad of [{ id: '../x' }, { incidentId: 'a/b' }, { size: MAX_CLIP_BYTES + 1 }, { size: 0 }, { at: 5 }, { at: Date.now() + 2 * 3600_000 }, { sha256: 'zz' }, { mime: 'text/html' }, { eph: 'short' }])
      expect(parseClipMeta(b64u({ ...good, ...bad })), JSON.stringify(bad)).toBeNull();
    expect(parseClipMeta(null)).toBeNull();
    expect(parseClipMeta('%%%')).toBeNull();
  });
});
