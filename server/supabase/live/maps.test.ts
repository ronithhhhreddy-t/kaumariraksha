// LIVE: the `maps` Edge Function on staging. Bad input is refused before any provider call; `caps` lists only the
// providers switched on; every route names its provider and its traffic is 'live' only from a live-traffic provider
// (Mappls driving in India, TomTom driving / two-wheeler); with no provider for a mode the answer is an honest
// reason, never an invented route. Four regions: India, United States, United Kingdom, Japan. Run: npm run test:live
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const envFile = join(dirname(fileURLToPath(import.meta.url)), '..', '.env.local');
const env: Record<string, string> = existsSync(envFile) ? Object.fromEntries(readFileSync(envFile, 'utf8').split('\n').filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()])) : {};
const ready = Boolean(env.SUPABASE_URL && env.SUPABASE_PUBLISHABLE_KEY);
const call = async (body: unknown) => { const r = await fetch(`${env.SUPABASE_URL}/functions/v1/maps`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: env.SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${env.SUPABASE_PUBLISHABLE_KEY}` }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() as Record<string, unknown> }; };
const wait = () => new Promise((r) => setTimeout(r, 1300)); // the public OSM fallback allows ~1 request/s
const A = { lat: 17.7231, lng: 83.3012 }, B = { lat: 17.6868, lng: 83.2185 };
const REGIONS = {
  india: [A, B], us: [{ lat: 40.758, lng: -73.9855 }, { lat: 40.7484, lng: -73.9857 }],
  uk: [{ lat: 51.5072, lng: -0.1276 }, { lat: 51.5136, lng: -0.1365 }], japan: [{ lat: 35.6812, lng: 139.7671 }, { lat: 35.6586, lng: 139.7454 }],
};
const LIVE_PROVIDERS = ['mappls', 'tomtom'];
const HONEST = ['not_configured', 'quota', 'unavailable', 'rate_limited', 'unsupported_mode'];

describe.skipIf(!ready)('LIVE: maps Edge Function (provider chain)', () => {
  it('refuses bad input before anything else', async () => {
    expect(await call({ op: 'route', from: { lat: 999, lng: 0 }, to: B, mode: 'drive' })).toMatchObject({ status: 400, body: { ok: false, reason: 'bad_request' } });
    expect(await call({ op: 'teleport' })).toMatchObject({ status: 400 });
  });
  it('caps lists the switched-on providers; the public OSM fallback is marked staging-only', async () => {
    const r = await call({ op: 'caps' });
    expect(r.body.ok).toBe(true);
    for (const p of r.body.providers as { id: string; stagingOnly: boolean; liveTraffic: string[] }[]) {
      if (p.id === 'osm') { expect(p.stagingOnly).toBe(true); expect(p.liveTraffic).toEqual([]); }
    }
  });
  for (const [name, [from, to]] of Object.entries(REGIONS)) {
    it(`${name}: drive and walk routes are real and honestly labelled`, async () => {
      for (const mode of ['drive', 'walk'] as const) {
        await wait();
        const r = await call({ op: 'route', from, to, mode, alternatives: true });
        if (r.body.ok) {
          const routes = r.body.routes as { distanceM: number; durationS: number; geometry: unknown[]; steps: unknown[] }[];
          expect(routes.length).toBeGreaterThan(0);
          expect(routes[0].geometry.length).toBeGreaterThan(1);
          expect(routes[0].distanceM).toBeGreaterThan(100);
          if (r.body.traffic === 'live') expect(LIVE_PROVIDERS).toContain(r.body.provider);
          if (mode === 'walk') expect(r.body.traffic).toBe('none');
        } else expect(HONEST).toContain(r.body.reason);
      }
    }, 30_000);
  }
  it('two-wheeler without a provider that supports it is refused, not faked', async () => {
    await wait();
    const r = await call({ op: 'route', from: A, to: B, mode: 'two_wheeler' });
    if (!r.body.ok) expect(HONEST).toContain(r.body.reason); else expect(LIVE_PROVIDERS).toContain(r.body.provider);
  });
  it('places: real results or an honest reason (public geocoders refuse cloud servers)', async () => {
    await wait();
    const r = await call({ op: 'search', at: A, query: 'Kailasagiri' });
    if (r.body.ok) expect(Array.isArray(r.body.places)).toBe(true); else expect(HONEST).toContain(r.body.reason);
  }, 30_000);
});
