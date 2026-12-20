// Edge Function `evidence`: SOS audio for the control room (migration 0019). Only clips from a phone whose owner switched
// on "Send SOS audio to the support team" ever arrive here.
//   PUT side   POST application/octet-stream, x-mother-device: "<id>.<secret>", x-mother-meta: base64url JSON
//              The body is ciphertext made on the phone for EVIDENCE_SECRET's public key. Stored as it came.
//   PLAY side  POST application/json { id, reason } with a staff sign-in. incident_audio_open() runs AS THAT PERSON:
//              responder role, district, two-step sign-in, written reason; it writes the audit row first. Only then is
//              the clip decrypted, its integrity checked, and the audio returned once with no-store.
// Nothing is logged but ids of the event kind and sizes.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { decryptEvidence, sha256Hex, unwrapKey } from '../_shared/evidence-open.ts';
import { clientIp, cors, json, MAX_CLIP_BYTES, parseClipMeta, safeLog } from '../_shared/logic.ts';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(URL_, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const SECRET = Deno.env.get('EVIDENCE_SECRET') ?? '';
const BUCKET = 'incident-audio';
const HEADERS = { ...cors(), 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-mother-device, x-mother-meta' };

async function limited(key: string, max: number): Promise<boolean> {
  const { data, error } = await admin.rpc('rate_limit_hit', { p_key: key, p_max: max, p_window_seconds: 60 });
  return !error && data === false;
}

async function receive(req: Request): Promise<Response> {
  const token = req.headers.get('x-mother-device') ?? '';
  const meta = parseClipMeta(req.headers.get('x-mother-meta'));
  if (!meta || !/^[0-9a-f-]{36}\.[A-Za-z0-9_-]{32,64}$/i.test(token)) return json({ error: 'bad request' }, 400);
  if (Number(req.headers.get('content-length') ?? 0) > MAX_CLIP_BYTES + 64) return json({ error: 'too big' }, 413);
  if (await limited(`evidence:dev:${token.slice(0, 36)}`, 120)) return json({ error: 'rate limited' }, 429, { 'Retry-After': '30' });
  const { data: state, error } = await admin.rpc('incident_audio_check', { p_device_token: token, p_incident: meta.incidentId, p_id: meta.id });
  if (error) { safeLog('evidence', 'refused', { code: error.code ?? null }); return json({ error: 'forbidden' }, error.code === '54000' ? 409 : 403); }
  if (state === 'unknown') return json({ error: 'SOS not received yet' }, 404);
  if (state === 'stored') return json({ ok: true, duplicate: true });
  const body = new Uint8Array(await req.arrayBuffer());
  if (body.length !== meta.size + 16) return json({ error: 'size does not match' }, 400); // ciphertext = audio + 16-byte GCM tag
  if (sha256Hex(sha256Hex(body)) !== meta.manifest) return json({ error: 'damaged in transit' }, 422);
  const up = await admin.storage.from(BUCKET).upload(`${meta.incidentId}/${meta.id}`, body, { contentType: 'application/octet-stream', upsert: true });
  if (up.error) { safeLog('evidence', 'storage_failed', {}); return json({ error: 'not stored' }, 503); }
  const add = await admin.rpc('incident_audio_add', { p: meta });
  if (add.error) { safeLog('evidence', 'row_failed', { code: add.error.code ?? null }); return json({ error: 'not stored' }, 503); }
  safeLog('evidence', 'stored', { bytes: body.length });
  await cleanUp().catch(() => {});
  return json({ ok: true });
}

/** Clips past their 90 days: the object first, then the row that points to it. */
async function cleanUp() {
  const { data } = await admin.rpc('incident_audio_expired', { p_limit: 50 });
  const rows = (data ?? []) as { id: string; incident_id: string }[];
  if (!rows.length) return;
  const { error } = await admin.storage.from(BUCKET).remove(rows.map((r) => `${r.incident_id}/${r.id}`));
  if (!error) await admin.from('incident_audio').delete().in('id', rows.map((r) => r.id));
}

async function play(req: Request): Promise<Response> {
  if (!SECRET) return json({ error: 'not configured' }, 503, HEADERS);
  const auth = req.headers.get('Authorization') ?? '';
  if (auth.split('.').length !== 3) return json({ error: 'sign in first' }, 401, HEADERS);
  const b = (await req.json().catch(() => null)) as { id?: unknown; reason?: unknown } | null;
  if (typeof b?.id !== 'string' || typeof b.reason !== 'string') return json({ error: 'bad request' }, 400, HEADERS);
  // as the caller, not as the service role: the database decides
  const asUser = createClient(URL_, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false }, global: { headers: { Authorization: auth } } });
  const { data: a, error } = await asUser.rpc('incident_audio_open', { p_id: b.id, p_reason: b.reason });
  if (error) { safeLog('evidence', 'play_refused', { code: error.code ?? null }); return json({ error: error.code === '22023' ? 'write a reason of at least 8 letters' : 'not allowed' }, error.code === '22023' ? 400 : 403, HEADERS); }
  const { data: row } = await admin.from('incident_audio').select('eph_public, wrapped_key').eq('id', a.id).single();
  const file = await admin.storage.from(BUCKET).download(`${a.incidentId}/${a.id}`);
  if (!row || file.error) return json({ error: 'clip is missing' }, 404, HEADERS);
  try {
    const key = unwrapKey({ eph: row.eph_public, key: row.wrapped_key }, SECRET);
    const audio = decryptEvidence(a.id, key, [new Uint8Array(await file.data.arrayBuffer())], a.manifest);
    if (sha256Hex(audio) !== a.sha256) throw new Error('hash');
    safeLog('evidence', 'played', { bytes: audio.length });
    return new Response(audio, { headers: { ...HEADERS, 'Content-Type': a.mime, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
  } catch { safeLog('evidence', 'open_failed', {}); return json({ error: 'the clip could not be opened' }, 422, HEADERS); }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: HEADERS });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (await limited(`evidence:ip:${clientIp(req.headers)}`, 240)) return json({ error: 'rate limited' }, 429, { 'Retry-After': '30' });
  return (req.headers.get('content-type') ?? '').startsWith('application/octet-stream') ? receive(req) : play(req);
});
