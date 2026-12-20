// Synthetic demo users for the STAGING Supabase project (docs/DEMO_USER_PROVISIONING.md).
//   npm run seed:demo-users -- --environment staging     create / repair the personas and their scenarios
//   npm run verify:demo-users -- --environment staging   sign in as each persona and check data + RLS
//   node --experimental-strip-types scripts/demo-users.ts remove --environment staging --confirm-remove
//                                                        delete ONLY these synthetic accounts (never run by seed)
// Reads server/supabase/.env.local (gitignored): SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SERVICE_ROLE_KEY,
// SUPABASE_PROJECT_REF, MOTHER_STAGING_PROJECT_REF, DEMO_USER_PASSWORD. The secret key is used only for the Auth
// admin API (create / confirm accounts) and staff role assignment; every persona's own data is written through
// that persona's signed-in session with the publishable key, so RLS decides exactly as it does in the apps.
// Contact phone numbers are +91 5555 5xxxxx (no Indian mobile number starts with 5); every SOS is demo.
import { readFileSync, existsSync } from 'node:fs';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { DEMO_PERSONAS, type DemoPersonaId } from '../packages/core/src/demo-personas.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const envFile = join(root, 'server', 'supabase', '.env.local');
const env: Record<string, string> = existsSync(envFile)
  ? Object.fromEntries(readFileSync(envFile, 'utf8').split('\n').filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]))
  : {};
const mode = process.argv[2];
const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const die = (m: string): never => { console.error(`✗ ${m}`); process.exit(1); };

/* ───────── guards: staging only, never production ───────── */
if (!['seed', 'verify', 'remove', 'ids'].includes(mode ?? '')) die('usage: demo-users.ts seed|verify|remove|ids --environment staging');
if (arg('--environment') !== 'staging') die('refusing: pass --environment staging (demo users exist only on staging)');
const URL = env.SUPABASE_URL, PUB = env.SUPABASE_PUBLISHABLE_KEY, SECRET = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY;
const PASSWORD = env.DEMO_USER_PASSWORD, REF = env.SUPABASE_PROJECT_REF, STAGING_REF = env.MOTHER_STAGING_PROJECT_REF;
if (!URL || !PUB || !SECRET) die(`missing SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY / service-role key in ${envFile}`);
if (!PASSWORD || PASSWORD.length < 16) die('DEMO_USER_PASSWORD (16+ characters) is not set in server/supabase/.env.local');
if (!STAGING_REF || REF !== STAGING_REF || URL.replace(/\/+$/, '') !== `https://${STAGING_REF}.supabase.co`) die('refusing: SUPABASE_URL / SUPABASE_PROJECT_REF are not the project named in MOTHER_STAGING_PROJECT_REF');

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(URL, SECRET, opts);
{
  // the database's own marker (migration 0012). Older schema without the function: the project-ref check above stands.
  const { data, error } = await admin.rpc('app_environment_name');
  if (!error && data !== 'staging') die(`refusing: this database says it is "${data}", not staging`);
  console.log(error ? '• environment: project ref matches staging (database marker function not deployed yet)' : '• environment: database marker says staging');
}

const P = Object.fromEntries(DEMO_PERSONAS.map((p) => [p.id, p])) as Record<DemoPersonaId, (typeof DEMO_PERSONAS)[number]>;
const phone = { owner1: '+915555501001', owner2: '+915555501002', user2c1: '+915555502001', journeyc1: '+915555506001' };
const ids = {} as Record<DemoPersonaId, string>;
const clients = {} as Record<DemoPersonaId, SupabaseClient>;
const report: { persona: string; step: string; ok: boolean; note?: string }[] = [];
const note = (persona: string, step: string, ok = true, n?: string) => { report.push({ persona, step, ok, note: n }); console.log(`${ok ? '✓' : '✗'} ${persona.padEnd(9)} ${step}${n ? ` — ${n}` : ''}`); };
const must = <T>(r: { data: T; error: { message: string } | null }, what: string): T => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data; };

