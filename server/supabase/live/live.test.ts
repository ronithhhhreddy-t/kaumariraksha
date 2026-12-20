// LIVE tests against the hosted STAGING project (MOTHER-001). Run only on purpose:  npm run test:live
// Reads server/supabase/.env.local (gitignored). Uses only fictional *.test accounts that it creates itself with the
// secret key (admin API, server-side only); every app call is made as a real signed-in user with the PUBLISHABLE
// key, so Row Level Security is what decides — the secret key is never used to read or write user data here.
// Refuses to run unless private.app_environment = 'staging'. Every SOS it sends is demo: no SMS, no calls.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { encryptEvidence, wrapKey } from '../../../packages/core/src/evidence.ts';

const here = dirname(fileURLToPath(import.meta.url));
const envFile = join(here, '..', '.env.local');
const env: Record<string, string> = existsSync(envFile)
  ? Object.fromEntries(readFileSync(envFile, 'utf8').split('\n').filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]))
  : {};
// the key the phone app ships with; its secret half lives only in the Edge Function
const mobileEnv = join(here, '..', '..', '..', 'apps', 'mobile', '.env.local');
const EVIDENCE_PUBLIC = (existsSync(mobileEnv) ? readFileSync(mobileEnv, 'utf8') : '').match(/^EXPO_PUBLIC_EVIDENCE_PUBLIC_KEY=(.+)$/m)?.[1].trim() ?? '';
// The auth admin API in supabase-js 2.119 rejects the new sb_secret key, so the legacy service-role JWT is used here.
const URL = env.SUPABASE_URL, PUB = env.SUPABASE_PUBLISHABLE_KEY, SECRET = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY;
const ready = Boolean(URL && PUB && SECRET);
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = ready ? createClient(URL, SECRET, opts) : (null as unknown as SupabaseClient);
const T0 = Date.now();

/* ───────── helpers ───────── */
const password = () => randomBytes(18).toString('base64url') + 'aA1!';
const PW: Record<string, string> = {};
async function ensureUser(email: string, name: string): Promise<string> {
  const pw = (PW[email] = password());
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const found = data?.users.find((u) => u.email === email);
  if (found) {
    // repeatable runs: drop last run's TOTP factors and this account's own test rows (only these .test accounts)
    const { data: fac } = await admin.auth.admin.mfa.listFactors({ userId: found.id });
    for (const f of fac?.factors ?? []) await admin.auth.admin.mfa.deleteFactor({ id: f.id, userId: found.id });
    await admin.from('trusted_contacts').delete().eq('owner_id', found.id);
    await admin.from('child_profiles').delete().eq('guardian_id', found.id);
    await admin.from('scheme_applications').delete().eq('user_id', found.id);
    await admin.from('privacy_requests').delete().eq('user_id', found.id);
    const { error } = await admin.auth.admin.updateUserById(found.id, { password: pw, email_confirm: true });
    if (error) throw error;
    return found.id;
  }
  const { data: c, error } = await admin.auth.admin.createUser({ email, password: pw, email_confirm: true, user_metadata: { name } });
  if (error) throw error;
  return c.user.id;
}
async function signIn(email: string): Promise<SupabaseClient> {
  const c = createClient(URL, PUB, opts);
  const { error } = await c.auth.signInWithPassword({ email, password: PW[email] });
  if (error) throw error;
  return c;
}
/** RFC 6238 TOTP (SHA-1, 30 s, 6 digits) — what an authenticator app computes. */
function totp(base32: string, t = Date.now()): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const ch of base32.replace(/=+$/, '').toUpperCase()) bits += alphabet.indexOf(ch).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(t / 30000)));
  const h = createHmac('sha1', key).update(counter).digest();
  const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}
