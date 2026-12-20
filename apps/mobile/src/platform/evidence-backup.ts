// Encrypted backup of an SOS recording to her account (Storage bucket "sos-evidence", migration 0014).
// She starts it herself from the vault. The recording is decrypted on this phone only to be re-encrypted in the
// upload format (packages/core/src/evidence.ts): a per-file key, authenticated 1 MiB chunks, the key wrapped for
// her own device key only. The server, its admins and the service role hold ciphertext they cannot open.
// Resumable: the evidence id and file key are derived from the recording, so after a failure or a restart the
// same chunks are produced and the ones already uploaded are skipped.
import * as SecureStore from 'expo-secure-store';
import { File } from 'expo-file-system';
import { crypto as C, newEvidenceKeyPair, encryptEvidence, decryptEvidence, deriveFileKey, evidenceIdFor, contentHmac, wrapKey, unwrapKey, evidencePath, uploadChunks, type EvidenceKeyPair, type EvidenceStore } from '@mother/core';
import { backendBase, extra } from './backend';
import { accessToken, currentSession } from './auth';
import { deviceKeyForEvidence } from '../sos/engine';
import { update, type VaultItem } from '../state/store';
import { log } from './log';

const KEY = 'mother.evidence.x25519.v1';
const BUCKET = 'sos-evidence';

async function headers(json = true) {
  const t = await accessToken();
  if (!t) throw new Error('Sign in to back up evidence');
  return { apikey: extra.supabaseKey!, Authorization: `Bearer ${t}`, ...(json ? { 'Content-Type': 'application/json' } : {}) };
}

/** Her evidence key pair: secret in the Keychain / Keystore only; the public half registered on her account. */
async function evidenceKey(): Promise<EvidenceKeyPair> {
  const raw = await SecureStore.getItemAsync(KEY);
  const kp: EvidenceKeyPair = raw ? JSON.parse(raw) : newEvidenceKeyPair();
  if (!raw) await SecureStore.setItemAsync(KEY, JSON.stringify(kp), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  const h = await headers();
  const ins = await fetch(`${backendBase()}/rest/v1/evidence_keys`, { method: 'POST', headers: { ...h, Prefer: 'return=minimal' }, body: JSON.stringify({ public_key: kp.public, key_id: kp.keyId }) });
  if (ins.status === 409) { // already registered: make sure the server has THIS device's key
    await fetch(`${backendBase()}/rest/v1/evidence_keys?user_id=eq.${currentSession()!.user.id}`, { method: 'PATCH', headers: { ...h, Prefer: 'return=minimal' }, body: JSON.stringify({ public_key: kp.public, key_id: kp.keyId, updated_at: new Date().toISOString() }) });
  } else if (!ins.ok) throw new Error(`could not register the evidence key (${ins.status})`);
  return kp;
}

const store: EvidenceStore = {
  async list(prefix) {
    const r = await fetch(`${backendBase()}/storage/v1/object/list/${BUCKET}`, { method: 'POST', headers: await headers(), body: JSON.stringify({ prefix, limit: 10_000 }) });
    if (!r.ok) throw new Error(`list ${r.status}`);
    return ((await r.json()) as { name: string }[]).map((o) => o.name);
  },
  async put(path, bytes) {
    const r = await fetch(`${backendBase()}/storage/v1/object/${BUCKET}/${path}`, { method: 'POST', headers: { ...(await headers(false)), 'Content-Type': 'application/octet-stream', 'x-upsert': 'false' }, body: bytes as unknown as BodyInit });
    if (!r.ok) throw new Error(`upload ${r.status}`);
  },
};

const setCloud = (id: string, cloud: VaultItem['cloud']) => update((s) => ({ vault: s.vault.map((v) => (v.id === id ? { ...v, cloud } : v)) }));

export async function backupRecording(item: VaultItem): Promise<void> {
  const me = currentSession()?.user.id;
  if (!me) throw new Error('Sign in to back up evidence');
  if (item.kind !== 'recording' || !item.file || !item.enc) throw new Error('Only SOS recordings can be backed up');
  const plain = C.decryptBytes(await deviceKeyForEvidence(), item.enc.iv, new File(item.file).bytesSync());
  const kp = await evidenceKey();
  const id = evidenceIdFor(me, item.sha256);
  const ev = encryptEvidence(id, plain, 1 << 20, deriveFileKey(kp.secret, item.sha256));
  setCloud(item.id, { id, state: 'uploading', done: 0, total: ev.chunks.length });
  try {
    const h = { ...(await headers()), Prefer: 'return=minimal' };
    const row = await fetch(`${backendBase()}/rest/v1/evidence_items`, { method: 'POST', headers: h, body: JSON.stringify({
      id, kind: 'audio', size_bytes: ev.size, chunk_size: ev.chunkSize, chunk_count: ev.chunks.length, manifest_sha256: ev.manifest,
      content_hmac: contentHmac(kp.secret, plain), key_id: kp.keyId, captured_at: new Date(item.createdAt).toISOString() }) });
    if (!row.ok && row.status !== 409) throw new Error(`could not create the evidence record (${row.status})`); // 409 = resuming
    await uploadChunks(store, me, id, ev.chunks, { onProgress: (done, total) => setCloud(item.id, { id, state: 'uploading', done, total }) });
    const w = wrapKey(ev.dek, kp.public, kp.keyId);
    const wr = await fetch(`${backendBase()}/rest/v1/evidence_key_wraps`, { method: 'POST', headers: h, body: JSON.stringify({ evidence_id: id, recipient_id: me, eph_public: w.eph, wrapped_key: w.key, key_id: w.keyId }) });
    if (!wr.ok && wr.status !== 409) throw new Error(`could not store the key (${wr.status})`);
    const done = await fetch(`${backendBase()}/rest/v1/evidence_items?id=eq.${id}&status=eq.uploading`, { method: 'PATCH', headers: h, body: JSON.stringify({ status: 'complete', chunks_uploaded: ev.chunks.length, completed_at: new Date().toISOString() }) });
    if (!done.ok) throw new Error(`could not finish the upload (${done.status})`);
    setCloud(item.id, { id, state: 'done', done: ev.chunks.length, total: ev.chunks.length });
  } catch (e) {
    log.warn('evidence', 'backup failed', (e as Error).message); // no content, no key material
    setCloud(item.id, { id, state: 'failed', done: 0, total: ev.chunks.length, error: (e as Error).message });
    throw e;
  }
}

/* ───────── after upload: status, integrity check, sharing, access history, delete (all through RLS) ───────── */
async function rest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(`${backendBase()}/rest/v1/${path}`, { ...init, headers: { ...(await headers()), Prefer: 'return=representation', ...(init.headers as object) } });
  if (!r.ok) throw new Error(`${r.status}`);
  return (r.status === 204 ? null : await r.json()) as T;
}
export interface CloudRow { id: string; status: 'uploading' | 'complete' | 'failed' | 'deleted'; size_bytes: number; chunk_count: number; chunks_uploaded: number; created_at: string; completed_at: string | null; manifest_sha256: string }
export interface Share { id: string; recipient_id: string; expires_at: string | null; revoked_at: string | null; created_at: string; name?: string }
export interface AccessEntry { action: string; at: string; detail: string | null; actor_id: string | null }
export interface Contact { userId: string; name: string; hasKey: boolean }

