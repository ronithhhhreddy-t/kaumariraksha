// WhatsApp Cloud API adapter (server only: the access token never reaches an app). Plain fetch, no SDK — the
// official Node SDK is archived. Patterns checked against Meta's fbsamples/whatsapp-api-examples (template send,
// X-Hub-Signature-256); this is our own code. Business-initiated messages must use an APPROVED template and go
// only to recipients who opted in (trusted_contacts.whatsapp_opt_in_at). States share messaging.ts's vocabulary.
import { E164, isSyntheticNumber, retryable, safeEqual, type DeliveryState, type SendOutcome } from './messaging.ts';
type Fetch = typeof fetch;

export interface WaConfig { token: string; phoneNumberId: string; version: string; templates: Partial<Record<'emergency' | 'invitation' | 'journey_checkin', string>>; testRecipients: Set<string> | null }
/** null = not configured → "unavailable". Test mode is the default: only numbers in WHATSAPP_TEST_RECIPIENTS
 *  (comma list) get messages; unset = nobody. Only WHATSAPP_TEST_RECIPIENTS="*" (production) lifts the limit. */
export function waConfig(env: (k: string) => string | undefined): WaConfig | null {
  const token = env('WHATSAPP_ACCESS_TOKEN'), phoneNumberId = env('WHATSAPP_PHONE_NUMBER_ID'), version = env('WHATSAPP_GRAPH_VERSION');
  if (!token || !phoneNumberId || !version || !/^v\d+\.\d+$/.test(version)) return null;
  const test = env('WHATSAPP_TEST_RECIPIENTS');
  return {
    token, phoneNumberId, version,
    templates: { emergency: env('WHATSAPP_TEMPLATE_EMERGENCY'), invitation: env('WHATSAPP_TEMPLATE_INVITATION'), journey_checkin: env('WHATSAPP_TEMPLATE_JOURNEY') },
    testRecipients: test === '*' ? null : new Set((test ?? '').split(',').map((s) => s.trim()).filter(Boolean)),
  };
}

export interface WaMessage { to: string; purpose: 'emergency' | 'invitation' | 'journey_checkin'; lang: 'en' | 'te' | 'hi'; params: string[]; optedIn: boolean }

/** Meta error codes that are worth retrying (throttling / transient); everything else is permanent. */
const WA_RETRY = new Set([4, 80007, 130429, 131000, 131016, 131056, 133004]);
const WA_REASON: Record<number, string> = {
  190: 'access token invalid or expired', 100: 'invalid parameter', 131026: 'recipient cannot receive WhatsApp messages',
  132001: 'template does not exist in this language', 132000: 'template parameters do not match', 131047: 'outside the 24-hour window (template required)',
  131030: 'recipient not in the allowed test list', 130429: 'rate limited', 131056: 'too many messages to this recipient', 131000: 'WhatsApp temporary error',
};

export async function waSend(cfg: WaConfig | null, m: WaMessage, f: Fetch = fetch): Promise<SendOutcome> {
  if (!cfg) return { state: 'unavailable', httpStatus: null, error: 'WhatsApp not configured', retry: false };
  if (!m.to || !E164.test(m.to)) return { state: 'failed', httpStatus: null, error: m.to ? 'invalid recipient' : 'empty recipient', retry: false };
  if (isSyntheticNumber(m.to)) return { state: 'unavailable', httpStatus: null, error: 'fictional test number: not sent', retry: false };
  if (!m.optedIn) return { state: 'unavailable', httpStatus: null, error: 'recipient has not opted in to WhatsApp alerts', retry: false };
  if (cfg.testRecipients && !cfg.testRecipients.has(m.to)) return { state: 'unavailable', httpStatus: null, error: 'test mode: recipient not on the test list', retry: false };
  const template = cfg.templates[m.purpose];
  if (!template) return { state: 'unavailable', httpStatus: null, error: `no approved template configured for ${m.purpose}`, retry: false };
  let res: Response;
  try {
    res = await f(`https://graph.facebook.com/${cfg.version}/${encodeURIComponent(cfg.phoneNumberId)}/messages`, {
      method: 'POST', signal: AbortSignal.timeout(8_000),
      headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp', recipient_type: 'individual', to: m.to.slice(1), type: 'template',
        template: { name: template, language: { code: m.lang }, components: m.params.length ? [{ type: 'body', parameters: m.params.map((text) => ({ type: 'text', text: text.slice(0, 1000) })) }] : [] },
      }),
    });
  } catch (e) {
    return { state: 'submitted', httpStatus: null, error: (e as Error)?.name === 'TimeoutError' ? 'provider timeout' : 'provider unreachable', retry: true };
  }
  const j = (await res.json().catch(() => ({}))) as { messages?: { id?: string; message_status?: string }[]; error?: { code?: number; message?: string } };
  const id = j.messages?.[0]?.id;
  if (res.ok && id) return { state: 'accepted_by_provider', ref: id, httpStatus: res.status, providerStatus: j.messages?.[0]?.message_status ?? 'accepted', retry: false };
  const code = j.error?.code ?? 0;
  const again = retryable(res.status) || WA_RETRY.has(code);
  return { state: again ? 'queued_server' : 'failed', httpStatus: res.status, error: `whatsapp ${code || res.status}: ${WA_REASON[code] ?? 'refused'}`, retry: again };
}

/** X-Hub-Signature-256: "sha256=" + hex HMAC-SHA256(app secret, the RAW request body). */
export async function waSignature(appSecret: string, rawBody: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(appSecret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(rawBody)));
  return 'sha256=' + [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export async function verifyWaSignature(appSecret: string, rawBody: string, header: string | null): Promise<boolean> {
  if (!header?.startsWith('sha256=')) return false;
  return safeEqual(await waSignature(appSecret, rawBody), header.toLowerCase());
}

/** GET handshake when the webhook is registered in the Meta app dashboard. */
export function waVerifyHandshake(q: URLSearchParams, verifyToken: string | undefined): string | null {
  if (!verifyToken || q.get('hub.mode') !== 'subscribe') return null;
  const t = q.get('hub.verify_token') ?? '';
  return t.length === verifyToken.length && safeEqual(t, verifyToken) ? q.get('hub.challenge') : null;
}

export function mapWaStatus(s: string | undefined): DeliveryState {
  switch (s) {
    case 'delivered': case 'read': return 'delivered';
    case 'failed': return 'failed';
    case 'sent': return 'accepted_by_provider'; // on WhatsApp's servers, not yet on her phone
    default: return 'submitted';
  }
}
export interface WaStatus { ref: string; state: DeliveryState; providerStatus: string; error: string | null; eventId: string }
/** Every status in a webhook payload (one POST can carry several). Messages from users are ignored here. */
export function parseWaStatuses(body: unknown): WaStatus[] {
  const out: WaStatus[] = [];
  const entries = (body as { entry?: { changes?: { value?: { statuses?: { id?: string; status?: string; timestamp?: string; errors?: { code?: number }[] }[] } }[] }[] })?.entry ?? [];
  for (const e of entries) for (const c of e.changes ?? []) for (const s of c.value?.statuses ?? []) {
    if (!s.id || !s.status) continue;
    out.push({ ref: s.id, state: mapWaStatus(s.status), providerStatus: s.status, error: s.errors?.[0]?.code != null ? String(s.errors[0].code) : null, eventId: `${s.status}:${s.timestamp ?? ''}` });
  }
  return out;
}