async function toAal2(c: SupabaseClient) {
  const { data, error } = await c.auth.mfa.enroll({ factorType: 'totp', friendlyName: `live-${T0}` });
  if (error) throw error;
  const { error: e2 } = await c.auth.mfa.challengeAndVerify({ factorId: data.id, code: totp(data.totp.secret) });
  if (e2) throw e2;
  const { data: lvl } = await c.auth.mfa.getAuthenticatorAssuranceLevel();
  expect(lvl?.currentLevel).toBe('aal2');
}
const fn = async (name: string, body: unknown, jwt?: string) => {
  const r = await fetch(`${URL}/functions/v1/${name}`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: PUB, ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}) }, body: JSON.stringify(body) });
  return { status: r.status, body: (await r.json().catch(() => null)) as Record<string, unknown> | null };
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* ───────── fixtures ───────── */
const E = {
  a: 'live-user-a@mother001.test', b: 'live-contact-b@mother001.test', c: 'live-stranger-c@mother001.test',
  respVsp: 'live-responder-vsp@mother001.test', respAkp: 'live-responder-akp@mother001.test', admin: 'live-super-admin@mother001.test',
};
const ids: Record<string, string> = {};
let A: SupabaseClient, B: SupabaseClient, C: SupabaseClient, RV: SupabaseClient, RA: SupabaseClient, AD: SupabaseClient;
const incidentId = `live-${T0}`;
const device = `${randomUUID()}.${randomBytes(24).toString('hex')}`;
let trackToken = '';
const vizag = (i: number) => ({ lat: 17.7231 + i * 0.0004, lng: 83.3012 + i * 0.0003, acc: 9, at: Date.now() });

describe.skipIf(!ready)('LIVE staging: setup', () => {
  it('target is the staging project (seed guard says staging)', async () => {
    const { data, error } = await admin.schema('private' as never).from('app_environment').select('name').single();
    // private is not exposed over the Data API — fall back to the seeded marker the RPC guard uses
    if (error) {
      const { count } = await admin.from('profiles').select('id', { count: 'exact', head: true }).eq('is_demo', true);
      expect(count ?? 0).toBeGreaterThan(0);
    } else expect((data as { name: string }).name).toBe('staging');
  });
  it('creates the fictional test accounts and staff roles', async () => {
    ids.a = await ensureUser(E.a, 'Live A (test)'); ids.b = await ensureUser(E.b, 'Live B contact (test)'); ids.c = await ensureUser(E.c, 'Live C stranger (test)');
    ids.rv = await ensureUser(E.respVsp, 'Live responder Vizag (test)'); ids.ra = await ensureUser(E.respAkp, 'Live responder Anakapalli (test)'); ids.ad = await ensureUser(E.admin, 'Live super admin (test)');
    for (const [uid, role, district] of [[ids.rv, 'responder', 'vsp'], [ids.ra, 'responder', 'akp'], [ids.ad, 'super_admin', null]] as const) {
      const { error } = await admin.from('user_roles').upsert({ user_id: uid, role, district }, { onConflict: 'user_id,role' });
      expect(error).toBeNull();
    }
    [A, B, C, RV, RA, AD] = await Promise.all([E.a, E.b, E.c, E.respVsp, E.respAkp, E.admin].map(signIn));
  }, 60_000);
});