export const cloudRow = async (id: string) => (await rest<CloudRow[]>(`evidence_items?id=eq.${id}&select=id,status,size_bytes,chunk_count,chunks_uploaded,created_at,completed_at,manifest_sha256`))[0] ?? null;

/** Full check: opens it like a recipient would (logged as a download), fetches every chunk, checks the manifest,
 *  decrypts on this phone and compares the SHA-256 with the one taken when it was recorded. */
export async function verifyCloud(item: VaultItem): Promise<{ ok: boolean; why?: string }> {
  const me = currentSession()?.user.id; const id = item.cloud?.id;
  if (!me || !id) return { ok: false, why: 'not uploaded' };
  const o = await rest<{ chunkCount: number; manifest: string; status: string; wrap: { eph: string; key: string } }>('rpc/evidence_open', { method: 'POST', body: JSON.stringify({ p_id: id }) });
  if (o.status !== 'complete') return { ok: false, why: `server status ${o.status}` };
  const kp = await evidenceKey();
  const chunks: Uint8Array[] = [];
  for (let i = 0; i < o.chunkCount; i++) {
    const r = await fetch(`${backendBase()}/storage/v1/object/authenticated/${BUCKET}/${evidencePath(me, id, i)}`, { headers: await headers(false) });
    if (!r.ok) return { ok: false, why: `chunk ${i + 1} missing (${r.status})` };
    chunks.push(new Uint8Array(await r.arrayBuffer()));
  }
  try {
    const plain = decryptEvidence(id, unwrapKey(o.wrap, kp.secret), chunks, o.manifest);
    return C.sha256Hex(plain) === item.sha256 ? { ok: true } : { ok: false, why: 'content hash differs' };
  } catch { return { ok: false, why: 'manifest or decryption check failed' }; }
}

/** Her active trusted contacts who have an app account; only those with an evidence key can be shared with. */
export async function shareableContacts(): Promise<Contact[]> {
  const me = currentSession()?.user.id;
  const cs = await rest<{ name: string; contact_user_id: string | null }[]>(`trusted_contacts?owner_id=eq.${me}&status=eq.active&contact_user_id=not.is.null&select=name,contact_user_id`);
  const keys = cs.length ? await rest<{ user_id: string }[]>(`evidence_keys?user_id=in.(${cs.map((c) => c.contact_user_id).join(',')})&select=user_id`) : [];
  return cs.map((c) => ({ userId: c.contact_user_id!, name: c.name, hasKey: keys.some((k) => k.user_id === c.contact_user_id) }));
}

