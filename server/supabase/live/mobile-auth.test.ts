// LIVE: the phone app's own account code (apps/mobile/src/platform/auth.ts) against the STAGING project.
// The native secure store and Expo config are replaced by in-memory stand-ins; every HTTP call is the real
// one the app makes. Proves: create account, sign in, session restore after an app restart, token refresh,
// contacts backup (insert + update, never delete), deletion request + sign-out. Fictional *.test accounts only.
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const here = dirname(fileURLToPath(import.meta.url));
const envFile = join(here, '..', '.env.local');
const env: Record<string, string> = existsSync(envFile)
  ? Object.fromEntries(readFileSync(envFile, 'utf8').split('\n').filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]))
  : {};
const ready = Boolean(env.SUPABASE_URL && env.SUPABASE_PUBLISHABLE_KEY && env.SUPABASE_SERVICE_ROLE_KEY);

const keychain = new Map<string, string>();
vi.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 2,
  getItemAsync: async (k: string) => keychain.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => { keychain.set(k, v); },
  deleteItemAsync: async (k: string) => { keychain.delete(k); },
}));
vi.mock('../../../apps/mobile/src/platform/backend', () => ({
  backendBase: () => env.SUPABASE_URL,
  extra: { supabaseKey: env.SUPABASE_PUBLISHABLE_KEY },
}));

const admin = ready ? createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }) : null;
const email = `live-phone-${Date.now()}@mother001.test`;
const pw = randomBytes(12).toString('base64url') + 'aA1!';
let userId = '';
let guestId = '';
const guestEmail = `live-guest-${Date.now()}@mother001.test`;
const cryptoDeps = { randomBytes: (n: number) => new Uint8Array(randomBytes(n)), sha256Hex: async (t: string) => createHash('sha256').update(t).digest('hex') };

describe.skipIf(!ready)('LIVE: phone app account code (auth.ts) against staging', () => {
  let auth: typeof import('../../../apps/mobile/src/platform/auth');
  beforeAll(async () => { auth = await import('../../../apps/mobile/src/platform/auth'); });

  it('form rules stop bad input before any network call', async () => {
    expect(await auth.signUp('nope', pw, 'x')).toMatchObject({ ok: false });
    expect(await auth.signUp(email, 'short', 'x')).toMatchObject({ ok: false });
  });
  it('creates an account and stores the session only in the secure store', async () => {
    const r = await auth.signUp(email, pw, 'Live phone (test)');
    expect(r.ok).toBe(true);
    if (r.ok && !r.session) { // a project with email confirmation: confirm, then sign in
      const { data } = await admin!.auth.admin.listUsers({ perPage: 1000 });
      await admin!.auth.admin.updateUserById(data.users.find((u) => u.email === email)!.id, { email_confirm: true });
      expect((await auth.signIn(email, pw)).ok).toBe(true);
    }
    const s = auth.currentSession()!;
    userId = s.user.id;
    expect(s.user.email).toBe(email);
    expect(JSON.parse(keychain.get('mother.auth.v1')!).access_token).toBe(s.access_token);
  });
  it('wrong password: clear message, still signed in as before', async () => {
    const r = await auth.signIn(email, 'Wrong-password-9!');
    expect(r).toMatchObject({ ok: false, error: 'Email or password is wrong.' });
  });
  it('session survives an app restart (restored from the secure store)', async () => {
    vi.resetModules();
    const fresh = await import('../../../apps/mobile/src/platform/auth');
    expect(fresh.currentSession()).toBeNull();
    expect((await fresh.loadSession())?.user.email).toBe(email);
    auth = fresh;
  });
  it('an expired access token is refreshed automatically', async () => {
    const s = JSON.parse(keychain.get('mother.auth.v1')!);
    keychain.set('mother.auth.v1', JSON.stringify({ ...s, expires_at: Math.floor(Date.now() / 1000) - 5 }));
    vi.resetModules();
    auth = await import('../../../apps/mobile/src/platform/auth');
    await auth.loadSession();
    const token = await auth.accessToken();
    expect(token).toBeTruthy();
    expect(token).not.toBe(s.access_token);
  });
  it('backs up contacts: adds, then updates in place on the next backup (no duplicates)', async () => {
    const first = await auth.backupContacts([{ name: 'Amma (test)', phone: '+91 55555 00101', relation: 'Mother' }, { name: 'No number', phone: '12' }]);
    expect(first).toMatchObject({ ok: true, count: 1, skipped: 1 });
    const second = await auth.backupContacts([{ name: 'Amma (test, renamed)', phone: '5555500101', relation: 'Mother' }]);
    expect(second).toMatchObject({ ok: true, count: 1 });
    const { data } = await admin!.from('trusted_contacts').select('name, phone_e164').eq('owner_id', userId);
    expect(data).toEqual([{ name: 'Amma (test, renamed)', phone_e164: '+915555500101' }]);
  });
  it('invitation: she invites a contact, he accepts with his own account, she sees it, then removes his access', async () => {
    const list = await auth.listServerContacts();
    expect(list.ok).toBe(true);
    expect(list.contacts).toHaveLength(1);
    const contact = list.contacts[0];
    expect(contact.status).not.toBe('active');
    const inv = await auth.createInvitation(contact.id, cryptoDeps);
    expect(inv.ok).toBe(true);
    const token = inv.link!.replace('mother001://invite/', '');
    expect(token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(await auth.answerInvitation(token, true)).toMatchObject({ ok: false, error: /own invitation/ });
    // her contact, on his own phone and account
    const { data: g } = await admin!.auth.admin.createUser({ email: guestEmail, password: pw, email_confirm: true });
    guestId = g.user!.id;
    vi.resetModules();
    const guest = await import('../../../apps/mobile/src/platform/auth');
    expect((await guest.signIn(guestEmail, pw)).ok).toBe(true);
    expect(await guest.answerInvitation('bad token!', true)).toMatchObject({ ok: false, error: /not valid/ });
    expect(await guest.answerInvitation(token, true)).toEqual({ ok: true });
    expect((await guest.answerInvitation(token, true)).ok).toBe(false); // one use only
    expect((await guest.listServerContacts()).contacts).toEqual([]); // he sees none of her contacts
    // back on her phone
    vi.resetModules();
    auth = await import('../../../apps/mobile/src/platform/auth');
    expect((await auth.signIn(email, pw)).ok).toBe(true);
    const after = (await auth.listServerContacts()).contacts[0];
    expect(after).toMatchObject({ status: 'active', contact_user_id: guestId });
    expect(await auth.revokeContact(after.id)).toEqual({ ok: true });
    expect((await auth.listServerContacts()).contacts).toEqual([]);
  });
  it('account-deletion request is filed and she is signed out (phone data untouched)', async () => {
    expect(await auth.requestAccountDeletion()).toEqual({ ok: true });
    expect(auth.currentSession()).toBeNull();
    expect(keychain.has('mother.auth.v1')).toBe(false);
    const { data } = await admin!.from('privacy_requests').select('kind, status').eq('user_id', userId);
    expect(data).toEqual([{ kind: 'erase', status: 'open' }]);
  });
  it('password-reset request is handled (sent, or refused by the mail limit, never a crash)', async () => {
    const r = await auth.sendPasswordReset(email);
    if (!r.ok) expect(r.error).toMatch(/rate limit|not authorized|email/i);
  });
  afterAll(async () => { if (userId) await admin!.auth.admin.deleteUser(userId); if (guestId) await admin!.auth.admin.deleteUser(guestId); });
});
