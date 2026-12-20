// LIVE Realtime reliability tests against STAGING, as the seeded demo personas (scripts/demo-users.ts), each a real
// signed-in user with the PUBLISHABLE key: Row Level Security decides every event. The secret key is used only to
// check the environment marker. Every SOS here is demo (no SMS, no calls) and is resolved at the end.
// What it proves: acknowledgements reach the woman live; strangers and pending contacts get nothing; a contact
// whose live-location sharing is turned off stops receiving; a bad token is refused; after a disconnect the missed
// event is NOT replayed (so the apps re-read from the server — they do); sign-out stops delivery.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { randomBytes, randomUUID } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient, type SupabaseClient, type RealtimeChannel } from '@supabase/supabase-js';

const envFile = join(dirname(fileURLToPath(import.meta.url)), '..', '.env.local');
const env: Record<string, string> = existsSync(envFile)
  ? Object.fromEntries(readFileSync(envFile, 'utf8').split('\n').filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]))
  : {};
const URL = env.SUPABASE_URL, PUB = env.SUPABASE_PUBLISHABLE_KEY, SECRET = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY, PW = env.DEMO_USER_PASSWORD;
const ready = Boolean(URL && PUB && SECRET && PW);
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const T0 = Date.now();
const fn = async (name: string, body: unknown, jwt?: string) => {
  const r = await fetch(`${URL}/functions/v1/${name}`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: PUB, ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}) }, body: JSON.stringify(body) });
  return { status: r.status, body: (await r.json().catch(() => null)) as Record<string, unknown> | null };
};

type Who = 'owner' | 'contact1' | 'contact2' | 'empty';
const cl = {} as Record<Who, SupabaseClient>;
const uid = {} as Record<Who, string>;
const incidentId = `rt-${T0}`;
const device = `${randomUUID()}.${randomBytes(24).toString('hex')}`;
const loc = (i: number) => ({ lat: 17.7231 + i * 0.0004, lng: 83.3012 + i * 0.0003, acc: 9, at: Date.now() });
let trackToken = '';
let c1ContactId = '';

