// Edge Function `sms-status`: Twilio's status callback (StatusCallback on every message we send).
// Deployed with verify_jwt = false (Twilio cannot send a Supabase JWT); instead every request must carry a valid
// X-Twilio-Signature for our exact public URL, made with our auth token. Duplicate and out-of-order callbacks
// are harmless (public.record_delivery_status). Twilio retries on non-2xx, so unknown messages still get 200.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { mapTwilioStatus, verifyTwilio } from '../_shared/messaging.ts';
import { json, safeLog } from '../_shared/logic.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const token = Deno.env.get('TWILIO_AUTH_TOKEN');
  const url = Deno.env.get('SMS_STATUS_CALLBACK_URL'); // the exact URL Twilio signed (proxies change req.url)
  if (!token || !url) return json({ error: 'not configured' }, 503);
  const raw = await req.text();
  if (raw.length > 8_000) return json({ error: 'body too large' }, 413);
  const params = Object.fromEntries(new URLSearchParams(raw));
  if (!(await verifyTwilio(token, url, params, req.headers.get('x-twilio-signature')))) {
    safeLog('sms-status', 'bad_signature');
    return json({ error: 'invalid signature' }, 403);
  }
  if (params.AccountSid !== Deno.env.get('TWILIO_ACCOUNT_SID')) return json({ error: 'wrong account' }, 403);
  const ref = params.MessageSid ?? params.SmsSid;
  if (!ref) return json({ error: 'MessageSid missing' }, 400);
  const state = mapTwilioStatus(params.MessageStatus ?? params.SmsStatus);
  const { data, error } = await admin.rpc('record_delivery_status', {
    p_provider: 'twilio', p_ref: ref, p_state: state, p_provider_status: params.MessageStatus ?? null,
    p_error: params.ErrorCode ?? null, p_event_id: `${params.MessageStatus ?? ''}:${params.ErrorCode ?? ''}:${params.RawDlrDoneDate ?? ''}`,
  });
  if (error) { safeLog('sms-status', 'record_failed', { code: error.code ?? null }); return json({ error: 'could not record' }, 500); } // Twilio retries
  safeLog('sms-status', 'recorded', { state, duplicate: Boolean((data as { duplicate?: boolean })?.duplicate) });
  return json({ ok: true });
});
