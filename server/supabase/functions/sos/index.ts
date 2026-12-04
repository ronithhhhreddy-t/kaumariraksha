// Edge Function `sos`: the phone (or the Apple Watch when the phone is gone) syncs an SOS here.
// v4 rewrite — the v3 version upserted any incident id with the service-role key and no caller check (anyone
// could overwrite any incident). Now:
//   1. size limit, JSON validation, rate limits per IP and per device (public.rate_limit_hit)
//   2. device credential "<id>.<secret>" checked inside public.sos_ingest(): only the device that created an
//      incident can change it; an optional signed-in user (Authorization: Bearer <user JWT>) links it to her account
//   3. on the first sync, one unguessable tracking link per contact (only the SHA-256 is stored), returned ONCE
//   4. SMS through a DLT-registered provider only when configured AND the incident is not a demo; the result is
//      recorded as "sent" (provider accepted) — never "delivered" without a provider receipt
// Logs carry safe metadata only (no names, numbers, coordinates or tokens).
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { MAX_BODY_BYTES, cleanSosBody, clientIp, json, cors, parseDeviceToken, randomToken, safeLog, serverSmsText, sha256Hex, trackUrl } from '../_shared/logic.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const WEB = Deno.env.get('MOTHER_WEB_BASE') ?? 'http://127.0.0.1:5173/';
const LINK_TTL_MIN = Number(Deno.env.get('TRACK_LINK_TTL_MINUTES') ?? 720);

async function limited(key: string, max: number, windowS: number): Promise<boolean> {
  const { data, error } = await admin.rpc('rate_limit_hit', { p_key: key, p_max: max, p_window_seconds: windowS });
  return !error && data === false;
}

/** The signed-in user, if a real user JWT was sent (the publishable key alone is not a user). */
async function userIdFrom(req: Request): Promise<string | null> {
  const auth = req.headers.get('Authorization') ?? '';
  const jwt = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (jwt.split('.').length !== 3) return null;
  const { data } = await admin.auth.getUser(jwt);
  return data?.user?.id ?? null;
}

async function sendServerSms(to: string, text: string): Promise<{ ok: boolean; ref?: string; detail: string }> {
  const url = Deno.env.get('SMS_PROVIDER_URL');
  const key = Deno.env.get('SMS_PROVIDER_KEY');
  const template = Deno.env.get('SMS_DLT_TEMPLATE_ID');
  if (!url || !key || !template) return { ok: false, detail: 'no DLT-registered SMS provider configured' };
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ to, text, sender: Deno.env.get('SMS_SENDER_ID'), template_id: template }), signal: AbortSignal.timeout(8000) });
    const body = await res.json().catch(() => ({}));
    return { ok: res.ok, ref: String(body?.id ?? body?.request_id ?? '').slice(0, 120) || undefined, detail: res.ok ? 'accepted by provider (delivery not yet confirmed)' : `provider error ${res.status}` };
  } catch { return { ok: false, detail: 'provider unreachable' }; }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors() });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const len = Number(req.headers.get('content-length') ?? 0);
  if (len > MAX_BODY_BYTES) return json({ error: 'body too large' }, 413);
  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) return json({ error: 'body too large' }, 413);
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return json({ error: 'invalid JSON' }, 400); }
  const body = cleanSosBody(raw);
  if (typeof body === 'string') return json({ error: body }, 400);
  const device = parseDeviceToken(body.deviceToken)!;

  const ip = clientIp(req.headers);
  if (await limited(`sos:ip:${ip}`, 60, 60)) return json({ error: 'rate limited' }, 429, { 'Retry-After': '60' });
  if (await limited(`sos:dev:${device.id}`, 120, 60)) return json({ error: 'rate limited' }, 429, { 'Retry-After': '30' });

  const userId = await userIdFrom(req);
  const { data: r, error } = await admin.rpc('sos_ingest', { p: { ...body, userId } });
  if (error) {
    const forbidden = /not authorised|another device/.test(error.message);
    safeLog('sos', 'ingest_refused', { code: error.code ?? null, forbidden });
    return json({ error: forbidden ? 'forbidden' : 'could not store the SOS' }, forbidden ? 403 : 400);
  }
  const res = r as { incidentId: string; created: boolean; demo: boolean; ackStatus: string };

  // Tracking links: created once, on the first sync. The phone keeps them; the server only has hashes.
  const links: { name: string; url: string }[] = [];
  if (res.created && body.wantLinks) {
    const targets = (body.contacts?.length ? body.contacts : [{ name: 'Trusted contact' }]).slice(0, 5);
    for (const c of targets) {
      const token = randomToken();
      const { error: e } = await admin.rpc('tracking_link_create', { p_incident: res.incidentId, p_token_hash: await sha256Hex(token), p_contact: null, p_contact_name: c.name, p_ttl_minutes: LINK_TTL_MIN });
      if (!e) links.push({ name: c.name, url: trackUrl(WEB, token) });
    }
  }

  // Server SMS: never for a demo incident, never without a DLT-registered provider.
  const sms: { name: string; status: string; detail: string }[] = [];
  if (res.created) {
    for (const [i, c] of (body.contacts ?? []).entries()) {
      const link = links[i]?.url;
      if (res.demo) { sms.push({ name: c.name, status: 'simulated', detail: 'demo: no SMS sent' }); continue; }
      if (!c.phone || !link) { sms.push({ name: c.name, status: 'prepared', detail: 'no phone number or link for the server to use' }); continue; }
      const out = await sendServerSms(c.phone, serverSmsText(String((raw as { name?: string }).name ?? ''), link, false));
      sms.push({ name: c.name, status: out.ok ? 'sent' : 'failed', detail: out.detail });
      await admin.from('escalation_records').insert({ incident_id: res.incidentId, step: i, target_kind: 'contact', channel: 'server_sms', status: out.ok ? 'sent' : 'failed', provider_ref: out.ref ?? null, detail: out.detail, client_ref: `server-sms-${i}` });
    }
  }
  safeLog('sos', res.created ? 'created' : 'updated', { demo: res.demo, links: links.length, sms: sms.length, signedIn: Boolean(userId) });
  return json({ ok: true, id: res.incidentId, created: res.created, demo: res.demo, ackStatus: res.ackStatus, links, track: links[0]?.url ?? null, sms });
});
