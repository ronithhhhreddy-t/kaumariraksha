// Edge Function `relay-inbox`: a phone that carried someone's offline SOS over Bluetooth posts the packet here,
// unchanged, as soon as it has internet. Anyone may post (relays need no account): the packet only counts if
// its Ed25519 signature matches the ORIGIN device's REGISTERED key (register_relay_key), it is not expired, not a
// replay, and it decrypts with the server's inbox secret. The relaying phone never learns what is inside.
// Then relay_ingest creates / updates that device's incident (source "ble_relay"); her contacts see it as usual.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { openSosPacket, RELAY_MAX_BYTES } from '../_shared/relay-open.ts';
import { clientIp, cors, json, safeLog } from '../_shared/logic.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors() });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const secret = Deno.env.get('RELAY_INBOX_SECRET');
  if (!secret) return json({ error: 'not configured' }, 503);
  const { data: ok } = await admin.rpc('rate_limit_hit', { p_key: `relay:ip:${clientIp(req.headers)}`, p_max: 120, p_window_seconds: 600 });
  if (ok === false) return json({ error: 'rate limited' }, 429, { 'Retry-After': '60' });
  const raw = await req.text();
  if (raw.length > RELAY_MAX_BYTES * 2) return json({ error: 'too big' }, 413);
  let packet: { o?: string; id?: string };
  try { packet = JSON.parse(raw); } catch { return json({ error: 'invalid JSON' }, 400); }
  const { data: key } = await admin.rpc('relay_key_for', { p_device: String(packet?.o ?? '') }).then((r) => r, () => ({ data: null }));
  const opened = openSosPacket(packet, { inboxSecret: secret, registeredPublicKey: () => (typeof key === 'string' ? key : null), seen: () => false, now: Date.now() });
  if (!opened.ok) { safeLog('relay-inbox', 'refused', { reason: opened.reason }); return json({ ok: false, reason: opened.reason }, opened.reason === 'unknown_device' || opened.reason === 'bad_signature' ? 403 : 400); }
  const { data, error } = await admin.rpc('relay_ingest', { p_packet_id: opened.packetId, p_device: opened.originId, p_hops: opened.hops, p_sos: opened.sos });
  if (error) { safeLog('relay-inbox', 'ingest_failed', { code: error.code ?? null }); return json({ ok: false, reason: 'not stored' }, error.code === '42501' ? 403 : 500); }
  const r = data as { duplicate?: boolean; created?: boolean; demo?: boolean };
  safeLog('relay-inbox', r.duplicate ? 'duplicate' : 'stored', { hops: opened.hops, created: Boolean(r.created), demo: Boolean(r.demo) });
  return json({ ok: true, duplicate: Boolean(r.duplicate) }); // the relay learns nothing about the SOS itself
});