/** Subscribe and resolve only once the server says the Postgres listener is attached (SUBSCRIBED comes earlier). */
function listen(c: SupabaseClient, name: string, table: string, filter: string | undefined, onRow: (row: Record<string, unknown>) => void): Promise<RealtimeChannel> {
  return new Promise((res, rej) => {
    const ch = c.channel(`${name}-${T0}-${Math.random().toString(36).slice(2, 6)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table, ...(filter ? { filter } : {}) }, (p) => onRow(p.new as Record<string, unknown>))
      .on('system', {}, (m: { status?: string }) => { if (m?.status === 'ok') res(ch); });
    ch.subscribe((s, err) => { if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') rej(new Error(`${name}: ${s} ${err?.message ?? ''}`)); });
    setTimeout(() => rej(new Error(`${name}: listener not ready in 15 s`)), 15_000);
  });
}
const sosAs = (body: Record<string, unknown>) => fn('sos', { incidentId, deviceToken: device, demo: true, ...body });
async function until(check: () => boolean, ms = 15_000) { for (let t = 0; t < ms && !check(); t += 250) await sleep(250); return check(); }

describe.skipIf(!ready)('LIVE staging Realtime (demo personas)', () => {
  beforeAll(async () => {
    const admin = createClient(URL, SECRET, opts);
    const { count } = await admin.from('profiles').select('id', { count: 'exact', head: true }).eq('is_demo', true);
    if (!count) throw new Error('refusing: no demo profiles — this is not the seeded staging project');
    for (const w of ['owner', 'contact1', 'contact2', 'empty'] as Who[]) {
      cl[w] = createClient(URL, PUB, opts);
      const { data, error } = await cl[w].auth.signInWithPassword({ email: `demo.${w}@mother001.test`, password: PW });
      if (error) throw new Error(`${w}: sign-in failed (${error.message}) — run npm run seed:demo-users -- --environment staging`);
      uid[w] = data.user!.id;
      cl[w].realtime.setAuth(data.session!.access_token);
    }
    const { data: c } = await cl.owner.from('trusted_contacts').select('id, share_live_location').eq('contact_user_id', uid.contact1).single();
    c1ContactId = c!.id;
    expect(c!.share_live_location).toBe(true);
  }, 60_000);

  afterAll(async () => {
    if (!ready) return;
    await cl.owner?.from('trusted_contacts').update({ share_live_location: true }).eq('id', c1ContactId); // restore the seed
    await sosAs({ phase: 'resolved' }).catch(() => {});
    for (const w of Object.keys(cl) as Who[]) { await cl[w].removeAllChannels(); await cl[w].auth.signOut(); }
  });

  it('connect: each persona joins with her own token (system "ok" = listener attached)', async () => {
    const ch = await listen(cl.owner, 'connect', 'incidents', undefined, () => {});
    expect(ch.state).toBe('joined');
    await cl.owner.removeChannel(ch);
  });

  it('an invalid token is refused — no events with a forged JWT', async () => {
    const bad = createClient(URL, PUB, opts);
    bad.realtime.setAuth('eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.invalid');
    await expect(listen(bad, 'forged', 'incidents', undefined, () => {})).rejects.toThrow();
    await bad.removeAllChannels();
  }, 30_000);

  it('demo SOS: active contact sees it live; pending contact and a stranger see nothing', async () => {
    const got = { contact1: 0, contact2: 0, empty: 0 };
    const chans = await Promise.all((['contact1', 'contact2', 'empty'] as const).map((w) => listen(cl[w], `sos-${w}`, 'incidents', undefined, (r) => { if (r.id === incidentId) got[w]++; })));
    const jwt = (await cl.owner.auth.getSession()).data.session!.access_token;
    const r = await fn('sos', { incidentId, deviceToken: device, kind: 'safety', source: 'hold', phase: 'active', demo: true, platform: 'ios', location: loc(0), trail: [loc(0)], contacts: [{ name: 'Trusted Contact 1', phone: '+915555501001' }], wantLinks: true }, jwt);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ ok: true, demo: true });
    trackToken = String(r.body!.track ?? '').split('#/track/')[1] ?? '';
    expect(await until(() => got.contact1 > 0)).toBe(true);
    await sleep(2000);
    expect(got.contact2).toBe(0); // invitation still pending
    expect(got.empty).toBe(0);    // not her contact at all
    for (const [i, w] of (['contact1', 'contact2', 'empty'] as const).entries()) await cl[w].removeChannel(chans[i]);
  }, 60_000);

  it('acknowledgement: "I am on my way" reaches her live (once per answer); a stranger gets nothing', async () => {
    expect(trackToken.length).toBeGreaterThan(20);
    const mine: Record<string, unknown>[] = []; let stranger = 0;
    const a = await listen(cl.owner, 'ack-owner', 'acknowledgements', undefined, (r) => { if (r.incident_id === incidentId) mine.push(r); });
    const b = await listen(cl.empty, 'ack-empty', 'acknowledgements', undefined, () => { stranger++; });
    const t0 = Date.now();
    const ack = await fn('contact-ack', { token: trackToken, response: 'on_my_way' });
    expect(ack.status).toBe(200);
    expect(await until(() => mine.length > 0)).toBe(true);
    const latency = Date.now() - t0;
    await sleep(1500);
    expect(mine).toHaveLength(1);                       // one answer → one event (no duplicate delivery)
    expect(mine[0]).toMatchObject({ response: 'on_my_way', incident_id: incidentId });
    expect(stranger).toBe(0);
    expect(latency).toBeLessThan(15_000);
    console.log(`ack delivered in ${latency} ms`);
    await cl.owner.removeChannel(a); await cl.empty.removeChannel(b);
  }, 60_000);

  it('access turned off: after she stops sharing live location, the contact receives nothing more', async () => {
    let n = 0;
    const ch = await listen(cl.contact1, 'revoke', 'incidents', undefined, (r) => { if (r.id === incidentId) n++; });
    expect((await cl.owner.from('trusted_contacts').update({ share_live_location: false }).eq('id', c1ContactId)).error).toBeNull();
    await sleep(1500);
    expect((await sosAs({ phase: 'active', location: loc(5) })).status).toBe(200);
    await sleep(4000);
    expect(n).toBe(0);
    expect((await cl.contact1.from('incidents').select('id').eq('id', incidentId)).data).toHaveLength(0); // REST agrees
    expect((await cl.owner.from('trusted_contacts').update({ share_live_location: true }).eq('id', c1ContactId)).error).toBeNull();
    await sleep(1500);
    expect((await sosAs({ phase: 'active', location: loc(6) })).status).toBe(200);
    expect(await until(() => n > 0)).toBe(true);       // sharing back on → events resume, same channel
    await cl.contact1.removeChannel(ch);
  }, 60_000);

  it('disconnect → event missed → reconnect: no replay, so the app must re-read (REST has the latest)', async () => {
    let n = 0;
    await listen(cl.contact1, 'gap', 'incidents', undefined, (r) => { if (r.id === incidentId) n++; });
    cl.contact1.realtime.disconnect();
    await sleep(1000);
    expect((await sosAs({ phase: 'active', location: loc(9) })).status).toBe(200);
    await sleep(3000);
    expect(n).toBe(0);
    cl.contact1.realtime.connect();
    await sleep(5000);
    expect(n).toBe(0); // Postgres Changes does not redeliver what happened while offline
    const { data } = await cl.contact1.from('incidents').select('last_lat').eq('id', incidentId).single();
    expect(Number(data!.last_lat)).toBeCloseTo(loc(9).lat, 3); // …but a re-read after reconnect is current
    await cl.contact1.removeAllChannels();
  }, 60_000);

  it('sign-out: removing her channels stops delivery (the apps do this on sign-out and in the background)', async () => {
    let n = 0;
    const ch = await listen(cl.contact1, 'signout', 'incidents', undefined, (r) => { if (r.id === incidentId) n++; });
    await cl.contact1.removeChannel(ch);
    expect((await sosAs({ phase: 'active', location: loc(10) })).status).toBe(200);
    await sleep(4000);
    expect(n).toBe(0);
  }, 30_000);

  it('a revoked tracking link stops working for the contact page', async () => {
    const before = await fn('track', { token: trackToken });
    expect(before.status).toBe(200);
    const { data: links } = await cl.owner.from('tracking_links').select('id').eq('incident_id', incidentId).is('revoked_at', null);
    expect(links!.length).toBeGreaterThan(0);
    expect((await cl.owner.from('tracking_links').update({ revoked_at: new Date().toISOString() }).eq('incident_id', incidentId)).error).toBeNull();
    const after = await fn('track', { token: trackToken });
    expect(after.body?.ok).not.toBe(true);
    expect((await fn('contact-ack', { token: trackToken, response: 'on_my_way' })).status).toBe(403);
  });

  it('resolving ends it: the closed phase arrives live on her other devices', async () => {
    let phase = '';
    const ch = await listen(cl.owner, 'resolve', 'incidents', `id=eq.${incidentId}`, (r) => { phase = String(r.phase ?? ''); });
    expect((await sosAs({ phase: 'resolved' })).status).toBe(200);
    expect(await until(() => phase === 'resolved')).toBe(true);
    await cl.owner.removeChannel(ch);
  }, 30_000);
});
