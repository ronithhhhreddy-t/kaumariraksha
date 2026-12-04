// LIVE security tests for trusted-contact invitations against the STAGING project (npm run test:live).
// Three fictional accounts it creates and deletes itself: O (owner), K (her contact), X (a stranger).
// Every app call is a signed-in user with the PUBLISHABLE key, so Row Level Security decides. The secret key is
// used only to create/delete these accounts and to age one invitation past its expiry (a clock stand-in).
// Every SOS is demo: no SMS, no calls.
import { describe, it, expect, afterAll } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const here = dirname(fileURLToPath(import.meta.url));
const envFile = join(here, '..', '.env.local');
const env: Record<string, string> = existsSync(envFile)
  ? Object.fromEntries(readFileSync(envFile, 'utf8').split('\n').filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]))
  : {};
const URL = env.SUPABASE_URL, PUB = env.SUPABASE_PUBLISHABLE_KEY, SECRET = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY;
const ready = Boolean(URL && PUB && SECRET);
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = ready ? createClient(URL, SECRET, opts) : (null as unknown as SupabaseClient);
const T0 = Date.now();
const pw = randomBytes(18).toString('base64url') + 'aA1!';
const ids: Record<string, string> = {};
let O: SupabaseClient, K: SupabaseClient, X: SupabaseClient;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const token = () => randomBytes(24).toString('base64url'); // what the app sends: 192 random bits
const hash = (t: string) => createHash('sha256').update(t).digest('hex');
const invite = (cl: SupabaseClient, contactId: string, t: string, days = 7) => cl.from('contact_invitations').insert({ contact_id: contactId, token_hash: hash(t), expires_at: new Date(Date.now() + days * 86400_000).toISOString() });
const accept = (cl: SupabaseClient, t: string, yes = true) => cl.rpc('accept_contact_invitation', { p_token: t, p_accept: yes });
const fn = async (name: string, body: unknown, jwt?: string) => {
  const r = await fetch(`${URL}/functions/v1/${name}`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: PUB, ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}) }, body: JSON.stringify(body) });
  return { status: r.status, body: (await r.json().catch(() => null)) as Record<string, unknown> | null };
};
async function user(tag: string): Promise<[string, SupabaseClient]> {
  const email = `live-inv-${tag}-${T0}@mother001.test`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: pw, email_confirm: true, user_metadata: { name: `Live inv ${tag} (test)` } });
  if (error) throw error;
  const c = createClient(URL, PUB, opts);
  const { error: e2 } = await c.auth.signInWithPassword({ email, password: pw });
  if (e2) throw e2;
  return [data.user.id, c];
}
const incidentId = `live-inv-${T0}`;
const device = `${randomUUID()}.${randomBytes(24).toString('hex')}`;
const at = (i: number) => ({ lat: 17.7231 + i * 0.0004, lng: 83.3012 + i * 0.0003, acc: 9, at: Date.now() });

