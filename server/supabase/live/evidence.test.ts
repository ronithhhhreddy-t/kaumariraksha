// LIVE encrypted evidence storage on STAGING as the seeded demo personas (publishable key + their own sessions;
// RLS and Storage policies decide). SYNTHETIC bytes only — never a recording. Everything uploaded is removed.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { contentHmac, decryptEvidence, encryptEvidence, evidencePath, newEvidenceKeyPair, unwrapKey, uploadChunks, wrapKey, type EvidenceStore } from '../../../packages/core/src/evidence.ts';

const envFile = join(dirname(fileURLToPath(import.meta.url)), '..', '.env.local');
const env: Record<string, string> = existsSync(envFile)
  ? Object.fromEntries(readFileSync(envFile, 'utf8').split('\n').filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]))
  : {};
const ready = Boolean(env.SUPABASE_URL && env.SUPABASE_PUBLISHABLE_KEY && env.DEMO_USER_PASSWORD);
const BUCKET = 'sos-evidence';
type Who = 'owner' | 'contact1' | 'empty';
const cl = {} as Record<Who, SupabaseClient>, uid = {} as Record<Who, string>;
const keys = { owner: newEvidenceKeyPair(), contact1: newEvidenceKeyPair() };
const ID = randomUUID();
const data = (() => { const b = new Uint8Array(2_500_000); for (let i = 0; i < b.length; i++) b[i] = (i * 131 + 17) & 255; return b; })(); // synthetic
const ev = encryptEvidence(ID, data, 1 << 20);

const store = (c: SupabaseClient): EvidenceStore => ({
  async list(prefix) { const { data: l, error } = await c.storage.from(BUCKET).list(prefix); if (error) throw error; return (l ?? []).map((o) => o.name); },
  async put(path, bytes) { const { error } = await c.storage.from(BUCKET).upload(path, bytes, { contentType: 'application/octet-stream', upsert: false }); if (error) throw error; },
});
async function download(c: SupabaseClient, who: Who) {
  const { data: o, error } = await c.rpc('evidence_open', { p_id: ID });
  if (error) throw error;
  const chunks: Uint8Array[] = [];
  for (let i = 0; i < o.chunkCount; i++) {
    const { data: blob, error: e } = await c.storage.from(BUCKET).download(evidencePath(o.owner, ID, i));
    if (e) throw e;
    chunks.push(new Uint8Array(await blob!.arrayBuffer()));
  }
  return decryptEvidence(ID, unwrapKey(o.wrap, keys[who as 'owner' | 'contact1'].secret), chunks, o.manifest);
}