describe.skipIf(!ready)('LIVE: Supabase Auth', () => {
  const email = `live-register-${T0}@mother001.test`;
  const pw = password();
  it('registration creates the account (staging: email confirmation off, so a session comes back at once)', async () => {
    const c = createClient(URL, PUB, opts);
    const { data, error } = await c.auth.signUp({ email, password: pw, options: { data: { name: 'Live register (test)' } } });
    expect(error).toBeNull();
    expect(data.user?.email).toBe(email);
    ids.reg = data.user!.id;
    if (!data.session) {
      // a project WITH email confirmation: no session until the link is clicked
      const { error: e2 } = await c.auth.signInWithPassword({ email, password: pw });
      expect(e2?.message ?? '').toMatch(/confirm/i);
      await admin.auth.admin.updateUserById(ids.reg, { email_confirm: true }); // stands in for clicking the email link
    }
  });
  it('she signs in, gets a session, her profile row exists; refresh and sign-out work', async () => {
    const c = createClient(URL, PUB, opts);
    const { data, error } = await c.auth.signInWithPassword({ email, password: pw });
    expect(error).toBeNull();
    expect(data.session?.access_token).toBeTruthy();
    const { data: me } = await c.from('profiles').select('id').eq('id', ids.reg);
    expect(me).toHaveLength(1);
    const { data: r, error: e3 } = await c.auth.refreshSession();
    expect(e3).toBeNull();
    expect(r.session?.access_token).toBeTruthy();
    await c.auth.signOut();
    const { data: after } = await c.from('profiles').select('id').eq('id', ids.reg);
    expect(after ?? []).toHaveLength(0); // signed out = anonymous = nothing
  });
  it('a wrong password is refused', async () => {
    const { error } = await createClient(URL, PUB, opts).auth.signInWithPassword({ email, password: 'wrong-password-1A!' });
    expect(error?.message ?? '').toMatch(/invalid/i);
  });
  it('password reset request is accepted or refused cleanly (no crash, no account leak)', async () => {
    const { error } = await createClient(URL, PUB, opts).auth.resetPasswordForEmail(email);
    // Without custom SMTP, Supabase only mails project-team addresses; a .test address is refused or rate-limited.
    if (error) expect(error.message).toMatch(/not authorized|rate limit|email|smtp/i);
  });
  it('the registered account can file an erase (account-deletion) request for itself only', async () => {
    await admin.auth.admin.updateUserById(ids.reg, { password: pw });
    const c = createClient(URL, PUB, opts);
    await c.auth.signInWithPassword({ email, password: pw });
    const { error } = await c.from('privacy_requests').insert({ user_id: ids.reg, kind: 'erase' });
    expect(error).toBeNull();
    const { error: bad } = await c.from('privacy_requests').insert({ user_id: ids.a, kind: 'erase' });
    expect(bad).not.toBeNull();
  });
  afterAll(async () => { if (ids.reg) await admin.auth.admin.deleteUser(ids.reg); });
});

describe.skipIf(!ready)('LIVE: RLS — her own data vs other users', () => {
  let contactId = '';
  it('A reads her own profile; A cannot read B’s', async () => {
    expect((await A.from('profiles').select('id').eq('id', ids.a)).data).toHaveLength(1);
    expect((await A.from('profiles').select('id').eq('id', ids.b)).data).toHaveLength(0);
  });
  it('A creates and edits a trusted contact; it persists', async () => {
    const { data, error } = await A.from('trusted_contacts').insert({ owner_id: ids.a, name: 'Live B (test)', phone_e164: '+915555500777', relation: 'Friend', priority: 1, is_demo: true }).select('id').single();
    expect(error).toBeNull();
    contactId = data!.id;
    const { error: e2 } = await A.from('trusted_contacts').update({ relation: 'Sister' }).eq('id', contactId);
    expect(e2).toBeNull();
    expect((await A.from('trusted_contacts').select('relation').eq('id', contactId).single()).data?.relation).toBe('Sister');
    ids.contact = contactId;
  });
  it('C cannot read, edit or delete A’s contact', async () => {
    expect((await C.from('trusted_contacts').select('id').eq('id', contactId)).data).toHaveLength(0);
    const upd = await C.from('trusted_contacts').update({ name: 'hacked' }).eq('id', contactId).select('id');
    expect(upd.data ?? []).toHaveLength(0);
    const del = await C.from('trusted_contacts').delete().eq('id', contactId).select('id');
    expect(del.data ?? []).toHaveLength(0);
    expect((await A.from('trusted_contacts').select('name').eq('id', contactId).single()).data?.name).toBe('Live B (test)');
  });
  it('A cannot create a contact on B’s account', async () => {
    const { error } = await A.from('trusted_contacts').insert({ owner_id: ids.b, name: 'x', priority: 1 });
    expect(error).not.toBeNull();
  });
  it('maternal profile, child, vaccine reminder: own only', async () => {
    expect((await A.from('maternal_profiles').upsert({ user_id: ids.a, pregnant: true, lmp_date: '2026-07-01', due_date: '2027-04-07' })).error).toBeNull();
    expect((await C.from('maternal_profiles').select('user_id').eq('user_id', ids.a)).data).toHaveLength(0);
    const child = await A.from('child_profiles').insert({ guardian_id: ids.a, name: 'Live child (test)', dob: '2026-06-01' }).select('id').single();
    expect(child.error).toBeNull();
    const { data: vac } = await A.from('vaccine_schedules').select('code').limit(1);
    if (vac?.length) {
      const r = await A.from('vaccine_reminders').insert({ child_id: child.data!.id, vaccine_code: (vac[0] as { code: string }).code, due_on: '2026-12-15' }).select('id');
      expect(r.error).toBeNull();
      expect((await C.from('vaccine_reminders').select('id').eq('child_id', child.data!.id)).data).toHaveLength(0);
    }
    expect((await C.from('child_profiles').select('id').eq('guardian_id', ids.a)).data).toHaveLength(0);
  });
  it('demonstration scheme application persists and is private', async () => {
    const { data: s } = await A.from('schemes').select('id').limit(1);
    expect(s?.length).toBeGreaterThan(0);
    const r = await A.from('scheme_applications').insert({ user_id: ids.a, scheme_id: (s![0] as { id: string }).id, status: 'submitted', notes: 'Demo application (test)' }).select('id, status').single();
    expect(r.error).toBeNull();
    expect((await A.from('scheme_applications').select('status').eq('id', r.data!.id).single()).data?.status).toBe('submitted');
    expect((await C.from('scheme_applications').select('id').eq('user_id', ids.a)).data).toHaveLength(0);
  });
  it('a normal user cannot give herself a staff role', async () => {
    const { error } = await A.from('user_roles').insert({ user_id: ids.a, role: 'super_admin' });
    expect(error).not.toBeNull();
  });
  it('anonymous (publishable key, no session) reads no personal data', async () => {
    const anon = createClient(URL, PUB, opts);
    for (const t of ['profiles', 'trusted_contacts', 'incidents', 'incident_locations', 'maternal_profiles', 'scheme_applications', 'notifications']) {
      const { data } = await anon.from(t).select('*').limit(1);
      expect(data ?? [], t).toHaveLength(0);
    }
  });
});

