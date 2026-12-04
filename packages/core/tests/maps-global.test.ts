// Global provider layer: provider choice by capability and region, TomTom and public-OSM request builders and
// parsers, honest traffic labels, and the navigation / route-safety helpers. Fixtures follow the documented response
// shapes (TomTom calculateRoute and search, OSRM v1, Nominatim jsonv2, Overpass json). They are test inputs, not data
// shown in the app.
import { describe, it, expect } from 'vitest';
import {
  pickRouteProvider, pickPlacesProvider, routeCandidates, plausibleKey, tryNextProvider, validRouteRequest, validSearchRequest, validNearbyRequest, PROVIDER_CAPS,
  tomtomRouteUrl, parseTomTomRoute, tomtomNearbyUrl, parseTomTomPlaces, osrmRouteUrl, parseOsrmRoute, osrmInstruction,
  nominatimSearchUrl, parseNominatim, overpassQuery, parseOverpass, mapplsRouteUrl, providerFailure,
} from '../../../server/supabase/functions/_shared/maps.ts';
import { navProgress, rerouteCheck, assessRoute, sampleLine, formatDuration, trafficLabel, mapsFailureText } from '../src/index.ts';

const VIZAG = { lat: 17.7231, lng: 83.3012 }, BEACH = { lat: 17.7114, lng: 83.3178 };
const LONDON = { lat: 51.5072, lng: -0.1276 }, SOHO = { lat: 51.5136, lng: -0.1365 };

describe('provider choice', () => {
  it('Mappls only inside India; TomTom and OSM worldwide; first switched-on provider that supports the mode wins', () => {
    expect(pickRouteProvider({ from: VIZAG, to: BEACH, mode: 'drive' }, ['mappls', 'tomtom', 'osm'])).toBe('mappls');
    expect(pickRouteProvider({ from: LONDON, to: SOHO, mode: 'drive' }, ['mappls', 'tomtom', 'osm'])).toBe('tomtom');
    expect(pickRouteProvider({ from: LONDON, to: SOHO, mode: 'drive' }, ['mappls', 'osm'])).toBe('osm');
    expect(pickRouteProvider({ from: VIZAG, to: BEACH, mode: 'cycle' }, ['mappls', 'osm'])).toBe('osm'); // Mappls has no bicycle profile here
    expect(pickRouteProvider({ from: VIZAG, to: BEACH, mode: 'two_wheeler' }, ['osm'])).toBeNull(); // OSM has no two-wheeler profile: no fake route
    expect(pickRouteProvider({ from: VIZAG, to: BEACH, mode: 'transit' }, ['mappls', 'tomtom', 'osm'])).toBeNull();
    expect(pickRouteProvider({ from: VIZAG, to: BEACH, mode: 'drive' }, [])).toBeNull();
    expect(pickPlacesProvider(LONDON, ['mappls', 'osm'], 'places')).toBe('osm');
    expect(pickPlacesProvider(VIZAG, ['mappls', 'osm'], 'search')).toBe('osm'); // Mappls text search not wired
  });
  it('only live-traffic providers list live traffic, and OSM lists no avoid options (its server rejects them)', () => {
    expect(PROVIDER_CAPS.osm.liveTraffic).toEqual([]);
    expect(PROVIDER_CAPS.osm.avoid).toEqual([]);
    expect(PROVIDER_CAPS.apple.liveTraffic).toEqual([]);
    expect(PROVIDER_CAPS.mappls.liveTraffic).toEqual(['drive']);
  });
  it('validates new request fields', () => {
    expect(validRouteRequest({ from: VIZAG, to: BEACH, mode: 'cycle', avoid: ['tolls'], departAt: Date.now() + 60_000 })).toBe(true);
    expect(validRouteRequest({ from: VIZAG, to: BEACH, mode: 'drive', avoid: ['potholes'] })).toBe(false);
    expect(validRouteRequest({ from: VIZAG, to: BEACH, mode: 'drive', departAt: Date.now(), arriveBy: Date.now() })).toBe(false);
    expect(validSearchRequest({ at: VIZAG, query: 'Kailasagiri' })).toBe(true);
    expect(validSearchRequest({ at: VIZAG, query: 'x' })).toBe(false);
    expect(validNearbyRequest({ at: VIZAG, category: 'cafe' })).toBe(true);
    expect(validNearbyRequest({ at: VIZAG, category: 'casino' })).toBe(false);
    expect(validNearbyRequest({ at: VIZAG })).toBe(false);
  });
});

