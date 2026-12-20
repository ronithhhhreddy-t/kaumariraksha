// Edge Function `sos`: the phone (or the Apple Watch when the phone is gone) syncs an SOS here.
// v4 rewrite — the v3 version upserted any incident id with the service-role key and no caller check (anyone
// could overwrite any incident). Now:
//   1. size limit, JSON validation, rate limits per IP and per device (public.rate_limit_hit)
//   2. device credential "<id>.<secret>" checked inside public.sos_ingest(): only the device that created an
//      incident can change it; an optional signed-in user (Authorization: Bearer <user JWT>) links it to her account
//   3. on the first sync, one unguessable tracking link per contact (only the SHA-256 is stored), returned ONCE
//   4. server SMS (Twilio or a DLT-registered gateway, _shared/messaging.ts) only when configured AND the incident is
//      not a demo; claimed once per SOS + recipient (message_deliveries), recorded as "accepted_by_provider" —
//      "delivered" only when the provider's receipt arrives at `sms-status`
// Logs carry safe metadata only (no names, numbers, coordinates or tokens).
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { sendSms, smsProvider } from '../_shared/messaging.ts';
import { claimDelivery, finishDelivery } from '../_shared/deliveries.ts';
import { waConfig, waSend } from '../_shared/whatsapp.ts';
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

// What the phone shows for each server SMS. Only a provider receipt is "delivered".
const DETAIL: Record<string, string> = {
  accepted_by_provider: 'accepted by the SMS provider — delivery not yet confirmed', delivered: 'delivered (provider receipt)',
  submitted: 'sent to the provider, no answer yet', queued_server: 'provider busy — the phone keeps its own SMS fallback',
  failed: 'not sent', unavailable: 'no server SMS for this number — the phone keeps its own SMS fallback',
};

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
      const provider = smsProvider((k) => Deno.env.get(k));
      const claim = await claimDelivery(admin, { channel: 'sms', purpose: 'emergency', scope: res.incidentId, to: c.phone, provider: provider?.name ?? 'none', userId, incidentId: res.incidentId });
      if (!claim) { sms.push({ name: c.name, status: 'duplicate', detail: 'already handled for this SOS' }); continue; }
      const out = await sendSms(provider, c.phone, serverSmsText(String((raw as { name?: string }).name ?? ''), link, false));
      const state = await finishDelivery(admin, claim, out);
      const detail = DETAIL[state] + (out.error ? ` (${out.error})` : '');
      sms.push({ name: c.name, status: state, detail });
      await admin.from('escalation_records').insert({ incident_id: res.incidentId, step: i, target_kind: 'contact', channel: 'server_sms', status: state, provider_ref: out.ref ?? null, detail, client_ref: `server-sms-${i}` });
    }
  }

  // WhatsApp (Cloud API, approved template): only contacts of a signed-in woman who opted in themselves. Never demo.
  const whatsapp: { name: string; status: string; detail: string }[] = [];
  const wa = waConfig((k) => Deno.env.get(k));
  if (res.created && !res.demo && wa && userId) {
    const { data: opted } = await admin.from('trusted_contacts').select('id, phone_e164').eq('owner_id', userId).eq('status', 'active').not('whatsapp_opt_in_at', 'is', null);
    for (const [i, c] of (body.contacts ?? []).entries()) {
      const row = (opted ?? []).find((r) => r.phone_e164 === c.phone);
      const link = links[i]?.url;
      if (!row || !link || !c.phone) continue;
      const claim = await claimDelivery(admin, { channel: 'whatsapp', purpose: 'emergency', scope: res.incidentId, to: c.phone, provider: 'whatsapp', userId, incidentId: res.incidentId, contactId: row.id as string });
      if (!claim) continue;
      const lang = (['en', 'te', 'hi'] as const).find((l) => l === (raw as { lang?: string }).lang) ?? 'en';
      const out = await waSend(wa, { to: c.phone, purpose: 'emergency', lang, params: [String((raw as { name?: string }).name ?? '').slice(0, 60) || 'Your contact', link], optedIn: true });
      const state = await finishDelivery(admin, claim, out);
      const detail = (DETAIL[state] ?? state).replace('SMS provider', 'WhatsApp') + (out.error ? ` (${out.error})` : '');
      whatsapp.push({ name: c.name, status: state, detail });
      await admin.from('escalation_records').insert({ incident_id: res.incidentId, step: i, target_kind: 'contact', contact_id: row.id, channel: 'whatsapp', status: state, provider_ref: out.ref ?? null, detail, client_ref: `server-wa-${i}` });
    }
  }
  safeLog('sos', res.created ? 'created' : 'updated', { demo: res.demo, links: links.length, sms: sms.length, whatsapp: whatsapp.length, signedIn: Boolean(userId) });
  return json({ ok: true, id: res.incidentId, created: res.created, demo: res.demo, ackStatus: res.ackStatus, links, track: links[0]?.url ?? null, sms, whatsapp });
});