/** Wraps this file's key for the contact's public key; the server stores only the wrap, with an expiry (≤ 30 days). */
export async function shareCloud(item: VaultItem, contactId: string, hours: number): Promise<void> {
  const id = item.cloud!.id;
  const [k] = await rest<{ public_key: string; key_id: string }[]>(`evidence_keys?user_id=eq.${contactId}&select=public_key,key_id`);
  if (!k) throw new Error('This contact has not opened the app on a phone yet');
  const kp = await evidenceKey();
  const w = wrapKey(deriveFileKey(kp.secret, item.sha256), k.public_key, k.key_id);
  const until = new Date(Date.now() + Math.min(hours, 720) * 3600_000).toISOString();
  const r = await fetch(`${backendBase()}/rest/v1/evidence_key_wraps`, { method: 'POST', headers: { ...(await headers()), Prefer: 'return=minimal' },
    body: JSON.stringify({ evidence_id: id, recipient_id: contactId, eph_public: w.eph, wrapped_key: w.key, key_id: w.keyId, expires_at: until }) });
  // one share per contact per file, never deleted (audit): a revoked or expired share cannot be renewed
  if (r.status === 409) throw new Error('Already shared with this contact once. A share cannot be renewed after it ends.');
  if (!r.ok) throw new Error(`Could not share (${r.status})`);
}

export async function sharesOf(id: string): Promise<Share[]> {
  const me = currentSession()?.user.id;
  return rest<Share[]>(`evidence_key_wraps?evidence_id=eq.${id}&recipient_id=neq.${me}&select=id,recipient_id,expires_at,revoked_at,created_at&order=created_at.desc`);
}
export const revokeShare = (wrapId: string) => rest(`evidence_key_wraps?id=eq.${wrapId}&revoked_at=is.null`, { method: 'PATCH', body: JSON.stringify({ revoked_at: new Date().toISOString() }) });
export const accessLog = (id: string) => rest<AccessEntry[]>(`evidence_access_log?evidence_id=eq.${id}&select=action,at,detail,actor_id&order=at.desc&limit=50`);

/** Deletes the server copy: the encrypted chunks first (Storage removes only objects she can still read, so this must
 *  happen while the row is live), then the row becomes "deleted": access ends, the audit trail stays. The recording on
 *  this phone is not touched. */
export async function deleteCloud(item: VaultItem): Promise<void> {
  const me = currentSession()?.user.id; const id = item.cloud!.id;
  const row = await rest<{ chunk_count: number }[]>(`evidence_items?id=eq.${id}&select=chunk_count`);
  const names = Array.from({ length: row[0]?.chunk_count ?? 0 }, (_, i) => evidencePath(me!, id, i));
  if (names.length) {
    const r = await fetch(`${backendBase()}/storage/v1/object/${BUCKET}`, { method: 'DELETE', headers: await headers(), body: JSON.stringify({ prefixes: names }) });
    if (!r.ok) throw new Error(`Could not remove the encrypted parts (${r.status}). Nothing was changed; try again.`);
  }
  await rest(`evidence_items?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ status: 'deleted', deleted_at: new Date().toISOString() }) });
  update((s) => ({ vault: s.vault.map((v) => (v.id === item.id ? { ...v, cloud: undefined } : v)) }));
}

/** STAGING BUILDS ONLY: a vault "recording" of generated random bytes (2.5 MB → 3 chunks), so the backup, share and
 *  delete flow can be tested without recording anyone. Stored and encrypted exactly like a real SOS chunk. */
export const testRecordingsAllowed = () => Boolean(extra.quickLogin);
export async function addTestRecording(): Promise<void> {
  if (!testRecordingsAllowed()) throw new Error('Only in a staging build');
  const { File: F, Paths } = await import('expo-file-system');
  // synthetic, not secret: a time-seeded pattern (getRandomValues refuses > 64 KB at once), different every run
  const seed = Date.now() & 0xffff, bytes = new Uint8Array(2_621_440);
  for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 131 + seed + (i >> 12) * 7) & 255;
  const { iv, ct } = C.encryptBytes(await deviceKeyForEvidence(), bytes);
  const out = new F(Paths.document, `ev_test_${Date.now()}.enc`);
  out.write(ct);
  update((s) => ({ vault: [{ id: `v_test_${Date.now()}`, kind: 'recording', title: `TEST recording (generated) ${new Date().toLocaleTimeString('en-IN')}`, createdAt: Date.now(), sha256: C.sha256Hex(bytes), enc: { v: 1, iv, ct: '' }, file: out.uri }, ...s.vault] }), { now: true });
}