describe('misconfiguration and fallback', () => {
  it('a placeholder secret never counts as a key', () => {
    for (const bad of ['', '…', 'xxx', '<key>', 'your-tomtom-key-here', 'xxxxxxxxxxxxxxxxxxxx', 'abc def ghi jkl mno']) expect(plausibleKey(bad), bad).toBe(false);
    for (const good of ['a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6', 'xYz12345abcdeFGH6789', 'key0123456789abcdefABCDEF']) expect(plausibleKey(good), good).toBe(true);
  });
  it('lists every provider that could answer, so a failing one can hand over to the next', () => {
    expect(routeCandidates({ from: VIZAG, to: BEACH, mode: 'drive' }, ['mappls', 'tomtom', 'osm'])).toEqual(['mappls', 'tomtom', 'osm']);
    expect(routeCandidates({ from: LONDON, to: SOHO, mode: 'walk' }, ['mappls', 'tomtom', 'osm'])).toEqual(['tomtom', 'osm']);
    expect(tryNextProvider('quota')).toBe(true); expect(tryNextProvider('unavailable')).toBe(true);
    expect(tryNextProvider('no_route')).toBe(false); expect(tryNextProvider('bad_request')).toBe(false);
  });
});

describe('TomTom', () => {
  it('builds documented URLs (lat,lng:lat,lng), maps avoid/time options and never includes the key', () => {
    const u = tomtomRouteUrl({ from: LONDON, to: SOHO, mode: 'drive', alternatives: true, avoid: ['tolls', 'ferries'], departAt: Date.UTC(2026, 10, 28, 8, 0, 0) });
    expect(u).toMatch(/^https:\/\/api\.tomtom\.com\/routing\/1\/calculateRoute\/51\.507200,-0\.127600:51\.513600,-0\.136500\/json\?/);
    expect(u).toContain('traffic=true'); expect(u).toContain('maxAlternatives=2'); expect(u).toContain('avoid=tollRoads'); expect(u).toContain('avoid=ferries');
    expect(u).toContain('departAt=2026-11-28T08%3A00%3A00Z');
    expect(u).not.toMatch(/key=/);
    expect(tomtomNearbyUrl({ at: LONDON, category: 'police' })).toContain('/search/2/categorySearch/police%20station.json?');
  });
  it('parses routes; traffic is live for driving only, and delay comes from the provider', () => {
    const body = { routes: [{ summary: { lengthInMeters: 2100, travelTimeInSeconds: 540, trafficDelayInSeconds: 60 }, legs: [{ points: [{ latitude: 51.5072, longitude: -0.1276 }, { latitude: 51.5136, longitude: -0.1365 }] }], guidance: { instructions: [{ message: 'Leave from Trafalgar Square', routeOffsetInMeters: 0, travelTimeInSeconds: 0, point: { latitude: 51.5072, longitude: -0.1276 } }, { message: 'Turn right onto Charing Cross Road', routeOffsetInMeters: 800, travelTimeInSeconds: 200, maneuver: 'TURN_RIGHT', point: { latitude: 51.51, longitude: -0.13 } }] } }] };
    const r = parseTomTomRoute(body, { from: LONDON, to: SOHO, mode: 'drive' }, 1);
    expect(r).toMatchObject({ ok: true, provider: 'tomtom', traffic: 'live', fetchedAt: 1 });
    if (r.ok) { expect(r.routes[0]).toMatchObject({ distanceM: 2100, durationS: 540, trafficDelayS: 60 }); expect(r.routes[0].steps[1]).toMatchObject({ instruction: 'Turn right onto Charing Cross Road', distanceM: 1300, maneuver: 'turn right' }); }
    expect(parseTomTomRoute(body, { from: LONDON, to: SOHO, mode: 'walk' }, 1)).toMatchObject({ traffic: 'none' });
    expect(parseTomTomRoute({ error: { description: 'no route' } }, { from: LONDON, to: SOHO, mode: 'drive' })).toEqual({ ok: false, reason: 'no_route' });
  });
  it('parses places; missing coordinates stay null', () => {
    const r = parseTomTomPlaces({ results: [{ id: 'T1', dist: 320, poi: { name: 'Charing Cross Police Station', phone: '+44 20 7240 1212', categories: ['police station'] }, address: { freeformAddress: 'Agar Street, London' }, position: { lat: 51.5098, lon: -0.1236 } }, { id: 'T2', poi: { name: 'No position' } }] }, 1);
    expect(r).toMatchObject({ ok: true, places: [{ id: 'T1', name: 'Charing Cross Police Station', distanceM: 320, lat: 51.5098, source: 'tomtom' }, { id: 'T2', lat: null, lng: null }] });
  });
});

