// Pure helpers shared by the sos, track and contact-ack Edge Functions. No imports and no Deno APIs, so the
// same file is unit-tested in Node (server/supabase/tests/functions.test.ts) and runs in Supabase's Deno.
// Web Crypto (crypto.getRandomValues / crypto.subtle) exists in both.

export const MAX_BODY_BYTES = 20_000;
export const RESPONSES = ['on_my_way', 'contacting_services', 'cannot_help', 'need_info'] as const;
export type ContactResponse = (typeof RESPONSES)[number];

/** 24 random bytes as base64url (32 characters): unguessable, URL-safe. */
export function randomToken(bytes = 24): string {
  const b = new Uint8Array(bytes);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function sha256Hex(text: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

/** A tracking token is 20–64 URL-safe characters. Anything else is rejected before touching the database. */
export const validToken = (t: unknown): t is string => typeof t === 'string' && /^[A-Za-z0-9_-]{20,64}$/.test(t);

/** "<uuid>.<secret ≥ 32 chars>" — the device credential the phone keeps in the Keychain. */
export function parseDeviceToken(t: unknown): { id: string; secret: string } | null {
  if (typeof t !== 'string' || t.length > 200) return null;
  const [id, secret, extra] = t.split('.');
  if (extra !== undefined || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id ?? '') || !secret || secret.length < 32) return null;
  return { id: id.toLowerCase(), secret };
}

/** First client IP from the proxy header, for rate limits only (never stored with any personal data). */
export const clientIp = (h: { get(k: string): string | null }): string => (h.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';

export interface SosBody {
  deviceToken: string; incidentId: string; kind?: string; source?: string; silent?: boolean; duress?: boolean; phase?: string;
  demo?: boolean; startedAt?: number; battery?: number | null; network?: string; platform?: string; appVersion?: string;
  location?: { lat: number; lng: number; acc?: number | null; t?: number } | null;
  trail?: { lat: number; lng: number; acc?: number | null; t?: number; src?: string }[];
  events?: { id: string; t: number; kind: string; origin: string; text: string }[];
  escalations?: { id: string; step: number; channel: string; status: string; target?: string; detail?: string; t?: number }[];
  contacts?: { name: string; phone?: string; order?: number }[];
  wantLinks?: boolean;
}

const num = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const fixOk = (f: unknown): boolean => !!f && typeof f === 'object' && num((f as { lat: unknown }).lat, -90, 90) && num((f as { lng: unknown }).lng, -180, 180);

/** Validates and trims an SOS body. Returns an error string for a 400, or the clean body. */
export function cleanSosBody(raw: unknown): SosBody | string {
  if (!raw || typeof raw !== 'object') return 'body must be a JSON object';
  const b = raw as Record<string, unknown>;
  // v3 phones / the watch sent { id, k, f, b, d } (2G lite payload) — accepted for backward compatibility
  const incidentId = String(b.incidentId ?? b.id ?? '');
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(incidentId)) return 'incidentId must be 6–64 URL-safe characters';
  if (!parseDeviceToken(b.deviceToken)) return 'deviceToken must be "<device uuid>.<secret of 32+ characters>"';
  const location = (b.location ?? b.f ?? null) as SosBody['location'];
  const trail = Array.isArray(b.trail) ? (b.trail as SosBody['trail'])!.filter(fixOk).slice(-50) : undefined;
  const events = Array.isArray(b.events) ? (b.events as NonNullable<SosBody['events']>).filter((e) => e && typeof e.id === 'string' && typeof e.text === 'string').slice(-100) : undefined;
  const contacts = Array.isArray(b.contacts) ? (b.contacts as NonNullable<SosBody['contacts']>).filter((c) => c && typeof c.name === 'string').slice(0, 5)
    .map((c) => ({ name: c.name.slice(0, 80), phone: typeof c.phone === 'string' && /^\+?[0-9]{8,15}$/.test(c.phone) ? c.phone : undefined, order: c.order })) : undefined;
  return {
    deviceToken: String(b.deviceToken), incidentId,
    kind: b.kind === 'medical' || b.k === 'medical' ? 'medical' : 'safety',
    source: typeof b.source === 'string' ? b.source.slice(0, 32) : 'app',
    silent: Boolean(b.silent), duress: Boolean(b.duress),
    phase: typeof b.phase === 'string' && ['countdown', 'checkin', 'active', 'resolved', 'cancelled', 'dismissed'].includes(b.phase) ? b.phase : 'active',
    demo: b.demo === false || b.d === false ? false : true,
    startedAt: num(b.startedAt, 1.5e12, 4e12) ? (b.startedAt as number) : undefined,
    battery: num(b.battery ?? b.b, 0, 1) ? ((b.battery ?? b.b) as number) : null,
    network: typeof b.network === 'string' ? b.network.slice(0, 16) : undefined,
    platform: ['ios', 'android', 'web', 'watch'].includes(String(b.platform)) ? String(b.platform) : 'ios',
    appVersion: typeof b.appVersion === 'string' ? b.appVersion.slice(0, 32) : undefined,
    location: fixOk(location) ? location : null, trail, events,
    escalations: Array.isArray(b.escalations) ? (b.escalations as NonNullable<SosBody['escalations']>).slice(0, 40) : undefined,
    contacts, wantLinks: b.wantLinks !== false,
  };
}

/** Compact SOS SMS for the server sender: GSM-7, one segment, link kept whole. */
export function serverSmsText(name: string, link: string, demo: boolean): string {
  const who = (name || 'Your contact').normalize('NFKD').replace(/[^\x20-\x7E]/g, '').slice(0, 24) || 'Your contact';
  return `${demo ? '[DEMO] ' : ''}SOS ${who} needs help. Live location: ${link}`.slice(0, 160);
}

export const trackUrl = (webBase: string, token: string) => `${webBase.replace(/\/?$/, '/')}#/track/${token}`;

/** What the phone says about one SOS audio clip (header x-mother-meta, base64url JSON). Anything odd → null. */
export interface ClipMeta { id: string; incidentId: string; at: number; size: number; sha256: string; manifest: string; eph: string; key: string; mime: 'audio/mp4' }
export const MAX_CLIP_BYTES = 3_000_000;
export function parseClipMeta(header: string | null, now = Date.now()): ClipMeta | null {
  if (!header || header.length > 2_000) return null;
  let m: Record<string, unknown>;
  try { m = JSON.parse(atob(header.replace(/-/g, '+').replace(/_/g, '/'))); } catch { return null; }
  const str = (k: string, re: RegExp) => typeof m[k] === 'string' && re.test(m[k] as string);
  const num = (k: string, min: number, max: number) => Number.isFinite(m[k]) && (m[k] as number) >= min && (m[k] as number) <= max;
  const ok = str('id', /^[A-Za-z0-9_-]{6,64}$/) && str('incidentId', /^[A-Za-z0-9_-]{4,80}$/) && num('at', now - 30 * 86400_000, now + 3600_000) && num('size', 1, MAX_CLIP_BYTES)
    && str('sha256', /^[0-9a-f]{64}$/) && str('manifest', /^[0-9a-f]{64}$/) && str('eph', /^[A-Za-z0-9_-]{43}$/) && str('key', /^[A-Za-z0-9_-]{40,200}$/) && m.mime === 'audio/mp4';
  return ok ? { id: m.id, incidentId: m.incidentId, at: m.at, size: m.size, sha256: m.sha256, manifest: m.manifest, eph: m.eph, key: m.key, mime: 'audio/mp4' } as ClipMeta : null;
}

export const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', ...cors(), ...extra } });

export const cors = (): Record<string, string> => ({
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
});

/** Logs safe metadata only: never names, phones, coordinates or tokens. */
export function safeLog(fn: string, event: string, meta: Record<string, string | number | boolean | null> = {}) {
  console.log(JSON.stringify({ fn, event, ...meta }));
}
