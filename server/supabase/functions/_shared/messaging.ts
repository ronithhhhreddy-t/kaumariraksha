// Server-side message delivery (Edge Functions only — provider credentials never reach an app).
// One vocabulary for every channel; SMS through Twilio's REST API (plain fetch, no SDK) or a DLT-registered Indian
// gateway; WhatsApp in ./whatsapp.ts. `fetch` is injectable so tests use a fake HTTP server, never a real provider.
// Honesty rules: "accepted_by_provider" is NOT "delivered"; only a provider delivery receipt makes "delivered".
import { sha256Hex } from './logic.ts';

export const STATES = ['queued_local', 'queued_server', 'submitted', 'accepted_by_provider', 'delivered', 'failed', 'composer_opened', 'user_cancelled', 'unavailable'] as const;
export type DeliveryState = (typeof STATES)[number];
export const PURPOSES = ['emergency', 'otp', 'invitation', 'journey_checkin', 'location_link'] as const;
export type Purpose = (typeof PURPOSES)[number];
export type Channel = 'sms' | 'whatsapp';
type Fetch = typeof fetch;

/** How long a message is still worth sending. A stale SOS text helps nobody and confuses the reader. */
export const EXPIRY_MS: Record<Purpose, number> = {
  emergency: 30 * 60_000, otp: 10 * 60_000, invitation: 7 * 86_400_000, journey_checkin: 30 * 60_000, location_link: 60 * 60_000,
};
export const MAX_ATTEMPTS = 3;
export const BACKOFF_MS = [0, 1_500, 30_000]; // attempt 2 inside the same call, attempt 3 on the next sync
export const MAX_SMS_CHARS = 1_600;          // Twilio's limit for one concatenated message

const TERMINAL = new Set<DeliveryState>(['delivered', 'failed', 'user_cancelled', 'unavailable']);
const RANK: Record<DeliveryState, number> = { queued_local: 0, queued_server: 1, composer_opened: 1, submitted: 2, accepted_by_provider: 3, failed: 4, user_cancelled: 4, unavailable: 4, delivered: 5 };
/** Status callbacks arrive late, twice, or out of order: never move backwards, never leave a final state. */
export function nextState(cur: DeliveryState, incoming: DeliveryState): DeliveryState {
  if (TERMINAL.has(cur)) return cur;
  return RANK[incoming] > RANK[cur] ? incoming : cur;
}

export const E164 = /^\+[1-9]\d{7,14}$/;
/** Fictional numbers used by demo personas and tests (+91 5555 5xxxxx). A real provider must never get them. */
export const isSyntheticNumber = (to: string) => /^\+9155555\d{5}$/.test(to);
/** Twilio test-credential "magic" numbers: accepted by the API, never delivered to anyone. */
export const TWILIO_MAGIC = new Set(['+15005550006', '+15005550001', '+15005550002', '+15005550003', '+15005550004', '+15005550009']);

export function validateMessage(m: { to?: string | null; body?: string | null }): string | null {
  const to = (m.to ?? '').trim();
  if (!to) return 'empty recipient';
  if (!E164.test(to)) return 'invalid recipient';
  const body = m.body ?? '';
  if (!body.trim()) return 'empty message';
  if (body.length > MAX_SMS_CHARS) return 'message too long';
  return null;
}

// GSM 03.38 basic set (+ the extension table, which costs two septets). Telugu / Devanagari force UCS-2.
const GSM_BASIC = '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà';
const GSM_EXT = '^{}\\[~]|€\f';
/** Segments the recipient's operator bills and joins: 160/153 GSM-7, 70/67 UCS-2. */
export function segments(body: string): { encoding: 'GSM-7' | 'UCS-2'; units: number; count: number } {
  let septets = 0;
  for (const ch of body) {
    if (GSM_BASIC.includes(ch)) septets += 1;
    else if (GSM_EXT.includes(ch)) septets += 2;
    else { const units = body.length; return { encoding: 'UCS-2', units, count: units <= 70 ? 1 : Math.ceil(units / 67) }; }
  }
  return { encoding: 'GSM-7', units: septets, count: septets <= 160 ? 1 : Math.ceil(septets / 153) };
}