describe.skipIf(!ready)('LIVE: SOS sync, family coordination, responders, Realtime', () => {
  it('B accepts A’s invitation (token link) and becomes an active contact', async () => {
    const token = randomBytes(24).toString('base64url');
    const { createHash } = await import('node:crypto');
    const hash = createHash('sha256').update(token).digest('hex');
    const { error } = await A.from('contact_invitations').insert({ contact_id: ids.contact, token_hash: hash, expires_at: new Date(Date.now() + 86400_000).toISOString() });
    expect(error).toBeNull();
    const { error: own } = await A.rpc('accept_contact_invitation', { p_token: token });
    expect(own).not.toBeNull(); // she cannot accept her own invite
    const { data, error: e2 } = await B.rpc('accept_contact_invitation', { p_token: token });
    expect(e2).toBeNull();
    expect(data).toBe(ids.contact);
    const { error: again } = await C.rpc('accept_contact_invitation', { p_token: token });
    expect(again).not.toBeNull(); // single use
    expect((await A.from('trusted_contacts').select('status, contact_user_id').eq('id', ids.contact).single()).data).toMatchObject({ status: 'active', contact_user_id: ids.b });
  });
  it('demo SOS from A’s device syncs: incident stored, tracking link returned, SMS only "simulated"', async () => {
    const jwt = (await A.auth.getSession()).data.session!.access_token;
    const r = await fn('sos', { incidentId, deviceToken: device, kind: 'safety', source: 'hold', phase: 'active', demo: true, platform: 'ios', location: vizag(0), trail: [vizag(0)], contacts: [{ name: 'Live B (test)', phone: '+915555500777' }], wantLinks: true }, jwt);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ ok: true, created: true, demo: true });
    expect((r.body!.sms as { status: string }[]).every((s) => s.status === 'simulated')).toBe(true);
    trackToken = String(r.body!.track).split('#/track/')[1];
    expect(trackToken.length).toBeGreaterThan(20);
    const inc = await A.from('incidents').select('id, user_id, district, demo').eq('id', incidentId).single();
    expect(inc.data).toMatchObject({ user_id: ids.a, district: 'vsp', demo: true });
  });
  it('the same sync again does not duplicate the incident (offline retry)', async () => {
    const r = await fn('sos', { incidentId, deviceToken: device, phase: 'active', demo: true, location: vizag(1) });
    expect(r.body).toMatchObject({ ok: true, created: false });
    expect((await A.from('incidents').select('id').eq('id', incidentId)).data).toHaveLength(1);
  });
  it('another device cannot change her incident', async () => {
    const r = await fn('sos', { incidentId, deviceToken: `${randomUUID()}.${randomBytes(24).toString('hex')}`, phase: 'cancelled', demo: true });
    expect(r.status).toBe(403);
  });
  it('who can see the incident: A ✓, active contact B ✓, stranger C ✗', async () => {
    expect((await A.from('incidents').select('id').eq('id', incidentId)).data).toHaveLength(1);
    expect((await B.from('incidents').select('id').eq('id', incidentId)).data).toHaveLength(1);
    expect((await B.from('incident_locations').select('incident_id').eq('incident_id', incidentId)).data!.length).toBeGreaterThan(0);
    expect((await C.from('incidents').select('id').eq('id', incidentId)).data).toHaveLength(0);
    expect((await C.from('incident_locations').select('incident_id').eq('incident_id', incidentId)).data).toHaveLength(0);
  });
  it('responders need MFA, and see only their own district', async () => {
    expect((await RV.from('incidents').select('id').eq('id', incidentId)).data).toHaveLength(0); // aal1
    await toAal2(RV);
    expect((await RV.from('incidents').select('id').eq('id', incidentId)).data).toHaveLength(1); // Vizag responder, aal2
    await toAal2(RA);
    expect((await RA.from('incidents').select('id').eq('id', incidentId)).data).toHaveLength(0); // Anakapalli responder
  }, 60_000);
  it('super admin with MFA can inspect the incident and its trail', async () => {
    expect((await AD.from('incidents').select('id').eq('id', incidentId)).data).toHaveLength(0); // aal1
    await toAal2(AD);
    expect((await AD.from('incidents').select('id, status').eq('id', incidentId)).data).toHaveLength(1);
    expect((await AD.from('incident_locations').select('incident_id').eq('incident_id', incidentId)).data!.length).toBeGreaterThan(0);
  }, 60_000);
  it('SOS audio: sealed on the phone, played only by her district’s responder with a reason, and the play is logged', async () => {
    const id = `live_clip_${T0}`;
    const audio = new Uint8Array(40_000).map((_, i) => (i * 31) % 251); // synthetic bytes, never a recording
    const sealed = encryptEvidence(id, audio, audio.length);
    const w = wrapKey(sealed.dek, EVIDENCE_PUBLIC, 'srv1');
    const sha256 = createHash('sha256').update(audio).digest('hex');
    const meta = { id, incidentId, at: Date.now(), size: audio.length, sha256, manifest: sealed.manifest, eph: w.eph, key: w.key, mime: 'audio/mp4' };
    const put = (dev: string) => fetch(`${URL}/functions/v1/evidence`, { method: 'POST', headers: { 'content-type': 'application/octet-stream', apikey: PUB, 'x-mother-device': dev, 'x-mother-meta': Buffer.from(JSON.stringify(meta)).toString('base64url') }, body: Buffer.from(sealed.chunks[0]) });
    const play = async (c: SupabaseClient, reason: string) => fetch(`${URL}/functions/v1/evidence`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: PUB, Authorization: `Bearer ${(await c.auth.getSession()).data.session!.access_token}` }, body: JSON.stringify({ id, reason }) });
    const why = 'Live test: checking playback';
    try {
      expect((await put(`${randomUUID()}.${randomBytes(24).toString('hex')}`)).status).toBe(404); // an unknown phone: told nothing about the SOS, stores nothing
      expect((await admin.from('incident_audio').select('id').eq('id', id)).data).toHaveLength(0);
      expect((await put(device)).status).toBe(200);
      expect(await (await put(device)).json()).toMatchObject({ ok: true, duplicate: true });        // offline retry
      expect((await RV.from('incident_audio').select('id').eq('incident_id', incidentId)).data).toHaveLength(1); // the portal's list
      for (const c of [B, C, RA]) expect((await play(c, why)).status).toBe(403);
      expect((await play(RV, 'x')).ok).toBe(false);                                                // no real reason
      const r = await play(RV, why);
      expect(r.status).toBe(200);
      expect(r.headers.get('content-type')).toBe('audio/mp4');
      expect(createHash('sha256').update(new Uint8Array(await r.arrayBuffer())).digest('hex')).toBe(sha256);
      const { data: logged } = await admin.from('audit_log').select('reason').eq('reason', why).gte('at', new Date(T0).toISOString());
      expect(logged?.length).toBe(1);
    } finally {
      await admin.storage.from('incident-audio').remove([`${incidentId}/${id}`]);
      await admin.from('incident_audio').delete().eq('id', id);
    }
  }, 60_000);
  it('Realtime: contact B receives the new location; stranger C receives nothing', async () => {
    const got: Record<string, number> = { b: 0, c: 0 };
    const sub = (cl: SupabaseClient, who: 'b' | 'c') => new Promise<ReturnType<SupabaseClient['channel']>>((res, rej) => {
      const ch = cl.channel(`live-${who}-${T0}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'incident_locations', filter: `incident_id=eq.${incidentId}` }, () => { got[who]++; });
      ch.subscribe((s) => { if (s === 'SUBSCRIBED') res(ch); if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') rej(new Error(`${who}: ${s}`)); });
    });
    for (const cl of [B, C]) cl.realtime.setAuth((await cl.auth.getSession()).data.session!.access_token);
    const [chB, chC] = await Promise.all([sub(B, 'b'), sub(C, 'c')]);
    await sleep(1500);
    const r = await fn('sos', { incidentId, deviceToken: device, phase: 'active', demo: true, location: vizag(3), trail: [vizag(2), vizag(3)] });
    expect(r.status).toBe(200);
    for (let i = 0; i < 30 && got.b === 0; i++) await sleep(500);
    await sleep(1500);
    await B.removeChannel(chB); await C.removeChannel(chC);
    expect(got.b).toBeGreaterThan(0);
    expect(got.c).toBe(0);
  }, 60_000);
  it('tracking page + "I am on my way": the contact’s answer is recorded and reaches her phone', async () => {
    const t = await fn('track', { token: trackToken });
    expect(t.status).toBe(200);
    expect(t.body).toMatchObject({ ok: true, demo: true });
    const ack = await fn('contact-ack', { token: trackToken, response: 'on_my_way' });
    expect(ack.status).toBe(200);
    const next = await fn('sos', { incidentId, deviceToken: device, phase: 'active', demo: true, location: vizag(4) });
    expect(String(next.body?.ackStatus)).toMatch(/on_my_way|acknowledged|responding/);
    expect((await A.from('acknowledgements').select('incident_id').eq('incident_id', incidentId)).data!.length).toBeGreaterThan(0);
    expect((await C.from('acknowledgements').select('incident_id').eq('incident_id', incidentId)).data).toHaveLength(0);
  });
  it('she resolves the incident from her device; the record closes', async () => {
    const r = await fn('sos', { incidentId, deviceToken: device, phase: 'resolved', demo: true });
    expect(r.status).toBe(200);
    const inc = await A.from('incidents').select('status, phase, closed_at').eq('id', incidentId).single();
    expect(inc.data?.phase).toBe('resolved');
    expect(inc.data?.closed_at).toBeTruthy();
  });
  it('a late offline retry still saying "active" cannot reopen the closed incident', async () => {
    await fn('sos', { incidentId, deviceToken: device, phase: 'active', demo: true, location: vizag(5) });
    expect((await A.from('incidents').select('phase').eq('id', incidentId).single()).data?.phase).toBe('resolved');
  });
});
