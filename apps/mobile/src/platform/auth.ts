// Optional account (Supabase Auth) for the phone app: create account, sign in / out, session restore and
// refresh, password-reset email, account-deletion request, and backing up trusted contacts to the account.
// Plain REST calls to Supabase Auth (no extra SDK). The session (access + refresh token) lives only in the
// platform secure store (iOS Keychain / Android Keystore via expo-secure-store), never in the app state file.
// Guest use stays first-class: SOS, Sakhi, the map and everything else work without an account, and an SOS
// never waits for sign-in. When signed in, SOS syncs carry her token so the incident is linked to her account
// (her trusted contacts with accounts can then follow it); the publishable key alone never identifies a user.
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { backendBase, extra } from './backend';
import { EMAIL, validate, toE164, validOtp, otpErrorText } from './auth-rules';
export { validate, toE164 };

export type Session = { access_token: string; refresh_token: string; expires_at: number; user: { id: string; email: string; name?: string } };
type AuthResult = { ok: true; session: Session | null; message?: string } | { ok: false; error: string };

const KEY = 'mother.auth.v1';
let session: Session | null = null;
let loaded = false;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

/** Read the stored session once at start-up (Settings / More show "signed in" without a network call). */
export async function loadSession(): Promise<Session | null> {
  if (loaded) return session;
  loaded = true;
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    session = raw ? (JSON.parse(raw) as Session) : null;
  } catch { session = null; }
  emit();
  return session;
}
async function save(s: Session | null) {
  session = s;
  try { if (s) await SecureStore.setItemAsync(KEY, JSON.stringify(s), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }); else await SecureStore.deleteItemAsync(KEY); } catch { /* keychain unavailable: session lives in memory */ }
  emit();
}

export function useSession(): Session | null {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => session);
}
export const currentSession = () => session;
export const accountsAvailable = () => Boolean(backendBase() && extra.supabaseKey);