async function findUser(email: string) {
  for (let page = 1; page < 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const u = data.users.find((x) => x.email === email);
    if (u || data.users.length < 200) return u ?? null;
  }
  return null;
}
async function signIn(id: DemoPersonaId): Promise<SupabaseClient> {
  const c = createClient(URL, PUB, opts);
  must(await c.auth.signInWithPassword({ email: P[id].email, password: PASSWORD }), `${id} sign-in`);
  return (clients[id] = c);
}

/* ───────── seed ───────── */
async function ensureAccount(id: DemoPersonaId) {
  const p = P[id];
  const meta = { name: p.name, demo: true, persona: id };
  const found = await findUser(p.email);
  if (found) {
    if (found.user_metadata?.demo !== true) die(`${p.email} exists but is not a synthetic demo account — not touching it`);
    must(await admin.auth.admin.updateUserById(found.id, { password: PASSWORD, email_confirm: true, user_metadata: meta }), `${id} update`);
    ids[id] = found.id;
    note(id, 'account exists — password and confirmation refreshed');
  } else {
    const c = must(await admin.auth.admin.createUser({ email: p.email, password: PASSWORD, email_confirm: true, user_metadata: meta }), `${id} create`);
    ids[id] = c.user!.id;
    note(id, 'account created (email confirmed, no email or SMS sent)');
  }
}

async function seedProfile(id: DemoPersonaId) {
  const p = P[id], c = clients[id];
  const onboarding = p.onboarded ? { complete: true, path: 'full', completedAt: '2026-12-01T09:00:00Z' } : { complete: false, step: 'contacts' };
  must(await c.from('profiles').update({ name: p.name, preferred_lang: p.lang, age_group: '26-35', district: 'vsp', state: 'Andhra Pradesh', onboarding, is_demo: true }).eq('id', ids[id]), `${id} profile`);
  must(await c.from('user_preferences').upsert({ user_id: ids[id], lang: p.lang, sos_lang: p.lang, demo_mode: true, arrival_timer: true }, { onConflict: 'user_id' }), `${id} preferences`);
  note(id, `profile + preferences (${p.lang}, onboarding ${p.onboarded ? 'complete' : 'unfinished'}, demo mode on)`);
}

/** A trusted contact row owned by `owner`, optionally linked to `contact` through the real invitation flow. */
async function ensureContact(owner: DemoPersonaId, name: string, phoneE164: string, priority: number, accept: DemoPersonaId | null) {
  const c = clients[owner];
  let row = must(await c.from('trusted_contacts').select('id, status, contact_user_id').eq('owner_id', ids[owner]).eq('phone_e164', phoneE164).maybeSingle(), `${owner} contact read`);
  if (!row) row = must(await c.from('trusted_contacts').insert({ owner_id: ids[owner], name, phone_e164: phoneE164, relation: 'Family', priority, is_demo: true }).select('id, status, contact_user_id').single(), `${owner} contact insert`);
  if (!accept) {
    const open = must(await c.from('contact_invitations').select('id').eq('contact_id', row.id).is('accepted_at', null).gt('expires_at', new Date().toISOString()), `${owner} invitation read`);
    if (!open.length) {
      const token = randomBytes(24).toString('base64url'); // never stored or printed: this one is meant to stay pending
      must(await c.from('contact_invitations').insert({ contact_id: row.id, token_hash: createHash('sha256').update(token).digest('hex'), expires_at: new Date(Date.now() + 13 * 86400_000).toISOString() }), `${owner} invitation insert`); // policy cap: 14 days; re-seeding renews it
    }
    note(owner, `contact "${name}" invited, still pending`);
    return row.id as string;
  }
  if (row.status === 'active' && row.contact_user_id === ids[accept]) { note(owner, `contact "${name}" already accepted by ${accept}`); return row.id as string; }
  const token = randomBytes(24).toString('base64url');
  must(await c.from('contact_invitations').insert({ contact_id: row.id, token_hash: createHash('sha256').update(token).digest('hex'), expires_at: new Date(Date.now() + 86400_000).toISOString() }), `${owner} invitation insert`);
  must(await clients[accept].rpc('accept_contact_invitation', { p_token: token }), `${accept} accepts ${owner}'s invitation`);
  note(owner, `contact "${name}" invited and accepted by ${accept} (real invitation flow)`);
  return row.id as string;
}

