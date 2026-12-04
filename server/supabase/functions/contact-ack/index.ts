// Edge Function `contact-ack`: a trusted contact answers from the tracking page —
//   "I am on my way" · "I am contacting emergency services" · "I cannot help" · "I need more information".
// Only the first two stop escalation (public.contact_respond decides). Authorisation = holding an unexpired
// link made for that incident. The phone sees the answer through Realtime / its next sync and feeds an ACK
// event (origin 'contact') into the coordinator; the coordinator, not this function, stops the ladder.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { RESPONSES, clientIp, cors, json, safeLog, sha256Hex, validToken, type ContactResponse } from '../_shared/logic.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors() });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const body = await req.json().catch(() => null) as { token?: unknown; response?: unknown; note?: unknown } | null;
  if (!validToken(body?.token) || !RESPONSES.includes(body?.response as ContactResponse)) return json({ error: 'token and a valid response are required' }, 400);
  const hash = await sha256Hex(body!.token as string);
  for (const [key, max, win] of [[`ack:ip:${clientIp(req.headers)}`, 20, 60], [`ack:tok:${hash.slice(0, 16)}`, 12, 3600]] as const) {
    const { data: ok } = await admin.rpc('rate_limit_hit', { p_key: key, p_max: max, p_window_seconds: win });
    if (ok === false) return json({ error: 'rate limited' }, 429, { 'Retry-After': '60' });
  }
  const note = typeof body!.note === 'string' ? body!.note.slice(0, 280) : null;
  const { data, error } = await admin.rpc('contact_respond', { p_token_hash: hash, p_response: body!.response, p_note: note });
  if (error) {
    safeLog('contact-ack', 'refused', { code: error.code ?? null });
    return json({ error: error.code === '42501' ? 'link invalid or expired' : 'could not record the response' }, error.code === '42501' ? 403 : 400);
  }
  safeLog('contact-ack', 'recorded', { response: String(body!.response) });
  return json(data);
});