async function gotrue(path: string, body?: unknown, token?: string, method = 'POST'): Promise<{ status: number; data: Record<string, unknown> | null }> {
  const base = backendBase();
  if (!base || !extra.supabaseKey) return { status: 0, data: { msg: 'Accounts are not set up in this build.' } };
  const ctl = new AbortController();
  const tm = setTimeout(() => ctl.abort(), 12000);
  try {
    const res = await fetch(`${base}/auth/v1/${path}`, {
      method, signal: ctl.signal,
      headers: { 'Content-Type': 'application/json', apikey: extra.supabaseKey, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, data: (await res.json().catch(() => null)) as Record<string, unknown> | null };
  } catch {
    return { status: 0, data: { msg: 'No connection. Your account can wait — SOS and everything else work offline.' } };
  } finally { clearTimeout(tm); }
}
const errorText = (d: Record<string, unknown> | null) =>
  String(d?.msg ?? d?.error_description ?? d?.message ?? d?.error ?? 'Something went wrong. Try again.')
    .replace(/^Invalid login credentials$/, 'Email or password is wrong.')
    .replace(/^User already registered$/, 'An account with this email already exists. Sign in instead.');

function toSession(d: Record<string, unknown>): Session | null {
  if (!d.access_token || !d.refresh_token) return null;
  const u = d.user as { id: string; email?: string; phone?: string; user_metadata?: { name?: string } };
  // phone sign-ins have no email: show the number instead (masked by the account screen)
  return { access_token: String(d.access_token), refresh_token: String(d.refresh_token), expires_at: Number(d.expires_at ?? Math.floor(Date.now() / 1000) + Number(d.expires_in ?? 3600)), user: { id: u.id, email: u.email || (u.phone ? `+${u.phone.replace(/^\+/, '')}` : ''), name: u.user_metadata?.name } };
}

export async function signUp(email: string, password: string, name: string): Promise<AuthResult> {
  const bad = validate(email, password, 'signup');
  if (bad) return { ok: false, error: bad };
  const { status, data } = await gotrue('signup', { email: email.trim().toLowerCase(), password, data: { name: name.trim().slice(0, 60) } });
  if (status !== 200 || !data) return { ok: false, error: errorText(data) };
  const s = toSession(data);
  if (s) { await save(s); return { ok: true, session: s }; }
  return { ok: true, session: null, message: 'Check your email to confirm the account, then sign in.' };
}

export async function signIn(email: string, password: string): Promise<AuthResult> {
  const bad = validate(email, password, 'signin');
  if (bad) return { ok: false, error: bad };
  const { status, data } = await gotrue('token?grant_type=password', { email: email.trim().toLowerCase(), password });
  const s = status === 200 && data ? toSession(data) : null;
  if (!s) return { ok: false, error: errorText(data) };
  await save(s);
  return { ok: true, session: s };
}

/** Phone sign-in step 1: ask Supabase Auth to text a 6-digit code. ok means the SERVER accepted the request; it is
 *  not proof the SMS arrived (that needs the SMS provider, configured in Supabase Auth, not in the app). */
export async function sendPhoneOtp(phone: string): Promise<{ ok: true; phone: string } | { ok: false; error: string }> {
  const e164 = toE164(phone);
  if (!e164) return { ok: false, error: 'Enter a mobile number, for example +91 98765 43210.' };
  const { status, data } = await gotrue('otp', { phone: e164, create_user: true, channel: 'sms' });
  if (status === 200) return { ok: true, phone: e164 };
  return { ok: false, error: otpErrorText(status, String(data?.msg ?? data?.error_description ?? data?.message ?? '')) };
}

/** Phone sign-in step 2: check the code; a session is stored only when Supabase returns one. */
export async function verifyPhoneOtp(phone: string, code: string): Promise<AuthResult> {
  if (!validOtp(code)) return { ok: false, error: 'The code has 6 digits.' };
  const { status, data } = await gotrue('verify', { type: 'sms', phone, token: code.trim() });
  const s = status === 200 && data ? toSession(data) : null;
  if (!s) return { ok: false, error: otpErrorText(status, String(data?.msg ?? data?.error_description ?? data?.message ?? '')) };
  await save(s);
  return { ok: true, session: s };
}

/** Save her name and language on her account profile (RLS: only her own row). Local data stays the source. */
export async function saveProfile(p: { name: string; lang: 'en' | 'te' | 'hi' }): Promise<{ ok: boolean; error?: string }> {
  const s = session;
  if (!s) return { ok: false, error: 'Sign in first.' };
  const r = await rest(`profiles?id=eq.${s.user.id}`, { method: 'PATCH', body: { name: p.name.trim().slice(0, 80), preferred_lang: p.lang }, prefer: 'return=minimal' });
  const q = await rest(`user_preferences?user_id=eq.${s.user.id}`, { method: 'PATCH', body: { lang: p.lang }, prefer: 'return=minimal' });
  return r.ok && q.ok ? { ok: true } : { ok: false, error: r.status === 0 ? 'No connection.' : 'Could not save your profile to the account.' };
}

/** Signs out everywhere on this phone. Local data (contacts, history, vault) stays on the phone. */
export async function signOut(): Promise<void> {
  const s = session;
  await save(null);
  if (s) await gotrue('logout', {}, s.access_token).catch(() => null);
}

export async function sendPasswordReset(email: string): Promise<AuthResult> {
  if (!EMAIL.test(email.trim())) return { ok: false, error: 'Enter a valid email address.' };
  const { status, data } = await gotrue('recover', { email: email.trim().toLowerCase() });
  if (status !== 200) return { ok: false, error: errorText(data) };
  return { ok: true, session: null, message: 'If an account exists for this email, a reset link is on its way.' };
}

/** A valid access token, refreshed when it expires within a minute; null when signed out or the refresh failed. */
export async function accessToken(): Promise<string | null> {
  await loadSession();
  if (!session) return null;
  if (session.expires_at - 60 > Date.now() / 1000) return session.access_token;
  const { status, data } = await gotrue('token?grant_type=refresh_token', { refresh_token: session.refresh_token });
  const s = status === 200 && data ? toSession(data) : null;
  if (s) { await save(s); return s.access_token; }
  if (status === 400 || status === 401) await save(null); // refresh token revoked or expired: signed out
  return null; // offline: keep the stored session and try again later
}

/** REST call to the database as HER (Row Level Security decides). */
/** Active SOS incidents of people who made her a trusted contact (RLS: only while they share live location).
 *  Realtime does not replay events missed while offline, so the app re-reads this on every (re)connect. */
export async function listFollowedActiveIncidents(): Promise<{ id: string; demo: boolean }[]> {
  const s = await currentSession();
  if (!s) return [];
  const r = await rest(`incidents?select=id,demo&phase=eq.active&user_id=neq.${s.user.id}&limit=10`);
  return r.ok && Array.isArray(r.data) ? (r.data as { id: string; demo: boolean }[]) : [];
}

async function rest(path: string, init: { method?: string; body?: unknown; prefer?: string } = {}) {
  const token = await accessToken();
  if (!token) return { ok: false, status: 401, data: null as unknown };
  const res = await fetch(`${backendBase()}/rest/v1/${path}`, {
    method: init.method ?? 'GET',
    headers: { 'Content-Type': 'application/json', apikey: extra.supabaseKey!, Authorization: `Bearer ${token}`, ...(init.prefer ? { Prefer: init.prefer } : {}) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  }).catch(() => null);
  if (!res) return { ok: false, status: 0, data: null as unknown };
  return { ok: res.ok, status: res.status, data: (await res.json().catch(() => null)) as unknown };
}


/** Back up the phone's trusted contacts to her account: updates the ones already there (same number) and adds
 *  new ones. It never deletes on the server, so a contact who already accepted keeps his access until she
 *  removes him on purpose. Returns how many were saved and which could not be (no usable number). */
export async function backupContacts(contacts: { name: string; phone: string; relation?: string }[]): Promise<{ ok: boolean; count: number; skipped: number; error?: string }> {
  const s = session;
  if (!s) return { ok: false, count: 0, skipped: 0, error: 'Sign in first.' };
  const existing = await rest(`trusted_contacts?select=id,phone_e164&owner_id=eq.${s.user.id}`);
  if (!existing.ok) return { ok: false, count: 0, skipped: 0, error: existing.status === 0 ? 'No connection.' : 'Could not read the account copy.' };
  const byPhone = new Map((existing.data as { id: string; phone_e164: string }[]).map((r) => [r.phone_e164, r.id]));
  let count = 0, skipped = 0;
  for (const [i, c] of contacts.slice(0, 10).entries()) {
    const phone = toE164(c.phone);
    if (!phone) { skipped++; continue; }
    const fields = { name: c.name.trim().slice(0, 80) || 'Contact', relation: c.relation?.slice(0, 40) ?? null, priority: i + 1 };
    const id = byPhone.get(phone);
    const r = id
      ? await rest(`trusted_contacts?id=eq.${id}`, { method: 'PATCH', body: fields, prefer: 'return=minimal' })
      : await rest('trusted_contacts', { method: 'POST', body: { ...fields, owner_id: s.user.id, phone_e164: phone }, prefer: 'return=minimal' });
    if (!r.ok) return { ok: false, count, skipped, error: r.status === 0 ? 'No connection.' : 'Could not save every contact.' };
    count++;
  }
  return { ok: true, count, skipped };
}

/** Files an erase request (handled by staff within the legal deadline); signs out afterwards. */
export async function requestAccountDeletion(): Promise<{ ok: boolean; error?: string }> {
  const s = session;
  if (!s) return { ok: false, error: 'Sign in first.' };
  const r = await rest('privacy_requests', { method: 'POST', body: { user_id: s.user.id, kind: 'erase' }, prefer: 'return=minimal' });
  if (!r.ok) return { ok: false, error: r.status === 0 ? 'No connection.' : 'Could not file the request.' };
  await signOut();
  return { ok: true };
}

/* ───────── trusted-contact invitations (backend: public.contact_invitations + accept_contact_invitation) ─────────
   A contact gets access to her live SOS only after SHE invites him and HE accepts, signed in to his own account.
   The link carries a random one-time token; only its SHA-256 is stored on the server, and it expires in 7 days. */
export interface ServerContact { id: string; name: string; phone_e164: string; relation: string | null; priority: number; status: 'pending' | 'active' | 'declined' | 'removed'; contact_user_id: string | null; share_live_location: boolean }

export async function listServerContacts(): Promise<{ ok: boolean; contacts: ServerContact[]; error?: string }> {
  const s = session;
  if (!s) return { ok: false, contacts: [], error: 'Sign in first.' };
  const r = await rest(`trusted_contacts?select=id,name,phone_e164,relation,priority,status,contact_user_id,share_live_location&owner_id=eq.${s.user.id}&order=priority.asc`);
  if (!r.ok) return { ok: false, contacts: [], error: r.status === 0 ? 'No connection.' : 'Could not load your contacts from the account.' };
  return { ok: true, contacts: r.data as ServerContact[] };
}

/** Her account as stored on the server (RLS: her own rows only): profile, preferences and trusted contacts. */
export async function pullAccount(): Promise<{ name: string; lang: 'en' | 'te' | 'hi'; sosLang: 'en' | 'te' | 'hi'; onboarded: boolean; contacts: ServerContact[] } | null> {
  const s = session;
  if (!s) return null;
  const [p, pref, c] = await Promise.all([
    rest(`profiles?select=name,preferred_lang,onboarding&id=eq.${s.user.id}`),
    rest(`user_preferences?select=lang,sos_lang&user_id=eq.${s.user.id}`),
    listServerContacts(),
  ]);
  if (!p.ok || !c.ok) return null;
  const prof = (p.data as { name: string; preferred_lang: 'en' | 'te' | 'hi'; onboarding: { complete?: boolean } | null }[])[0];
  const pr = ((pref.ok ? pref.data : []) as { lang: 'en' | 'te' | 'hi'; sos_lang: 'en' | 'te' | 'hi' }[])[0];
  if (!prof) return null;
  return { name: prof.name, lang: pr?.lang ?? prof.preferred_lang, sosLang: pr?.sos_lang ?? prof.preferred_lang, onboarded: Boolean(prof.onboarding?.complete), contacts: c.contacts };
}

/** Owners whose ACTIVE trusted contact she is (RLS tc_contact_read): the circles she may join. */
export async function listMyCircles(): Promise<string[]> {
  const s = session;
  if (!s) return [];
  const r = await rest(`trusted_contacts?select=owner_id&contact_user_id=eq.${s.user.id}&status=eq.active`);
  return r.ok ? [...new Set((r.data as { owner_id: string }[]).map((x) => x.owner_id))] : [];
}

const b64url = (b: Uint8Array) => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };

/** Make a one-time invitation for one of her account contacts. Returns the link to send him (shown once). */
export async function createInvitation(contactId: string, deps: { randomBytes: (n: number) => Uint8Array; sha256Hex: (s: string) => Promise<string> }): Promise<{ ok: boolean; link?: string; expiresAt?: string; error?: string }> {
  if (!session) return { ok: false, error: 'Sign in first.' };
  const token = b64url(deps.randomBytes(24));
  const expiresAt = new Date(Date.now() + 7 * 86400_000).toISOString();
  const r = await rest('contact_invitations', { method: 'POST', body: { contact_id: contactId, token_hash: await deps.sha256Hex(token), expires_at: expiresAt }, prefer: 'return=minimal' });
  if (!r.ok) return { ok: false, error: r.status === 0 ? 'No connection.' : 'Could not create the invitation.' };
  return { ok: true, link: `mother001://invite/${token}`, expiresAt };
}

/** He opens the link, signed in to his own account, and accepts or declines. */
export async function answerInvitation(token: string, accept: boolean): Promise<{ ok: boolean; error?: string }> {
  if (!session) return { ok: false, error: 'Sign in first, then open the link again.' };
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return { ok: false, error: 'This invitation link is not valid.' };
  const r = await rest('rpc/accept_contact_invitation', { method: 'POST', body: { p_token: token, p_accept: accept } });
  if (r.ok) return { ok: true };
  const msg = String((r.data as { message?: string } | null)?.message ?? '');
  return { ok: false, error: r.status === 0 ? 'No connection.' : /own invitation/.test(msg) ? 'This is your own invitation. Send it to your contact.' : 'This invitation has expired or was already used. Ask her to send a new one.' };
}

/** Stop sharing with a contact: removes him from her account copy, which also removes his access (invitations go with it). */
export async function revokeContact(contactId: string): Promise<{ ok: boolean; error?: string }> {
  if (!session) return { ok: false, error: 'Sign in first.' };
  const r = await rest(`trusted_contacts?id=eq.${encodeURIComponent(contactId)}`, { method: 'DELETE', prefer: 'return=minimal' });
  return r.ok ? { ok: true } : { ok: false, error: r.status === 0 ? 'No connection.' : 'Could not remove access.' };
}