async function seedTrips() {
  const vizag = (i: number) => ({ lat: 17.7231 + i * 0.0006, lng: 83.3012 + i * 0.0004 });
  // Active Journey: one walk in progress, kept current on every run so it never reads as overdue
  const j = clients.journey;
  const active = must(await j.from('trips').select('id').eq('user_id', ids.journey).eq('status', 'active').limit(1), 'journey trip read');
  const tripId = active[0]?.id ?? must(await j.from('trips').insert({ user_id: ids.journey, kind: 'walk', origin_label: 'RK Beach bus stop (demo)', destination_label: 'Home, MVP Colony (demo)', dest_lat: 17.7420, dest_lng: 83.3330, expected_arrival_at: new Date(Date.now() + 30 * 60_000).toISOString(), share_with_contacts: true }).select('id').single(), 'journey trip insert').id;
  must(await j.from('trips').update({ expected_arrival_at: new Date(Date.now() + 30 * 60_000).toISOString() }).eq('id', tripId), 'journey trip refresh');
  const now = Date.now();
  must(await j.from('trip_locations').insert([0, 1, 2].map((i) => ({ trip_id: tripId, ...vizag(i), acc: 8, at: new Date(now - (2 - i) * 60_000).toISOString() }))), 'journey trail');
  note('journey', 'active walk shared with contacts, 3 fresh trail points, arrival in 30 min');
  // Demo Woman: one completed journey for history
  const o = clients.owner;
  const done = must(await o.from('trips').select('id').eq('user_id', ids.owner).eq('status', 'arrived').limit(1), 'owner trip read');
  if (!done.length) must(await o.from('trips').insert({ user_id: ids.owner, kind: 'cab', vehicle_plate: 'AP31XX0000', vehicle_desc: 'White hatchback (demo)', origin_label: 'Office (demo)', destination_label: 'Home (demo)', started_at: '2026-12-01T18:00:00Z', ended_at: '2026-12-01T18:35:00Z', status: 'arrived', share_with_contacts: true }), 'owner trip insert');
  note('owner', 'completed cab journey in history');
}

async function seedDemoSos() {
  const incidentId = 'demo-owner-sos-1';
  const seen = must(await clients.owner.from('incidents').select('id, phase').eq('id', incidentId).maybeSingle(), 'owner incident read');
  if (seen) { note('owner', `demo SOS ${incidentId} already stored (${seen.phase})`); return; }
  const { data: s } = await clients.owner.auth.getSession();
  const device = `${randomUUID()}.${randomBytes(24).toString('hex')}`; // a fresh synthetic device credential, used once here
  const fn = async (body: unknown) => {
    const r = await fetch(`${URL}/functions/v1/sos`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: PUB, Authorization: `Bearer ${s.session!.access_token}` }, body: JSON.stringify(body) });
    return { status: r.status, body: (await r.json().catch(() => null)) as Record<string, unknown> | null };
  };
  const at = Date.now() - 3600_000;
  const loc = { lat: 17.7231, lng: 83.3012, acc: 9, at };
  const a = await fn({ incidentId, deviceToken: device, kind: 'safety', source: 'hold', phase: 'active', demo: true, platform: 'ios', location: loc, trail: [loc], contacts: [{ name: 'Trusted Contact 1', phone: phone.owner1 }] });
  if (a.status !== 200 || a.body?.demo !== true) throw new Error(`demo SOS refused: ${a.status} ${JSON.stringify(a.body)}`);
  const b = await fn({ incidentId, deviceToken: device, phase: 'resolved', demo: true });
  if (b.status !== 200) throw new Error(`demo SOS resolve refused: ${b.status}`);
  note('owner', `demo SOS ${incidentId} created through the sos function (demo: no SMS, no calls) and resolved`);
}

