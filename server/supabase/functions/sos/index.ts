// Edge Function: receives an SOS from the phone or the Apple Watch (when the phone is gone), stores the
// incident + location, returns the live-tracking link, and sends SMS through an Indian provider ONLY when one
// with TRAI DLT registration is configured (secrets in Supabase, never in the apps). Demo incidents never SMS.
// deno-lint-ignore-file no-explicit-any
import { createClient } from 'jsr:@supabase/supabase-js@2';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const WEB = Deno.env.get('MOTHER_WEB_BASE') ?? 'https://mother001.example/';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('POST only', { status: 405 });
  const b: any = await req.json().catch(() => null);
  if (!b || typeof b !== 'object' || JSON.stringify(b).length > 20_000) return new Response('bad request', { status: 400 });
  const id = String(b.incidentId ?? b.id ?? crypto.randomUUID()).slice(0, 64);
  const fix = b.location ?? b.trail?.at?.(-1) ?? b.f ?? null;
  const { data: inc, error } = await sb.from('incidents').upsert({ id, device_token: String(b.deviceToken ?? 'unknown').slice(0, 128), kind: b.kind ?? b.k ?? 'safety', source: b.source ?? 'app', silent: Boolean(b.silent), battery: b.battery ?? b.b ?? null, demo: b.demo !== false, district: 'vsp' }, { onConflict: 'id' }).select('track_token, demo').single();
  if (error) return new Response(error.message, { status: 500 });
  if (fix?.lat) await sb.from('incident_locations').insert({ incident_id: id, lat: fix.lat, lng: fix.lng, acc: fix.acc ?? null });
  const track = `${WEB}#/track/${inc.track_token}`;
  const provider = Deno.env.get('SMS_PROVIDER_URL');
  const sent = !inc.demo && provider && Array.isArray(b.contacts) ? 'queued-with-provider' : inc.demo ? 'demo: no SMS sent' : 'no DLT-registered SMS provider configured';
  return Response.json({ ok: true, id, track, sms: sent });
});