describe.skipIf(!ready)('LIVE: trusted-contact invitation security (two real accounts + a stranger)', () => {
  it('setup: owner O with two contacts, contact K, stranger X', async () => {
    [[ids.o, O], [ids.k, K], [ids.x, X]] = await Promise.all(['owner', 'contact', 'stranger'].map(user));
    const { data, error } = await O.from('trusted_contacts').insert([
      { owner_id: ids.o, name: 'K (test)', phone_e164: '+915555500771', priority: 1 },
      { owner_id: ids.o, name: 'Other (test)', phone_e164: '+915555500772', priority: 2 },
    ]).select('id, name');
    expect(error).toBeNull();
    ids.ck = data!.find((x) => x.name === 'K (test)')!.id; ids.co = data!.find((x) => x.name === 'Other (test)')!.id;
  }, 60_000);

  it('only the owner can invite, and not for longer than 14 days', async () => {
    expect((await invite(X, ids.ck, token())).error).not.toBeNull();       // stranger, her contact
    expect((await invite(K, ids.ck, token())).error).not.toBeNull();       // the contact himself
    expect((await invite(O, ids.ck, token(), 30)).error).not.toBeNull();   // 30-day link
    expect((await O.from('contact_invitations').insert({ contact_id: ids.ck, token_hash: 'not-a-hash', expires_at: new Date(Date.now() + 86400_000).toISOString() })).error).not.toBeNull();
  });

  it('an expired invitation cannot be accepted', async () => {
    const t = token();
    expect((await invite(O, ids.ck, t)).error).toBeNull();
    await admin.from('contact_invitations').update({ created_at: new Date(Date.now() - 9 * 86400_000).toISOString(), expires_at: new Date(Date.now() - 86400_000).toISOString() }).eq('token_hash', hash(t));
    const { error } = await accept(K, t);
    expect(error?.message).toMatch(/invalid or expired/);
    expect((await O.from('trusted_contacts').select('status').eq('id', ids.ck).single()).data!.status).toBe('pending');
  });

  it('a wrong token, or no sign-in, is refused', async () => {
    expect((await accept(K, token())).error).not.toBeNull();
    const anon = createClient(URL, PUB, opts);
    expect((await accept(anon, token())).error).not.toBeNull();
  });

  it('decline: K declines; the link is used up; he gets no access', async () => {
    const t = token();
    expect((await invite(O, ids.ck, t)).error).toBeNull();
    expect((await accept(K, t, false)).error).toBeNull();
    expect((await O.from('trusted_contacts').select('status, contact_user_id').eq('id', ids.ck).single()).data).toEqual({ status: 'declined', contact_user_id: null });
    expect((await accept(K, t, true)).error).not.toBeNull(); // cannot change his mind with the same link
  });

  it('two invitations for the same contact: once one is accepted, the other link is dead (no takeover by whoever holds it)', async () => {
    const first = token(), second = token();
    expect((await invite(O, ids.ck, first)).error).toBeNull();
    expect((await invite(O, ids.ck, second)).error).toBeNull();
    expect((await accept(K, first)).error).toBeNull();
    const { error } = await accept(X, second);
    expect(error, 'a leftover link for an already-answered contact must not work').not.toBeNull();
    expect((await O.from('trusted_contacts').select('status, contact_user_id').eq('id', ids.ck).single()).data).toEqual({ status: 'active', contact_user_id: ids.k });
  });

  it('K sees only his own contact row — not her other contacts, not the invitation hashes, not her profile or children', async () => {
    const { data } = await K.from('trusted_contacts').select('id');
    expect(data!.map((r) => r.id)).toEqual([ids.ck]);
    expect((await K.from('contact_invitations').select('id')).data).toEqual([]);
    expect((await K.from('maternal_profiles').select('*').eq('user_id', ids.o)).data ?? []).toEqual([]);
    expect((await K.from('child_profiles').select('*').eq('guardian_id', ids.o)).data ?? []).toEqual([]);
    // the owner sees only hashes, never a usable token
    const { data: inv } = await O.from('contact_invitations').select('token_hash').eq('contact_id', ids.ck);
    for (const r of inv!) expect(r.token_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('during her SOS: K (active) sees it, X does not', async () => {
    const jwt = (await O.auth.getSession()).data.session!.access_token;
    const r = await fn('sos', { incidentId, deviceToken: device, kind: 'safety', source: 'hold', phase: 'active', demo: true, platform: 'ios', location: at(0), trail: [at(0)], contacts: [{ name: 'K (test)', phone: '+915555500771' }] }, jwt);
    expect(r.status).toBe(200);
    expect((await K.from('incidents').select('id').eq('id', incidentId)).data).toHaveLength(1);
    expect((await X.from('incidents').select('id').eq('id', incidentId)).data).toHaveLength(0);
  }, 30_000);

  it('after she removes his access: no incident, no locations, and no Realtime updates', async () => {
    expect((await O.from('trusted_contacts').delete().eq('id', ids.ck)).error).toBeNull();
    expect((await K.from('incidents').select('id').eq('id', incidentId)).data).toHaveLength(0);
    expect((await K.from('incident_locations').select('incident_id').eq('incident_id', incidentId)).data).toHaveLength(0);
    let got = 0;
    K.realtime.setAuth((await K.auth.getSession()).data.session!.access_token);
    const ch = await new Promise<ReturnType<SupabaseClient['channel']>>((res, rej) => {
      const c = K.channel(`inv-${T0}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'incident_locations', filter: `incident_id=eq.${incidentId}` }, () => { got++; });
      c.subscribe((s) => { if (s === 'SUBSCRIBED') res(c); if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') rej(new Error(s)); });
    });
    await sleep(1500);
    expect((await fn('sos', { incidentId, deviceToken: device, phase: 'active', demo: true, location: at(2), trail: [at(1), at(2)] })).status).toBe(200);
    await sleep(5000);
    await K.removeChannel(ch);
    expect(got).toBe(0);
  }, 60_000);

  afterAll(async () => {
    if (!ready) return;
    await fn('sos', { incidentId, deviceToken: device, phase: 'resolved', demo: true }).catch(() => null);
    for (const id of [ids.o, ids.k, ids.x]) if (id) await admin.auth.admin.deleteUser(id).catch(() => null);
  });
});
