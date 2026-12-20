// Edge Function `whatsapp-webhook`: Meta's webhook for our WhatsApp Business number.
//   GET  — registration handshake (hub.verify_token must equal WHATSAPP_VERIFY_TOKEN; echoes hub.challenge)
//   POST — message status updates. Every POST must carry X-Hub-Signature-256 = HMAC-SHA256(app secret, raw body).
// Deployed with verify_jwt = false (Meta cannot send a Supabase JWT). Incoming chat messages are NOT read or
// stored — this number only sends alerts. Duplicate / out-of-order statuses are harmless (record_delivery_status).
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { parseWaStatuses, verifyWaSignature, waVerifyHandshake } from '../_shared/whatsapp.ts';
import { json, safeLog } from '../_shared/logic.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

Deno.serve(async (req) => {
  if (req.method === 'GET') {
    const challenge = waVerifyHandshake(new URL(req.url).searchParams, Deno.env.get('WHATSAPP_VERIFY_TOKEN'));
    return challenge ? new Response(challenge, { status: 200, headers: { 'Content-Type': 'text/plain' } }) : json({ error: 'forbidden' }, 403);
  }
  if (req.method !== 'POST') return json({ error: 'GET or POST only' }, 405);
  const secret = Deno.env.get('WHATSAPP_APP_SECRET');
  if (!secret) return json({ error: 'not configured' }, 503);
  const raw = await req.text();
  if (raw.length > 256_000) return json({ error: 'body too large' }, 413);
  if (!(await verifyWaSignature(secret, raw, req.headers.get('x-hub-signature-256')))) {
    safeLog('whatsapp-webhook', 'bad_signature');
    return json({ error: 'invalid signature' }, 403);
  }
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return json({ error: 'invalid JSON' }, 400); }
  let recorded = 0, duplicates = 0, unknown = 0;
  for (const s of parseWaStatuses(body)) {
    const { data, error } = await admin.rpc('record_delivery_status', { p_provider: 'whatsapp', p_ref: s.ref, p_state: s.state, p_provider_status: s.providerStatus, p_error: s.error, p_event_id: s.eventId });
    if (error) { safeLog('whatsapp-webhook', 'record_failed', { code: error.code ?? null }); return json({ error: 'could not record' }, 500); } // Meta retries
    const d = data as { ok?: boolean; duplicate?: boolean };
    if (!d?.ok) unknown++; else if (d.duplicate) duplicates++; else recorded++;
  }
  safeLog('whatsapp-webhook', 'statuses', { recorded, duplicates, unknown });
  return json({ ok: true });
});
