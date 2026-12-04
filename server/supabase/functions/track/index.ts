// Edge Function `track`: the live-tracking page (web #/track/<token>) asks what a link may show.
// Token → SHA-256 → public.tracking_payload(): current location, last update, accuracy, movement history,
// status, contact responses, expiry. Expired, revoked or guessed tokens get the same small "not available"
// answer. Rate limited per IP; responses are no-store / noindex so nothing ends up in a search engine.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { clientIp, cors, json, safeLog, sha256Hex, validToken } from '../_shared/logic.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors() });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const { data: ok } = await admin.rpc('rate_limit_hit', { p_key: `track:ip:${clientIp(req.headers)}`, p_max: 120, p_window_seconds: 60 });
  if (ok === false) return json({ error: 'rate limited' }, 429, { 'Retry-After': '30' });
  const body = await req.json().catch(() => null) as { token?: unknown } | null;
  if (!validToken(body?.token)) return json({ ok: false, reason: 'invalid' }, 404);
  const { data, error } = await admin.rpc('tracking_payload', { p_token_hash: await sha256Hex(body!.token as string) });
  if (error) { safeLog('track', 'error', { code: error.code ?? null }); return json({ ok: false, reason: 'unavailable' }, 503); }
  const p = data as { ok: boolean; reason?: string };
  safeLog('track', p.ok ? 'view' : p.reason ?? 'invalid');
  return json(p, p.ok ? 200 : p.reason === 'expired' ? 410 : 404);
});