describe.skipIf(!ready)('LIVE staging: encrypted evidence storage (synthetic data)', () => {
  beforeAll(async () => {
    for (const w of ['owner', 'contact1', 'empty'] as Who[]) {
      cl[w] = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
      const { data: s, error } = await cl[w].auth.signInWithPassword({ email: `demo.${w}@mother001.test`, password: env.DEMO_USER_PASSWORD });
      if (error) throw new Error(`${w}: ${error.message}`);
      uid[w] = s.user!.id;
    }
    for (const w of ['owner', 'contact1'] as const) {
      // register, or rotate on a later run (apps may change their key, never the owner column)
      let { error } = await cl[w].from('evidence_keys').insert({ public_key: keys[w].public, key_id: keys[w].keyId });
      if (error?.code === '23505') ({ error } = await cl[w].from('evidence_keys').update({ public_key: keys[w].public, key_id: keys[w].keyId, updated_at: new Date().toISOString() }).eq('user_id', uid[w]));
      expect(error).toBeNull();
    }
  }, 60_000);

  afterAll(async () => {
    if (!ready || !cl.owner) return;
    await cl.owner.storage.from(BUCKET).remove(ev.chunks.map((_, i) => evidencePath(uid.owner, ID, i)));
    await cl.owner.from('evidence_items').update({ status: 'deleted', deleted_at: new Date().toISOString() }).eq('id', ID);
    for (const w of Object.keys(cl) as Who[]) await cl[w].auth.signOut();
  });

  it('the bucket is not public: no anonymous or public URL access', async () => {
    const anon = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
    expect((await anon.storage.from(BUCKET).list(uid.owner)).data ?? []).toHaveLength(0);
    const url = anon.storage.from(BUCKET).getPublicUrl(`${uid.owner}/${ID}/c000001`).data.publicUrl;
    expect((await fetch(url)).status).toBeGreaterThanOrEqual(400);
  });

  it('upload is encrypted on the device, interrupted, then resumed without re-sending chunks', async () => {
    const { error } = await cl.owner.from('evidence_items').insert({ id: ID, kind: 'audio', size_bytes: ev.size, chunk_size: ev.chunkSize, chunk_count: ev.chunks.length,
      manifest_sha256: ev.manifest, content_hmac: contentHmac(keys.owner.secret, data), key_id: keys.owner.keyId });
    expect(error).toBeNull();
    let puts = 0;
    const real = store(cl.owner);
    const flaky: EvidenceStore = { list: real.list, put: async (p, b) => { if (++puts > 1) throw new Error('network lost (simulated)'); await real.put(p, b); } };
    await expect(uploadChunks(flaky, uid.owner, ID, ev.chunks, { sleep: async () => {} })).rejects.toMatchObject({ uploadedSoFar: 1 });
    const progress: number[] = [];
    expect(await uploadChunks(real, uid.owner, ID, ev.chunks, { onProgress: (d) => progress.push(d) })).toEqual({ uploaded: 2, skipped: 1, total: 3 });
    expect(progress).toEqual([1, 2, 3]);
    const own = wrapKey(ev.dek, keys.owner.public, keys.owner.keyId);
    expect((await cl.owner.from('evidence_key_wraps').insert({ evidence_id: ID, recipient_id: uid.owner, eph_public: own.eph, wrapped_key: own.key, key_id: own.keyId })).error).toBeNull();
    expect((await cl.owner.from('evidence_items').update({ chunks_uploaded: 3, status: 'complete', completed_at: new Date().toISOString() }).eq('id', ID)).error).toBeNull();
  }, 120_000);

  it('the same file again is refused (dedupe); a chunk cannot be overwritten; plain files are refused', async () => {
    const dup = await cl.owner.from('evidence_items').insert({ id: randomUUID(), kind: 'audio', size_bytes: ev.size, chunk_size: ev.chunkSize, chunk_count: 3, manifest_sha256: ev.manifest, content_hmac: contentHmac(keys.owner.secret, data), key_id: keys.owner.keyId });
    expect(dup.error?.code).toBe('23505');
    expect((await cl.owner.storage.from(BUCKET).upload(evidencePath(uid.owner, ID, 0), new Uint8Array([1, 2, 3]), { contentType: 'application/octet-stream', upsert: true })).error).not.toBeNull();
    expect((await cl.owner.storage.from(BUCKET).upload(`${uid.owner}/${randomUUID()}/c000001`, new Uint8Array([1]), { contentType: 'text/plain' })).error).not.toBeNull();
  });

  it('she downloads and decrypts it; the server only ever held ciphertext', async () => {
    expect(await download(cl.owner, 'owner')).toEqual(data);
    const { data: raw } = await cl.owner.storage.from(BUCKET).download(evidencePath(uid.owner, ID, 0));
    const bytes = new Uint8Array(await raw!.arrayBuffer());
    expect(Buffer.from(bytes).includes(Buffer.from(data.subarray(0, 32)))).toBe(false);
  }, 60_000);

  it('her contact cannot read it until she shares; after she revokes, access ends', async () => {
    await expect(download(cl.contact1, 'contact1')).rejects.toBeTruthy();
    const { data: k } = await cl.owner.from('evidence_keys').select('public_key, key_id').eq('user_id', uid.contact1).single();
    expect(k!.public_key).toBe(keys.contact1.public); // she can read her ACTIVE contact's public key
    const w = wrapKey(ev.dek, k!.public_key, k!.key_id);
    const share = await cl.owner.from('evidence_key_wraps').insert({ evidence_id: ID, recipient_id: uid.contact1, eph_public: w.eph, wrapped_key: w.key, key_id: w.keyId, expires_at: new Date(Date.now() + 3_600_000).toISOString() });
    expect(share.error).toBeNull();
    expect(await download(cl.contact1, 'contact1')).toEqual(data);
    expect((await cl.owner.from('evidence_key_wraps').update({ revoked_at: new Date().toISOString() }).eq('evidence_id', ID).eq('recipient_id', uid.contact1)).error).toBeNull();
    await expect(download(cl.contact1, 'contact1')).rejects.toBeTruthy();
    expect((await cl.contact1.storage.from(BUCKET).createSignedUrl(evidencePath(uid.owner, ID, 0), 60)).error).not.toBeNull();
  }, 90_000);

  it('a stranger gets nothing: no row, no object, no signed URL, no key', async () => {
    expect((await cl.empty.from('evidence_items').select('id').eq('id', ID)).data).toHaveLength(0);
    expect((await cl.empty.storage.from(BUCKET).list(`${uid.owner}/${ID}`)).data ?? []).toHaveLength(0);
    expect((await cl.empty.storage.from(BUCKET).createSignedUrl(evidencePath(uid.owner, ID, 0), 60)).error).not.toBeNull();
    expect((await cl.empty.from('evidence_keys').select('user_id').eq('user_id', uid.owner)).data).toHaveLength(0);
    expect((await cl.empty.rpc('evidence_open', { p_id: ID })).error).not.toBeNull();
  });

  it('every step is in her audit trail', async () => {
    const { data: log } = await cl.owner.from('evidence_access_log').select('action').eq('evidence_id', ID).order('id');
    const actions = (log ?? []).map((x) => x.action);
    for (const a of ['upload_started', 'upload_completed', 'download', 'share', 'revoke']) expect(actions).toContain(a);
    expect((await cl.owner.from('evidence_access_log').insert({ evidence_id: ID, action: 'download' })).error).not.toBeNull();
  });
  it('a revoked share cannot be renewed (the phone says so); delete as the phone does it: chunks by name, then the row', async () => {
    const { data: k } = await cl.owner.from('evidence_keys').select('public_key, key_id').eq('user_id', uid.contact1).single();
    const w = wrapKey(ev.dek, k!.public_key, k!.key_id);
    const again = await cl.owner.from('evidence_key_wraps').insert({ evidence_id: ID, recipient_id: uid.contact1, eph_public: w.eph, wrapped_key: w.key, key_id: w.keyId, expires_at: new Date(Date.now() + 3_600_000).toISOString() });
    expect(again.error?.code).toBe('23505'); // HTTP 409 to the app
    // chunks first: Storage removes only objects she can still read, and a "deleted" row hides them from her too
    const { data: gone, error } = await cl.owner.storage.from(BUCKET).remove(ev.chunks.map((_, i) => evidencePath(uid.owner, ID, i)));
    expect(error).toBeNull();
    expect(gone).toHaveLength(ev.chunks.length); // every chunk really removed
    expect((await cl.owner.from('evidence_items').update({ status: 'deleted', deleted_at: new Date().toISOString() }).eq('id', ID)).error).toBeNull();
    expect((await cl.owner.rpc('evidence_open', { p_id: ID })).error).not.toBeNull();
    const { data: log } = await cl.owner.from('evidence_items').select('status').eq('id', ID);
    expect(log?.[0]?.status).toBe('deleted'); // the row stays for the audit trail
  }, 60_000);
});
