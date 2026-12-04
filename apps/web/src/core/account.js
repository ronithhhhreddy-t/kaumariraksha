// Accounts (optional) — Supabase Auth on the web. The safety features never need an account: guest mode keeps
// everything on this device. When VITE_SUPABASE_URL + VITE_SUPABASE_PUBLISHABLE_KEY are set, she can sign in
// with a phone OTP, an email magic link or Sign in with Apple (if the provider is enabled in Supabase).
// supabase-js is loaded lazily, so the app starts (and works offline) without it.
// There is no fake login: every code is checked by Supabase Auth; without a configured project the login
// page says so and offers guest mode.
import { settings, setSetting } from './settings.js';

const env = import.meta.env || {};
export const SUPABASE_URL = String(env.VITE_SUPABASE_URL || '').trim().replace(/\/$/, '');
export const SUPABASE_KEY = String(env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY || '').trim();
export const authConfigured = () => Boolean(SUPABASE_URL && SUPABASE_KEY);
export const appleEnabled = () => String(env.VITE_AUTH_APPLE || '') === 'true';
export const OTP_COOLDOWN_S = 30;

let client = null;
let session = null;
const subs = new Set();
const emit = () => subs.forEach((f) => { try { f(session); } catch (e) { console.error(e); } });
export const onAuth = (fn) => { subs.add(fn); return () => subs.delete(fn); };
export const currentSession = () => session;

export async function getClient() {
  if (!authConfigured()) return null;
  if (client) return client;
  const { createClient } = await import('@supabase/supabase-js');
  client = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } });
  const { data } = await client.auth.getSession();
  session = data.session;
  client.auth.onAuthStateChange((_e, s) => { session = s; if (s) setSetting('account', { mode: 'signed-in', since: Date.now() }); emit(); });
  emit();
  return client;
}

/** Boot: only touch Supabase when she has signed in before or is returning from a magic link. */
export async function initAccount() {
  const back = /[?&]code=/.test(location.search) || /access_token=/.test(location.hash);
  if (authConfigured() && (back || settings().account?.mode === 'signed-in')) {
    try { await getClient(); } catch (e) { console.warn('auth unavailable (offline?)', e); }
    if (back) history.replaceState(null, '', location.pathname + (location.hash.includes('access_token') ? '#/home' : location.hash || '#/home'));
  }
}

/** Indian mobile numbers: 10 digits starting 6–9, with or without +91. Returns E.164 or null. */
export function normalisePhone(raw) {
  const d = String(raw || '').replace(/[^\d+]/g, '').replace(/^\+?91(?=\d{10}$)/, '').replace(/^0(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(d) ? `+91${d}` : null;
}
export const validEmail = (e) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/.test(String(e || '').trim());

/** Friendly text for Supabase Auth errors (rate limits, expired codes, provider off). */
export function authErrorText(err) {
  const m = String(err?.message || err || '').toLowerCase();
  const status = err?.status;
  if (status === 429 || m.includes('rate limit') || m.includes('security purposes')) return 'Too many tries. Please wait a minute and try again.';
  if (m.includes('expired') || m.includes('invalid') && m.includes('otp')) return 'That code is wrong or has expired. Ask for a new one.';
  if (m.includes('token has expired or is invalid')) return 'That code is wrong or has expired. Ask for a new one.';
  if (m.includes('provider') && (m.includes('disabled') || m.includes('not enabled'))) return 'This sign-in method is not switched on for this project yet.';
  if (m.includes('sms') && m.includes('provider')) return 'Phone codes are not configured on the server yet (an SMS provider is needed). Use email or continue as a guest.';
  if (m.includes('failed to fetch') || m.includes('network')) return 'No connection. Your safety tools still work offline — try signing in later.';
  return 'Sign-in did not work. Please try again.';
}

export async function sendPhoneOtp(phone) {
  const sb = await getClient();
  const { error } = await sb.auth.signInWithOtp({ phone });
  if (error) throw error;
}
export async function verifyPhoneOtp(phone, token) {
  const sb = await getClient();
  if (!/^\d{6}$/.test(token)) throw new Error('invalid otp');
  const { data, error } = await sb.auth.verifyOtp({ phone, token, type: 'sms' });
  if (error) throw error;
  return data.session;
}
export async function sendMagicLink(email) {
  const sb = await getClient();
  const { error } = await sb.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: `${location.origin}${location.pathname}` } });
  if (error) throw error;
}
export async function signInWithApple() {
  const sb = await getClient();
  const { error } = await sb.auth.signInWithOAuth({ provider: 'apple', options: { redirectTo: `${location.origin}${location.pathname}` } });
  if (error) throw error;
}
export function continueAsGuest() { setSetting('account', { mode: 'guest', since: Date.now() }); }

/** Sign out of the account. Her on-device data (contacts, PINs, vault) stays on this device. */
export async function signOut() {
  const sb = client || (authConfigured() ? await getClient().catch(() => null) : null);
  if (sb) await sb.auth.signOut().catch(() => {});
  session = null;
  setSetting('account', { mode: 'guest', since: Date.now() });
  emit();
}

export function accountLabel() {
  const u = session?.user;
  if (u) return { mode: 'signed-in', title: settings().name || 'Signed in', sub: u.phone ? `+${u.phone}`.replace(/^\+\+/, '+') : u.email || 'Account' };
  return { mode: 'guest', title: settings().name || 'Guest', sub: authConfigured() ? 'Guest · on this device only' : 'On this device only' };
}

/** Save her profile to her account (RLS: she can only write her own row). No-op for guests / offline. */
export async function syncProfile() {
  if (!session) return { ok: false, reason: 'guest' };
  const sb = await getClient();
  const s = settings();
  const { error } = await sb.from('profiles').upsert({ id: session.user.id, name: String(s.name || '').slice(0, 80), preferred_lang: s.lang, district: s.district || null, state: s.state || null }, { onConflict: 'id' });
  return error ? { ok: false, reason: error.message } : { ok: true };
}

/** Record a consent decision (append-only on the server). Kept locally too, so guests have the same record. */
export async function recordConsent(purpose, granted, policyVersion = '2026-11') {
  const local = { ...(settings().consents || {}), [purpose]: { granted, at: Date.now(), policyVersion } };
  setSetting('consents', local);
  if (!session) return;
  const sb = await getClient();
  await sb.from('user_consents').insert({ user_id: session.user.id, purpose, granted, policy_version: policyVersion, source: 'web' });
}

/** Edge Function URL (sos / track / contact-ack). */
export const functionUrl = (name) => (SUPABASE_URL ? `${SUPABASE_URL}/functions/v1/${name}` : '');
export async function callFunction(name, body, { timeoutMs = 9000 } = {}) {
  const url = functionUrl(name);
  if (!url) return { ok: false, status: 0, data: { reason: 'not-configured' } };
  const ctl = new AbortController();
  const tm = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY }, body: JSON.stringify(body), signal: ctl.signal });
    return { ok: res.ok, status: res.status, data: await res.json().catch(() => null) };
  } catch { return { ok: false, status: 0, data: { reason: 'network' } }; } finally { clearTimeout(tm); }
}