async function seed() {
  for (const p of DEMO_PERSONAS) await ensureAccount(p.id);
  for (const p of DEMO_PERSONAS) await signIn(p.id);
  for (const p of DEMO_PERSONAS) await seedProfile(p.id);
  // least privilege: one district-scoped responder role, assigned through the role table (never user metadata)
  must(await admin.from('user_roles').upsert({ user_id: ids.staff, role: 'responder', district: 'vsp' }, { onConflict: 'user_id,role' }), 'staff role');
  note('staff', 'responder role, Visakhapatnam only (admin portal still requires MFA)');
  // scenario: no trusted contacts — only this synthetic account's own rows, through its own session
  must(await clients.empty.from('trusted_contacts').delete().eq('owner_id', ids.empty), 'empty contacts clear');
  note('empty', 'no trusted contacts');
  await ensureContact('owner', 'Trusted Contact 1', phone.owner1, 1, 'contact1');
  await ensureContact('owner', 'Trusted Contact 2', phone.owner2, 2, null);
  const u2c = await ensureContact('user2', 'Trusted Contact 1', phone.user2c1, 1, 'contact1');
  must(await clients.user2.from('trusted_contacts').update({ share_live_location: false }).eq('id', u2c), 'user2 revoke sharing');
  note('user2', 'live location sharing with Trusted Contact 1 turned off');
  await ensureContact('journey', 'Trusted Contact 1', phone.journeyc1, 1, 'contact1');
  await seedTrips();
  await seedDemoSos();
}

