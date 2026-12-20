// SOS audio → support team (admin portal), only when she turned "Send SOS audio to the support team" on.
// Every 15-second clip is already encrypted in her vault; here it is encrypted again with a fresh key that only the
// server's evidence function can open, and sent with this phone's device credential. Staff hear it only with the
// responder role, two-step sign-in and a written reason, and every play is logged (server/supabase/functions/evidence).
// A clip that cannot be sent stays on the phone and is tried again; "sent" is recorded only after the server says so.
import { File } from 'expo-file-system';
import { crypto as C, encryptEvidence, wrapKey } from '@mother/core';
import { getState, update } from '../state/store';
import { backendBase, backendHeaders, extra } from './backend';
import { deviceToken } from './sync';
import { log } from './log';

export interface Clip { id: string; incidentId: string; at: number; bytes?: Uint8Array; sha256: string }
let keyFor: (() => Promise<Uint8Array>) | null = null;
/** the engine owns the vault key */
export const setEvidenceKeySource = (f: () => Promise<Uint8Array>) => { keyFor = f; };

export const evidenceUploadReady = () => Boolean(backendBase() && extra.evidencePublicKey);
/** Clips of one SOS: how many are in the vault and how many the server confirmed. */
export function evidenceStatus(incidentId: string): { saved: number; sent: number; on: boolean } {
  const s = getState();
  const mine = s.vault.filter((v) => v.incidentId === incidentId && v.kind === 'recording');
  return { saved: mine.length, sent: mine.filter((v) => v.sentAt).length, on: s.settings.shareEvidence && evidenceUploadReady() };
}

export async function uploadEvidenceChunk(clip: Clip): Promise<void> {
  if (!getState().settings.shareEvidence || !evidenceUploadReady()) return;
  update((s) => ({ evidenceQueue: [...s.evidenceQueue.filter((q) => q !== clip.id), clip.id].slice(-400) }), { now: true });
  await flushEvidence();
}

const b64url = (s: string) => C.b64.from(new TextEncoder().encode(s)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
let running = false;
let again = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let wait = 5_000;

/** The network is back: forget the back-off. Call after the SOS itself was sent, because clips need it on the server. */
export const flushEvidenceNow = () => { wait = 5_000; return flushEvidence(); };

/** Send every waiting clip, oldest first. Stops at the first network failure and tries again later. */
export async function flushEvidence(): Promise<void> {
  if (running) { again = true; return; }
  if (!getState().settings.shareEvidence || !evidenceUploadReady() || !keyFor) return;
  running = true;
  let failed = false;
  try {
    do {
      again = false;
      for (const id of [...getState().evidenceQueue]) {
        const r = await sendOne(id).catch((e) => { log.warn('evidence', 'clip not sent', e); return 'retry' as const; });
        if (r === 'retry') { failed = true; break; }
        update((s) => ({
          evidenceQueue: s.evidenceQueue.filter((q) => q !== id),
          vault: r === 'sent' ? s.vault.map((v) => (v.id === id ? { ...v, sentAt: Date.now() } : v)) : s.vault,
        }), { now: true });
        wait = 5_000;
      }
    } while (again && !failed);
  } finally { running = false; }
  if (timer) { clearTimeout(timer); timer = null; }
  if (failed) { timer = setTimeout(() => { timer = null; void flushEvidence(); }, wait); wait = Math.min(wait * 2, 5 * 60_000); }
}

async function sendOne(id: string): Promise<'sent' | 'drop' | 'retry'> {
  const item = getState().vault.find((v) => v.id === id);
  if (!item?.file || !item.enc || !item.incidentId) return 'drop';
  const f = new File(item.file);
  if (!f.exists) return 'drop';
  const plain = C.decryptBytes(await keyFor!(), item.enc.iv, f.bytesSync());
  const sealed = encryptEvidence(id, plain, Math.max(plain.length, 1));
  const wrap = wrapKey(sealed.dek, extra.evidencePublicKey!, 'srv1');
  const meta = { id, incidentId: item.incidentId, at: item.createdAt, size: plain.length, sha256: item.sha256, manifest: sealed.manifest, eph: wrap.eph, key: wrap.key, mime: 'audio/mp4' };
  const ctl = new AbortController();
  const tm = setTimeout(() => ctl.abort(), 30_000);
  try {
    const body = sealed.chunks[0];
    const res = await fetch(`${backendBase()}/functions/v1/evidence`, {
      method: 'POST', signal: ctl.signal,
      headers: { ...backendHeaders(false), 'Content-Type': 'application/octet-stream', 'x-mother-device': await deviceToken(), 'x-mother-meta': b64url(JSON.stringify(meta)) },
      body: body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) as ArrayBuffer,
    });
    log.trace('evidence', `clip ${res.ok ? 'stored' : `refused ${res.status}`}`);
    if (res.ok) return 'sent';
    // 404: the SOS itself has not reached the server yet. 4xx otherwise: it will never be accepted.
    return res.status === 404 || res.status === 429 || res.status >= 500 ? 'retry' : 'drop';
  } finally { clearTimeout(tm); }
}