/** Same SOS + same recipient + same purpose = same key, so a retried sync never texts anyone twice. */
export const idempotencyKey = (p: { channel: Channel; purpose: Purpose; scope: string; to: string }) =>
  sha256Hex(`${p.channel}|${p.purpose}|${p.scope}|${p.to}`);
export const recipientHash = (to: string) => sha256Hex(`recipient|${to}`);
export const maskNumber = (to: string) => (to.length > 6 ? `${to.slice(0, 3)}•••••${to.slice(-4)}` : '•••');

/** Network error, timeout, 429 and 5xx are worth retrying; any other 4xx is permanent (bad number, auth, policy). */
export const retryable = (httpStatus: number | null) => httpStatus === null || httpStatus === 429 || httpStatus >= 500;
export function nextAttemptAt(attempts: number, now: number, expiresAt: number): number | null {
  if (attempts >= MAX_ATTEMPTS) return null;
  const at = now + (BACKOFF_MS[attempts] ?? BACKOFF_MS.at(-1)!);
  return at < expiresAt ? at : null;
}

export interface SendOutcome { state: DeliveryState; ref?: string; httpStatus: number | null; error?: string; retry: boolean; providerStatus?: string }
export interface SmsProvider { name: 'twilio' | 'dlt_gateway'; send(to: string, body: string, f?: Fetch): Promise<SendOutcome> }

/* ───────── Twilio (REST, Basic auth with an API key or the account token) ───────── */
export interface TwilioConfig { accountSid: string; user: string; secret: string; from?: string; messagingServiceSid?: string; statusCallback?: string; testOnly: boolean }
export function twilioConfig(env: (k: string) => string | undefined): TwilioConfig | null {
  const accountSid = env('TWILIO_ACCOUNT_SID');
  const user = env('TWILIO_API_KEY_SID') || accountSid;
  const secret = env('TWILIO_API_KEY_SECRET') || env('TWILIO_AUTH_TOKEN');
  const from = env('TWILIO_FROM'), messagingServiceSid = env('TWILIO_MESSAGING_SERVICE_SID');
  if (!accountSid || !user || !secret || !(from || messagingServiceSid)) return null;
  return { accountSid, user, secret, from, messagingServiceSid, statusCallback: env('SMS_STATUS_CALLBACK_URL'), testOnly: env('SMS_TEST_ONLY') !== 'false' };
}

export function mapTwilioStatus(s: string | undefined): DeliveryState {
  switch (s) {
    case 'delivered': return 'delivered';
    case 'failed': case 'undelivered': case 'canceled': return 'failed';
    case 'queued': case 'accepted': case 'scheduled': case 'sending': case 'sent': return 'accepted_by_provider';
    default: return 'submitted';
  }
}

export async function twilioSend(cfg: TwilioConfig, to: string, body: string, f: Fetch = fetch): Promise<SendOutcome> {
  // Test mode is the default: only Twilio's magic numbers, so nothing can reach a real phone by accident.
  if (cfg.testOnly && !TWILIO_MAGIC.has(to)) return { state: 'unavailable', httpStatus: null, error: 'test mode: real numbers are blocked', retry: false };
  const form = new URLSearchParams({ To: to, Body: body });
  if (cfg.messagingServiceSid) form.set('MessagingServiceSid', cfg.messagingServiceSid); else form.set('From', cfg.from!);
  if (cfg.statusCallback) form.set('StatusCallback', cfg.statusCallback);
  let res: Response;
  try {
    res = await f(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(cfg.accountSid)}/Messages.json`, {
      method: 'POST', body: form, signal: AbortSignal.timeout(8_000),
      headers: { Authorization: `Basic ${btoa(`${cfg.user}:${cfg.secret}`)}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    });
  } catch (e) {
    // Unknown whether Twilio took it. For an SOS a possible duplicate beats a missing text, so it may be retried.
    return { state: 'submitted', httpStatus: null, error: (e as Error)?.name === 'TimeoutError' ? 'provider timeout' : 'provider unreachable', retry: true };
  }
  const j = (await res.json().catch(() => ({}))) as { sid?: string; status?: string; code?: number; message?: string; error_code?: number | null };
  if (res.ok) return { state: mapTwilioStatus(j.status), ref: j.sid, httpStatus: res.status, providerStatus: j.status, retry: false };
  return { state: retryable(res.status) ? 'queued_server' : 'failed', httpStatus: res.status, error: `twilio ${j.code ?? res.status}`, retry: retryable(res.status) };
}