/* ───────── verify: real sessions, real RLS ───────── */
async function verify() {
  for (const p of DEMO_PERSONAS) {
    const c = await signIn(p.id);
    const { data: u } = await c.auth.getUser();
    ids[p.id] = u.user!.id;
    const prof = must(await c.from('profiles').select('name, preferred_lang, onboarding').eq('id', ids[p.id]).single(), `${p.id} profile`);
    note(p.id, 'signs in with a real Supabase session', true);
    note(p.id, 'own profile loads', prof.name === p.name && prof.preferred_lang === p.lang, `${prof.name} · ${prof.preferred_lang} · onboarding ${(prof.onboarding as { complete?: boolean })?.complete ? 'complete' : 'unfinished'}`);
  }
  const count = async (c: SupabaseClient, table: string, col: string, val: string) => (await c.from(table).select('*', { count: 'exact', head: true }).eq(col, val)).count ?? -1;
  const owned = await count(clients.owner, 'trusted_contacts', 'owner_id', ids.owner);
  note('owner', 'has 2 trusted contacts', owned === 2, String(owned));
  const states = must(await clients.owner.from('trusted_contacts').select('name, status, priority, share_live_location').eq('owner_id', ids.owner).order('priority'), 'owner contacts');
  note('owner', 'contacts keep their priority order (1 → 2)', states.map((x) => x.priority).join(',') === '1,2', states.map((x) => `${x.priority}:${x.name}`).join(' '));
  note('owner', 'contact 1 accepted, contact 2 pending', states[0]?.status === 'active' && states[1]?.status === 'pending', states.map((x) => x.status).join(', '));
  note('empty', 'has no trusted contacts', (await count(clients.empty, 'trusted_contacts', 'owner_id', ids.empty)) === 0);
  note('owner', 'cannot read Demo User 2\'s profile', (await count(clients.owner, 'profiles', 'id', ids.user2)) === 0);
  note('empty', 'cannot read Demo Woman\'s contacts', (await count(clients.empty, 'trusted_contacts', 'owner_id', ids.owner)) === 0);
  note('empty', 'cannot read Demo Woman\'s incidents', (await count(clients.empty, 'incidents', 'user_id', ids.owner)) === 0);
  note('contact1', 'sees the contact row Demo Woman shared with her', (await count(clients.contact1, 'trusted_contacts', 'owner_id', ids.owner)) === 1);
  note('contact1', 'sees Demo Woman\'s demo SOS (active contact, sharing on)', (await count(clients.contact1, 'incidents', 'user_id', ids.owner)) >= 1);
  const u2 = must(await clients.user2.from('trusted_contacts').select('status, share_live_location').eq('owner_id', ids.user2), 'user2 contacts');
  note('user2', 'her accepted contact has live location OFF', u2.length === 1 && u2[0].status === 'active' && u2[0].share_live_location === false);
  note('contact1', 'does NOT see Demo User 2\'s incidents (sharing off)', (await count(clients.contact1, 'incidents', 'user_id', ids.user2)) === 0);
  note('contact1', 'cannot read Demo Woman\'s profile', (await count(clients.contact1, 'profiles', 'id', ids.owner)) === 0);
  note('contact2', 'pending contact sees nothing of Demo Woman', (await count(clients.contact2, 'trusted_contacts', 'owner_id', ids.owner)) === 0 && (await count(clients.contact2, 'incidents', 'user_id', ids.owner)) === 0);
  const trip = must(await clients.journey.from('trips').select('id, status').eq('user_id', ids.journey).eq('status', 'active').limit(1), 'journey trip');
  note('journey', 'has an active journey', trip.length === 1);
  if (trip.length) note('contact1', 'sees Active Journey\'s live trail', (await count(clients.contact1, 'trip_locations', 'trip_id', trip[0].id)) > 0);
  if (trip.length) note('owner', 'cannot see Active Journey\'s trail (not her contact)', (await count(clients.owner, 'trip_locations', 'trip_id', trip[0].id)) === 0);
  note('staff', 'without MFA (aal1) sees no incidents', (await count(clients.staff, 'incidents', 'user_id', ids.owner)) === 0);
  const r = await clients.owner.rpc('app_environment_name');
  note('owner', 'cannot call the environment guard', Boolean(r.error));
  if (trip.length) await verifyRealtime(trip[0].id);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const joined = (ch: ReturnType<SupabaseClient['channel']>, onJoin?: () => Promise<unknown>) => new Promise<string>((res) => {
  const t = setTimeout(() => res('TIMED_OUT'), 12_000);
  ch.subscribe(async (st) => { if (st === 'SUBSCRIBED') await onJoin?.(); if (st !== 'CLOSED') { clearTimeout(t); res(st); } });
});

/** Live Realtime as the apps use it: Postgres Changes under RLS, and Presence on the private circle channel. */
async function verifyRealtime(tripId: string) {
  for (const id of ['owner', 'contact1', 'empty'] as const) clients[id].realtime.setAuth((await clients[id].auth.getSession()).data.session!.access_token);
  // 1. a new journey point reaches her trusted contact live, and nobody else
  const hits = { contact1: 0, owner: 0 };
  const ready = { contact1: false, owner: false };
  const chs = (['contact1', 'owner'] as const).map((id) => clients[id].channel(`verify-trip-${id}-${Date.now()}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'trip_locations', filter: `trip_id=eq.${tripId}` }, () => { hits[id]++; })
    .on('system', {}, (m: { status?: string }) => { if (m.status === 'ok') ready[id] = true; }));
  const sts = await Promise.all(chs.map((ch) => joined(ch)));
  note('contact1', 'Realtime channel joins', sts[0] === 'SUBSCRIBED', sts[0]);
  // SUBSCRIBED comes before the database listener is attached: wait for "Subscribed to PostgreSQL"
  for (let i = 0; i < 20 && !(ready.contact1 && ready.owner); i++) await sleep(500);
  must(await clients.journey.from('trip_locations').insert({ trip_id: tripId, lat: 17.7251, lng: 83.3026, acc: 8, at: new Date().toISOString() }), 'journey live point');
  for (let i = 0; i < 20 && !hits.contact1; i++) await sleep(500);
  await sleep(1500);
  note('contact1', 'receives Active Journey\'s new point live (Postgres Changes)', hits.contact1 > 0, `${hits.contact1} event(s)`);
  note('owner', 'receives nothing from a journey she was not shared', hits.owner === 0, `${hits.owner} event(s)`);
  await clients.contact1.removeChannel(chs[0]); await clients.owner.removeChannel(chs[1]);
  // 2. Presence on the private circle channel (migration 0012): owner + her active contact; a stranger is refused
  const deployed = !(await admin.rpc('app_environment_name')).error;
  if (!deployed) { note('owner', 'circle Presence', true, 'SKIPPED: migration 0012 is not on staging yet'); return; }
  const topic = `circle:${ids.owner}`;
  // a presence listener must be bound BEFORE subscribe, or the client joins without presence and the server
  // checks broadcast access instead (which circles never grant) — the apps bind it the same way
  const circle = (id: 'owner' | 'contact1' | 'empty') => clients[id].channel(topic, { config: { private: true, presence: { key: ids[id] } } }).on('presence', { event: 'sync' }, () => {});
  const [o, c1, e] = [circle('owner'), circle('contact1'), circle('empty')];
  const [so, sc] = await Promise.all([joined(o, () => o.track({ at: Date.now() })), joined(c1, () => c1.track({ at: Date.now() }))]);
  const se = await joined(e);
  await sleep(2500);
  const seen = Object.keys(o.presenceState());
  note('owner', 'joins her private circle channel', so === 'SUBSCRIBED', so);
  note('contact1', 'joins Demo Woman\'s circle (active contact)', sc === 'SUBSCRIBED', sc);
  note('owner', 'sees Trusted Contact 1 online (Presence)', seen.includes(ids.contact1), `${seen.length} online`);
  const payload = Object.values(o.presenceState()).flat()[0] as Record<string, unknown> | undefined;
  note('owner', 'Presence carries no location', Boolean(payload) && !('lat' in payload!) && !('lng' in payload!), Object.keys(payload ?? {}).join(','));
  note('empty', 'stranger is refused the circle channel', se !== 'SUBSCRIBED', se);
  for (const [id, ch] of [['owner', o], ['contact1', c1], ['empty', e]] as const) await clients[id].removeChannel(ch);
}

async function remove() {
  if (!process.argv.includes('--confirm-remove')) die('refusing: removal deletes the synthetic demo accounts; add --confirm-remove to proceed');
  for (const p of DEMO_PERSONAS) {
    const u = await findUser(p.email);
    if (!u) { note(p.id, 'not present'); continue; }
    if (u.user_metadata?.demo !== true) { note(p.id, 'not a synthetic demo account — left alone', false); continue; }
    must(await admin.auth.admin.deleteUser(u.id), `${p.id} delete`); // cascades only to this account's own rows
    note(p.id, 'deleted');
  }
}

try {
  if (mode === 'seed') await seed();
  else if (mode === 'verify') await verify();
  else if (mode === 'ids') { // for UI end-to-end tests: persona → expected Supabase user id (no secrets)
    const out: Record<string, string> = {};
    for (const p of DEMO_PERSONAS) out[p.id] = (await findUser(p.email))?.id ?? '';
    console.log(JSON.stringify(out));
    process.exit(0);
  }
  else await remove();
} catch (e) {
  note('-', 'stopped', false, e instanceof Error ? e.message : String(e));
}
for (const c of Object.values(clients)) await c.auth.signOut().catch(() => {});
const failed = report.filter((x) => !x.ok).length;
console.log(`\n${mode}: ${report.length - failed} ok, ${failed} failed`);
process.exit(failed ? 1 : 0);