describe('public OpenStreetMap (staging / demo)', () => {
  it('uses the FOSSGIS profile for the mode and asks for no options the server rejects', () => {
    const u = osrmRouteUrl({ from: VIZAG, to: BEACH, mode: 'walk', alternatives: true, avoid: ['tolls'] });
    expect(u).toMatch(/^https:\/\/routing\.openstreetmap\.de\/routed-foot\/route\/v1\/driving\/83\.301200,17\.723100;83\.317800,17\.711400\?/);
    expect(u).not.toContain('exclude');
    expect(osrmRouteUrl({ from: VIZAG, to: BEACH, mode: 'cycle' })).toContain('/routed-bike/');
  });
  it('parses OSRM with manoeuvre positions and readable instructions; no traffic claimed', () => {
    const r = parseOsrmRoute({ code: 'Ok', routes: [{ distance: 2615, duration: 1890, geometry: '_p~iF~ps|U', legs: [{ summary: 'Beach Road', steps: [{ distance: 300, duration: 200, name: 'Beach Road', maneuver: { type: 'turn', modifier: 'left', location: [83.31, 17.72] } }] }] }] }, 'osm', 'none', 1);
    expect(r).toMatchObject({ ok: true, provider: 'osm', traffic: 'none' });
    if (r.ok) expect(r.routes[0].steps[0]).toMatchObject({ instruction: 'Turn left onto Beach Road', lat: 17.72, lng: 83.31 });
    expect(osrmInstruction({ type: 'arrive' }, '')).toBe('Arrive at your destination');
    expect(osrmInstruction({ type: 'roundabout' }, 'NH16')).toBe('At the roundabout, take the exit onto NH16');
  });
  it('Nominatim search is biased near her, not bounded; Overpass only for categories', () => {
    expect(nominatimSearchUrl({ at: VIZAG, query: 'RK Beach' })).toContain('bounded=0');
    expect(overpassQuery({ at: VIZAG, keywords: 'tea' })).toBeNull();
    expect(overpassQuery({ at: VIZAG, category: 'police', radiusM: 2000 })).toContain('nwr["amenity"="police"](around:2000,17.72310,83.30120)');
    const n = parseNominatim([{ osm_type: 'node', osm_id: 1, lat: '17.7113610', lon: '83.3177678', name: 'RK Beach', display_name: 'RK Beach, Beach Road, Visakhapatnam', category: 'highway', type: 'bus_stop', extratags: {} }], VIZAG, 1);
    expect(n).toMatchObject({ ok: true, places: [{ id: 'osm:node1', name: 'RK Beach', lat: 17.711361, source: 'osm' }] });
    const o = parseOverpass({ elements: [{ type: 'node', id: 5, lat: 17.72, lon: 83.31, tags: { amenity: 'police', name: 'Dwaraka Nagar PS', opening_hours: '24/7' } }, { type: 'way', id: 6, center: { lat: 17.73, lon: 83.30 }, tags: { amenity: 'police' } }] }, VIZAG, 1);
    expect(o).toMatchObject({ ok: true, places: [{ id: 'osm:node5', name: 'Dwaraka Nagar PS', openingHours: '24/7' }] });
    if (o.ok) expect(o.places).toHaveLength(1); // unnamed places are dropped, never named for her
  });
  it('Mappls passes avoid options as documented exclude values; 429 is a rate limit', () => {
    expect(mapplsRouteUrl({ from: VIZAG, to: BEACH, mode: 'drive', avoid: ['tolls', 'highways'] })).toContain('exclude=toll%2Cmotorway');
    expect(providerFailure(429)).toBe('rate_limited');
  });
});

