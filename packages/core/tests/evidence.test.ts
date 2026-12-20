// Encrypted evidence format and resumable upload — synthetic bytes only, no recordings.
import { describe, expect, it } from 'vitest';
import { chunkName, contentHmac, deriveFileKey, evidenceIdFor, decryptEvidence, encryptEvidence, newEvidenceKeyPair, unwrapKey, uploadChunks, wrapKey, type EvidenceStore } from '../src/evidence.ts';
import { randomBytes } from '../src/crypto.ts';

const ID = '11111111-2222-4333-8444-555555555555';
const synthetic = (n: number) => { const b = new Uint8Array(n); for (let i = 0; i < n; i++) b[i] = (i * 31 + 7) & 255; return b; };

describe('evidence encryption', () => {
  it('round-trips across chunk boundaries; ciphertext is not the plaintext', () => {
    for (const n of [1, 65_535, 65_536, 65_537, 300_000]) {
      const data = synthetic(n);
      const e = encryptEvidence(ID, data, 65_536);
      expect(e.chunks).toHaveLength(Math.ceil(n / 65_536));
      expect(decryptEvidence(ID, e.dek, e.chunks, e.manifest)).toEqual(data);
    }
    const e = encryptEvidence(ID, synthetic(100), 65_536);
    expect(Buffer.from(e.chunks[0]).includes(Buffer.from(synthetic(100).subarray(0, 16)))).toBe(false);
  });
  it('tampering, reordering, truncation, another file id or a wrong key all fail', () => {
    const e = encryptEvidence(ID, synthetic(200_000), 65_536);
    const flipped = e.chunks.map((c) => c.slice()); flipped[1][5] ^= 1;
    expect(() => decryptEvidence(ID, e.dek, flipped, e.manifest)).toThrow(/integrity/);
    expect(() => decryptEvidence(ID, e.dek, flipped)).toThrow();
    expect(() => decryptEvidence(ID, e.dek, [e.chunks[1], e.chunks[0], ...e.chunks.slice(2)])).toThrow();
    expect(() => decryptEvidence(ID, e.dek, e.chunks.slice(0, -1))).toThrow();          // tail dropped
    expect(() => decryptEvidence('99999999-2222-4333-8444-555555555555', e.dek, e.chunks)).toThrow();
    expect(() => decryptEvidence(ID, randomBytes(32), e.chunks)).toThrow();
    expect(() => encryptEvidence(ID, new Uint8Array(0))).toThrow(/empty/);
  });
  it('key wrap: only the recipient secret opens it; each wrap differs', () => {
    const me = newEvidenceKeyPair(), contact = newEvidenceKeyPair(), stranger = newEvidenceKeyPair();
    const dek = randomBytes(32);
    const w1 = wrapKey(dek, me.public, me.keyId), w2 = wrapKey(dek, contact.public, contact.keyId);
    expect(unwrapKey(w1, me.secret)).toEqual(dek);
    expect(unwrapKey(w2, contact.secret)).toEqual(dek);
    expect(() => unwrapKey(w1, stranger.secret)).toThrow();
    expect(() => unwrapKey(w1, contact.secret)).toThrow();
    expect(wrapKey(dek, me.public, me.keyId).key).not.toBe(w1.key);
    expect(me.public).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(w1.eph).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
  it('dedupe value: same file + same owner → same; other owner or other file → different; hex 64', () => {
    const a = newEvidenceKeyPair(), b = newEvidenceKeyPair();
    expect(contentHmac(a.secret, synthetic(10))).toBe(contentHmac(a.secret, synthetic(10)));
    expect(contentHmac(a.secret, synthetic(10))).not.toBe(contentHmac(b.secret, synthetic(10)));
    expect(contentHmac(a.secret, synthetic(11))).not.toBe(contentHmac(a.secret, synthetic(10)));
    expect(contentHmac(a.secret, synthetic(10))).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('restart-safe ids and keys', () => {
  it('same owner + file → same id and key (resume after restart); anything else differs', () => {
    const k = newEvidenceKeyPair(), k2 = newEvidenceKeyPair();
    expect(evidenceIdFor('u1', 'ab')).toBe(evidenceIdFor('u1', 'ab'));
    expect(evidenceIdFor('u1', 'ab')).not.toBe(evidenceIdFor('u2', 'ab'));
    expect(evidenceIdFor('u1', 'ab')).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(deriveFileKey(k.secret, 'ab')).toEqual(deriveFileKey(k.secret, 'ab'));
    expect(deriveFileKey(k.secret, 'ab')).not.toEqual(deriveFileKey(k.secret, 'ac'));
    expect(deriveFileKey(k.secret, 'ab')).not.toEqual(deriveFileKey(k2.secret, 'ab'));
    const a = encryptEvidence(ID, synthetic(70_000), 65_536, deriveFileKey(k.secret, 'ab'));
    const b = encryptEvidence(ID, synthetic(70_000), 65_536, deriveFileKey(k.secret, 'ab'));
    expect(b.manifest).toBe(a.manifest); // identical chunks → chunks already uploaded stay valid
  });
});

describe('resumable upload', () => {
  function memStore(failEvery = 0) {
    const objects = new Map<string, Uint8Array>(); let calls = 0;
    const store: EvidenceStore = {
      async list(prefix) { return [...objects.keys()].filter((k) => k.startsWith(prefix + '/')).map((k) => k.split('/').pop()!); },
      async put(path, bytes) { calls++; if (failEvery && calls % failEvery === 0) throw new Error('network lost'); if (objects.has(path)) throw new Error('exists'); objects.set(path, bytes); },
    };
    return { store, objects };
  }
  const noWait = { sleep: async () => {} };
  it('uploads every chunk with progress; a second run (restart) uploads nothing again', async () => {
    const { store, objects } = memStore();
    const e = encryptEvidence(ID, synthetic(300_000), 65_536);
    const seen: number[] = [];
    expect(await uploadChunks(store, 'owner', ID, e.chunks, { ...noWait, onProgress: (d) => seen.push(d) })).toEqual({ uploaded: 5, skipped: 0, total: 5 });
    expect(seen).toEqual([1, 2, 3, 4, 5]);
    expect([...objects.keys()][0]).toBe(`owner/${ID}/${chunkName(0)}`);
    expect(await uploadChunks(store, 'owner', ID, e.chunks, noWait)).toEqual({ uploaded: 0, skipped: 5, total: 5 });
  });
  it('a flaky network is retried; a dead one stops with how far it got, and resume finishes the rest', async () => {
    const flaky = memStore(2);
    const e = encryptEvidence(ID, synthetic(300_000), 65_536);
    expect((await uploadChunks(flaky.store, 'owner', ID, e.chunks, noWait)).total).toBe(5);
    expect(flaky.objects.size).toBe(5);
    const dead = memStore(); let n = 0;
    const store: EvidenceStore = { list: dead.store.list, put: async (p, b) => { if (++n > 2) throw new Error('offline'); await dead.store.put(p, b); } };
    await expect(uploadChunks(store, 'owner', ID, e.chunks, noWait)).rejects.toMatchObject({ uploadedSoFar: 2 });
    expect(await uploadChunks(dead.store, 'owner', ID, e.chunks, noWait)).toEqual({ uploaded: 3, skipped: 2, total: 5 });
    const back = [...dead.objects.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, v]) => v);
    expect(decryptEvidence(ID, e.dek, back, e.manifest)).toEqual(synthetic(300_000));
  });
});