/** X-Twilio-Signature: base64(HMAC-SHA1(auth token, full URL + every POST param name+value, sorted by name)). */
export async function twilioSignature(authToken: string, url: string, params: Record<string, string>): Promise<string> {
  const data = url + Object.keys(params).sort().map((k) => k + params[k]).join('');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(authToken), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data)));
  return btoa(String.fromCharCode(...sig));
}
export async function verifyTwilio(authToken: string, url: string, params: Record<string, string>, header: string | null): Promise<boolean> {
  if (!header) return false;
  return safeEqual(await twilioSignature(authToken, url, params), header);
}
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/* ───────── DLT-registered Indian gateway (generic JSON API; template id required by TRAI) ───────── */
export function dltProvider(env: (k: string) => string | undefined): SmsProvider | null {
  const url = env('SMS_PROVIDER_URL'), key = env('SMS_PROVIDER_KEY'), template = env('SMS_DLT_TEMPLATE_ID');
  if (!url || !key || !template) return null;
  return {
    name: 'dlt_gateway',
    async send(to, body, f = fetch) {
      try {
        const res = await f(url, { method: 'POST', signal: AbortSignal.timeout(8_000), headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
          body: JSON.stringify({ to, text: body, sender: env('SMS_SENDER_ID'), template_id: template }) });
        const j = (await res.json().catch(() => ({}))) as { id?: string; request_id?: string };
        const ref = String(j.id ?? j.request_id ?? '').slice(0, 120) || undefined;
        return res.ok ? { state: 'accepted_by_provider', ref, httpStatus: res.status, retry: false }
          : { state: retryable(res.status) ? 'queued_server' : 'failed', httpStatus: res.status, error: `gateway ${res.status}`, retry: retryable(res.status) };
      } catch { return { state: 'submitted', httpStatus: null, error: 'provider unreachable', retry: true }; }
    },
  };
}

/** The configured SMS provider, or null (→ "unavailable": the phone's own SMS composer stays the fallback). */
export function smsProvider(env: (k: string) => string | undefined): SmsProvider | null {
  const tw = twilioConfig(env);
  if (tw) return { name: 'twilio', send: (to, body, f) => twilioSend(tw, to, body, f) };
  return dltProvider(env);
}

/** One send with the rules every caller needs: validation, synthetic-number guard, one quick in-call retry. */
export async function sendSms(provider: SmsProvider | null, to: string, body: string, f?: Fetch): Promise<SendOutcome & { attempts: number }> {
  const bad = validateMessage({ to, body });
  if (bad) return { state: 'failed', httpStatus: null, error: bad, retry: false, attempts: 0 };
  if (!provider) return { state: 'unavailable', httpStatus: null, error: 'no SMS provider configured', retry: false, attempts: 0 };
  if (isSyntheticNumber(to)) return { state: 'unavailable', httpStatus: null, error: 'fictional test number: not sent', retry: false, attempts: 0 };
  let out = await provider.send(to, body, f);
  let attempts = 1;
  if (out.retry && out.httpStatus !== null) { // never re-POST after a timeout inside one call (it may have landed)
    await new Promise((r) => setTimeout(r, BACKOFF_MS[1]));
    out = await provider.send(to, body, f); attempts = 2;
  }
  return { ...out, attempts };
}