describe('navigation and route safety', () => {
  const line = [{ lat: 17.7000, lng: 83.3000 }, { lat: 17.7000, lng: 83.3100 }, { lat: 17.7100, lng: 83.3100 }];
  const route = { geometry: line, distanceM: 2170, durationS: 600, steps: [
    { instruction: 'Head east', distanceM: 1060, durationS: 290, name: '', lat: 17.7, lng: 83.3 },
    { instruction: 'Turn left onto Beach Road', distanceM: 1110, durationS: 310, name: 'Beach Road', lat: 17.7, lng: 83.31 },
    { instruction: 'Arrive at your destination', distanceM: 0, durationS: 0, name: '', lat: 17.71, lng: 83.31 },
  ] };
  it('tracks progress and the next manoeuvre', () => {
    const p = navProgress(route, { lat: 17.7001, lng: 83.3050 });
    expect(p.offRouteM).toBeLessThan(20);
    expect(p.stepIndex).toBe(1);
    expect(p.nextInstruction).toBe('Turn left onto Beach Road');
    expect(p.toNextM).toBeGreaterThan(480); expect(p.toNextM).toBeLessThan(600);
    expect(p.arrived).toBe(false);
    expect(navProgress(route, { lat: 17.7099, lng: 83.3100 }).arrived).toBe(true);
  });
  it('re-routes only after sustained accurate deviation, at most every 20 s', () => {
    let s = { offCount: 0, lastRerouteAt: 0 }; let out;
    for (let i = 0; i < 2; i++) { out = rerouteCheck(s, 150, 10, 'drive', 100_000 + i * 1000); s = out.state; expect(out.reroute).toBe(false); }
    out = rerouteCheck(s, 150, 10, 'drive', 103_000); expect(out.reroute).toBe(true); s = out.state;
    for (let i = 0; i < 3; i++) { out = rerouteCheck(s, 150, 10, 'drive', 104_000 + i * 1000); s = out.state; }
    expect(out!.reroute).toBe(false); // too soon after the last one
    expect(rerouteCheck({ offCount: 2, lastRerouteAt: 0 }, 400, 120, 'walk', 999_999).reroute).toBe(false); // poor fix ignored
    expect(rerouteCheck({ offCount: 0, lastRerouteAt: 0 }, 40, 10, 'drive', 1).state.offCount).toBe(0); // jitter inside the corridor
  });
  it('assesses a route from the data the app has and says when data is limited', () => {
    expect(sampleLine(line).length).toBeGreaterThan(5);
    const help = [{ lat: 17.7002, lng: 83.3060, staffed24x7: true, type: 'police', verified: true }];
    const quiet = assessRoute(line, { reports: [], helpPoints: help, date: new Date(2026, 10, 27, 14, 0) });
    expect(quiet).toMatchObject({ helpNear: 1, verifiedHelpNear: 1, reportsNear: 0, limitedData: true });
    const late = assessRoute(line, { reports: [{ lat: 17.705, lng: 83.31, severity: 4, category: 'harassment', createdAt: Date.now() - 3600_000 }], helpPoints: [], date: new Date(2026, 10, 27, 23, 0) });
    expect(late.lowest).toBeLessThan(quiet.lowest);
    expect(late.limitedData).toBe(false);
    expect(late.reasons.join(' ')).toMatch(/Late hour/);
  });
  it('labels times honestly', () => {
    expect(formatDuration(540)).toBe('9 min'); expect(formatDuration(3900)).toBe('1 h 05 min');
    expect(trafficLabel('tomtom', 'live', 'en')).toBe('Includes live traffic');
    expect(trafficLabel('apple', 'unstated', 'en')).toMatch(/live traffic not stated/);
    expect(trafficLabel('osm', 'none', 'en')).toMatch(/No traffic data/);
    expect(mapsFailureText('unsupported_mode', 'hi')).toBeTruthy();
  });
});
