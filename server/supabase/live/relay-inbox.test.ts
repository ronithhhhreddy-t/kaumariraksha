// LIVE: the deployed `relay-inbox` Edge Function on STAGING, end to end, with the phone's own sealing code.
// A fictional demo device registers its relay key (anon RPC, like the app), seals a demo SOS exactly as
// apps/mobile/src/sos/relay.ts does, a "relay" posts it with 2 hops, and the server must store it as a demo
// ble_relay incident, refuse replays, tampering, unknown devices and wrong keys, and tell the relay nothing.
// The inbox public key is derived from server/supabase/.env.local's RELAY_INBOX_SECRET, so a pass also proves the
// deployed secret is that same key. The service-role key only checks and deletes this test's own synthetic rows.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { randomBytes, randomUUID } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { x25519 } from '@noble/curves/ed25519.js';
import { relay } from '../../../packages/core/src/index.ts';

const envFile = join(dirname(fileURLToPath(import.meta.url)), '..', '.env.local');
const env: Record<string, string> = existsSync(envFile)
  ? Object.fromEntries(readFileSync(envFile, 'utf8').split('\n').filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]))
  : {};
const URL = env.SUPABASE_URL, PUB = env.SUPABASE_PUBLISHABLE_KEY, SECRET = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY, INBOX = env.RELAY_INBOX_SECRET;
const ready = Boolean(URL && PUB && SECRET && INBOX);
const admin = ready ? createClient(URL, SECRET, { auth: { persistSession: false } }) : (null as unknown as SupabaseClient);
const inboxPublic = ready ? Buffer.from(x25519.getPublicKey(Buffer.from(INBOX, 'base64url'))).toString('base64url') : '';

const rest = (path: string, body: unknown) => fetch(`${URL}/rest/v1/${path}`, { method: 'POST', headers: { apikey: PUB, Authorization: `Bearer ${PUB}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const post = async (packet: unknown) => {
  const r = await fetch(`${URL}/functions/v1/relay-inbox`, { method: 'POST', headers: { apikey: PUB, 'Content-Type': 'application/json' }, body: typeof packet === 'string' ? packet : JSON.stringify(packet) });
  return { status: r.status, body: (await r.json()) as Record<string, unknown> };
};
async function newDevice() {
  const id = randomUUID(), token = `${id}.${randomBytes(24).toString('hex')}`, keys = relay.makeSigningKeys();
  const r = await rest('rpc/register_relay_key', { p_device_token: token, p_public_key: keys.public, p_platform: 'android', p_demo: true });
  expect(r.status).toBe(200);
  return { id, keys };
}
const devices: string[] = [];
const incidents: string[] = [];
const seal = (dev: { id: string; keys: { secret: string } }, incidentId: string, now = Date.now()) =>
  relay.sealSosPacket({ incidentId, kind: 'safety', silent: true, lat: 17.72, lng: 83.31, acc: 15, t: now, battery: 0.31 }, { originId: dev.id, signSecret: dev.keys.secret, inboxPublic, now });

describe.skipIf(!ready)('LIVE staging: relay-inbox (Bluetooth SOS relay, server side)', () => {
  beforeAll(async () => { // refuse to write anywhere but staging
    const { data, error } = await admin.rpc('app_environment_name');
    if (error || data !== 'staging') throw new Error(`not staging: ${error?.code ?? data}`);
  });

  it('a sealed demo SOS carried over 2 hops becomes a demo ble_relay incident; the relay learns nothing', async () => {
    const dev = await newDevice(); devices.push(dev.id);
    const incidentId = `live-relay-${randomBytes(6).toString('hex')}`; incidents.push(incidentId);
    const p = { ...seal(dev, incidentId), h: 2 }; // relays raise the (unsigned) hop count
    const r = await post(p);
    expect(r).toEqual({ status: 200, body: { ok: true, duplicate: false } });

    const { data: inc } = await admin.from('incidents').select('source, network, demo, silent, phase, device_id, last_lat').eq('id', incidentId).single();
    expect(inc).toMatchObject({ source: 'ble_relay', network: 'ble_relay', demo: true, silent: true, phase: 'active', device_id: dev.id, last_lat: 17.72 });
    const { data: ev } = await admin.from('incident_events').select('text').eq('incident_id', incidentId).like('client_event_id', 'relay:%');
    expect(ev?.[0]?.text).toContain('2 hops');

    expect(await post(p)).toEqual({ status: 200, body: { ok: true, duplicate: true } }); // same packet again: stored once
  });

  it('refuses tampering, unknown devices, a key that is not the registered one, and junk', async () => {
    const dev = await newDevice(); devices.push(dev.id);
    const good = seal(dev, `live-relay-${randomBytes(6).toString('hex')}`);
    const flip = (s: string) => (s[0] === 'A' ? 'B' : 'A') + s.slice(1);
    expect((await post({ ...good, d: flip(good.d) })).body.reason).toBe('bad_signature');

    const stranger = { id: randomUUID(), keys: relay.makeSigningKeys() }; // never registered
    const r1 = await post(seal(stranger, `live-relay-${randomBytes(6).toString('hex')}`));
    expect(r1).toMatchObject({ status: 403, body: { reason: 'unknown_device' } });

    const impostor = { id: dev.id, keys: relay.makeSigningKeys() }; // right device id, wrong key
    const r2 = await post(seal(impostor, `live-relay-${randomBytes(6).toString('hex')}`));
    expect(r2).toMatchObject({ status: 403, body: { reason: 'bad_signature' } });

    expect((await post(seal(dev, 'live-relay-old', Date.now() - 7 * 3600_000))).body.reason).toBe('expired'); // sealed 7 h ago: past the signed 6 h expiry
    expect((await post('not json')).status).toBe(400);
  });

  afterAll(async () => {
    if (!ready) return;
    const del = async (table: string, col: string, ids: string[]) => { const { error } = await admin.from(table).delete().in(col, ids); if (error) console.warn(`cleanup ${table}: ${error.code}`); };
    if (devices.length) await del('relay_packets', 'device_id', devices);
    if (incidents.length) await del('incidents', 'id', incidents);
    if (devices.length) await del('devices', 'id', devices);
  });
});
