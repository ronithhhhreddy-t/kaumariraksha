// Maps provider layer (server/supabase/functions/_shared/maps.ts): request validation, Mappls URL building (no key in
// the URL), polyline decoding, response normalisation, and the honesty rules (live traffic only from the traffic-aware
// resource; provider failures mapped to plain reasons). Fixtures below follow the documented Mappls response shapes;
// they are test inputs, not data shown in the app.
import { describe, it, expect } from 'vitest';
import { validRouteRequest, validNearbyRequest, mapplsRouteUrl, mapplsNearbyUrl, mapplsResource, decodePolyline, parseMapplsRoute, parseMapplsNearby, providerFailure } from '../../../server/supabase/functions/_shared/maps.ts';

const A = { lat: 17.7231, lng: 83.3012 }, B = { lat: 17.6868, lng: 83.2185 };

describe('maps provider: requests', () => {
  it('validates routes and nearby searches strictly', () => {
    expect(validRouteRequest({ from: A, to: B, mode: 'drive' })).toBe(true);
    expect(validRouteRequest({ from: A, to: B, mode: 'fly' })).toBe(false);
    expect(validRouteRequest({ from: { lat: 200, lng: 0 }, to: B, mode: 'walk' })).toBe(false);
    expect(validRouteRequest({ from: A, to: B, mode: 'walk', via: Array(9).fill(A) })).toBe(false);
    expect(validNearbyRequest({ at: A, keywords: 'police station' })).toBe(true);
    expect(validNearbyRequest({ at: A, keywords: '<script>' })).toBe(false);
    expect(validNearbyRequest({ at: A, keywords: 'cafe', radiusM: 50_000 })).toBe(false);
  });
  it('driving uses the live-traffic resource; walking cannot have traffic', () => {
    expect(mapplsResource({ from: A, to: B, mode: 'drive' })).toEqual({ resource: 'route_traffic', profile: 'driving', traffic: 'live' });
    expect(mapplsResource({ from: A, to: B, mode: 'drive', traffic: false }).traffic).toBe('none');
    expect(mapplsResource({ from: A, to: B, mode: 'walk' })).toEqual({ resource: 'route_adv', profile: 'walking', traffic: 'none' });
  });
  it('builds documented URLs (lng,lat order) and never puts a key in them', () => {
    const u = mapplsRouteUrl({ from: A, to: B, mode: 'drive', alternatives: true });
    expect(u).toMatch(/^https:\/\/route\.mappls\.com\/route\/direction\/route_traffic\/driving\/83\.301200,17\.723100;83\.218500,17\.686800\?/);
    expect(u).toContain('alternatives=2');
    expect(u).not.toMatch(/access_token|key=/);
    const n = mapplsNearbyUrl({ at: A, keywords: 'police' });
    expect(n).toMatch(/^https:\/\/search\.mappls\.com\/search\/places\/nearby\/json\?/);
    expect(n).toContain('refLocation=17.723100%2C83.301200');
    expect(n).not.toContain('access_token');
  });
});

describe('maps provider: responses', () => {
  it('decodes polyline5 and polyline6', () => {
    expect(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@', 5)).toEqual([{ lat: 38.5, lng: -120.2 }, { lat: 40.7, lng: -120.95 }, { lat: 43.252, lng: -126.453 }]);
  });
  it('normalises a route and keeps the traffic flag it was given', () => {
    const r = parseMapplsRoute({ code: 'Ok', routes: [{ distance: 5230.4, duration: 812, geometry: '_p~iF~ps|U', legs: [{ summary: 'Beach Road', steps: [{ distance: 120, duration: 30, name: 'Beach Road', maneuver: { type: 'turn', modifier: 'left' } }] }] }] }, 'live', 1);
    expect(r).toMatchObject({ ok: true, provider: 'mappls', traffic: 'live', fetchedAt: 1 });
    if (r.ok) { expect(r.routes[0]).toMatchObject({ distanceM: 5230.4, durationS: 812, summary: 'Beach Road' }); expect(r.routes[0].steps[0].instruction).toBe('turn left'); expect(r.routes[0].geometry.length).toBe(1); }
  });
  it('NoRoute, empty and malformed answers never become a route', () => {
    expect(parseMapplsRoute({ code: 'NoRoute' }, 'none')).toEqual({ ok: false, reason: 'no_route' });
    expect(parseMapplsRoute({ code: 'Ok', routes: [] }, 'none')).toEqual({ ok: false, reason: 'no_route' });
    expect(parseMapplsRoute(null, 'none')).toEqual({ ok: false, reason: 'unavailable' });
  });
  it('normalises nearby places; missing coordinates stay null (never guessed)', () => {
    const r = parseMapplsNearby({ suggestedLocations: [{ eLoc: 'ABC123', placeName: 'Dwaraka Police Station', placeAddress: 'Dwaraka Nagar, Visakhapatnam', distance: 640, mobileNo: '0891XXXXXXX', type: 'POI' }, { placeName: '' }] }, 1);
    expect(r).toMatchObject({ ok: true, places: [{ id: 'ABC123', name: 'Dwaraka Police Station', distanceM: 640, lat: null, lng: null }] });
  });
  it('provider status codes map to plain reasons (403 = quota or key restriction)', () => {
    expect(providerFailure(403)).toBe('quota');
    expect(providerFailure(400)).toBe('bad_request');
    expect(providerFailure(500)).toBe('unavailable');
  });
});

describe('maps provider: app client (proxy to our Edge Function)', () => {
  it('passes through ok results and maps failures to plain reasons; never throws', async () => {
    const { proxyMapsProvider, mapsFailureText } = await import('../src/maps-provider.ts');
    const reply = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
    const ok = proxyMapsProvider({ endpoint: 'x', headers: () => ({}), fetchImpl: reply(200, { ok: true, provider: 'mappls', traffic: 'live', routes: [], fetchedAt: 1 }) });
    expect(await ok.route({ from: A, to: B, mode: 'drive' })).toMatchObject({ ok: true, traffic: 'live' });
    const notConfigured = proxyMapsProvider({ endpoint: 'x', headers: () => ({}), fetchImpl: reply(503, { ok: false, reason: 'not_configured' }) });
    expect(await notConfigured.nearby({ at: A, keywords: 'cafe' })).toEqual({ ok: false, reason: 'not_configured' });
    const limited = proxyMapsProvider({ endpoint: 'x', headers: () => ({}), fetchImpl: reply(429, {}) });
    expect(await limited.route({ from: A, to: B, mode: 'walk' })).toEqual({ ok: false, reason: 'rate_limited' });
    const offline = proxyMapsProvider({ endpoint: 'x', headers: () => ({}), fetchImpl: (async () => { throw new Error('offline'); }) as unknown as typeof fetch });
    expect(await offline.route({ from: A, to: B, mode: 'walk' })).toEqual({ ok: false, reason: 'unavailable' });
    expect(mapsFailureText('not_configured', 'en')).toMatch(/straight-line/);
    expect(mapsFailureText('quota', 'te')).toBeTruthy();
  });
});
