// Maps provider layer shared by the `maps` Edge Function (Deno), the apps (via packages/core) and the tests (Node).
// Pure code: no network, no keys. Provider-neutral types + request builders and response parsers for each provider,
// and a capability table so the apps only show controls that really change the request.
//
// Providers (evidence: docs/GLOBAL_MAP_PROVIDER_EVALUATION.md):
//   apple   Apple MapKit on the iPhone (on-device; not called from here — the app maps its answer to these types)
//   mappls  Mappls / MapmyIndia (India). Route: route.mappls.com/route/direction/{resource}/{profile}/{lng,lat;…}
//           route_traffic = routes searched with LIVE traffic (India); walking only on route_adv. Nearby: search.mappls.com
//   tomtom  TomTom (global). Route: api.tomtom.com/routing/1/calculateRoute/{lat,lng:lat,lng}/json, traffic=true uses
//           live traffic (real-time traffic listed for IN, US, GB, DE on TomTom's coverage page). Search: search/2/…
//   osm     Public OpenStreetMap services, STAGING / DEMO ONLY (owner approved 27 Nov 2026): FOSSGIS OSRM routing
//           (routing.openstreetmap.de, ≤ 1 req/s, no traffic, no avoid options), Nominatim search (≤ 1 req/s, no
//           autocomplete, cache results), Overpass for nearby places (small use only).
// Keys live only in the Edge Function's secrets; URL builders here never include a key.

export type LatLng = { lat: number; lng: number };
export type TravelMode = 'drive' | 'walk' | 'cycle' | 'two_wheeler' | 'transit';
export type Avoid = 'tolls' | 'highways' | 'ferries';
export type ProviderId = 'apple' | 'google' | 'mappls' | 'tomtom' | 'osm';
/** The map the result will be drawn on. Google content may only be shown on a Google map (Maps Platform terms). */
export type MapSurface = 'apple' | 'google' | 'maplibre';
/** live: provider says the time uses current traffic · none: no traffic in this answer · unstated: provider doesn't say */
export type TrafficKind = 'live' | 'none' | 'unstated';
export type PlaceCategory = 'police' | 'hospital' | 'pharmacy' | 'restaurant' | 'cafe' | 'cinema' | 'transit' | 'park' | 'store';
export interface RouteRequest { from: LatLng; to: LatLng; via?: LatLng[]; mode: TravelMode; alternatives?: boolean; traffic?: boolean; avoid?: Avoid[]; departAt?: number; arriveBy?: number; surface?: MapSurface }
export interface RouteStep { instruction: string; distanceM: number; durationS: number; name: string; lat?: number; lng?: number; maneuver?: string }
export interface Route { distanceM: number; durationS: number; geometry: LatLng[]; summary: string; steps: RouteStep[]; trafficDelayS?: number | null; hasTolls?: boolean | null; advisories?: string[]; etaOnly?: boolean;
  /** Google: token that lets the Navigation SDK follow this exact planned route; toll estimate text when Google has one */
  routeToken?: string | null; tollText?: string | null }
export type FailReason = 'not_configured' | 'no_route' | 'rate_limited' | 'unavailable' | 'bad_request' | 'quota' | 'unsupported_mode';
export type RouteResult =
  | { ok: true; provider: ProviderId; traffic: TrafficKind; routes: Route[]; fetchedAt: number; attribution?: string }
  | { ok: false; reason: FailReason };
export interface NearbyRequest { at: LatLng; keywords?: string; category?: PlaceCategory; radiusM?: number; page?: number; surface?: MapSurface }
export interface SearchRequest { at: LatLng; query: string; limit?: number; surface?: MapSurface }
export interface DetailsRequest { id: string; surface?: MapSurface }
export interface AutocompleteRequest { at: LatLng; input: string; sessionToken: string; surface?: MapSurface }
export interface ReverseRequest { at: LatLng; surface?: MapSurface }
export interface PlacePhoto { uri: string; author: string | null; authorUri: string | null }
export interface PlaceReview { author: string; authorUri: string | null; rating: number | null; text: string; when: string }
export type DetailsResult = { ok: true; provider: ProviderId; place: Place; fetchedAt: number; attribution?: string } | { ok: false; reason: FailReason };
export type AutocompleteResult = { ok: true; provider: ProviderId; suggestions: { id: string; main: string; secondary: string }[]; fetchedAt: number } | { ok: false; reason: FailReason };
export type ReverseResult = { ok: true; provider: ProviderId; address: string; fetchedAt: number } | { ok: false; reason: FailReason };
export interface Place {
  id: string; name: string; address: string; distanceM: number | null; lat: number | null; lng: number | null; phone: string | null; type: string | null;
  category?: string | null; url?: string | null; openingHours?: string | null; source?: ProviderId;
  /** Google only, never invented: venue rating (1–5) and count, open now, weekly hours, link to the place on Google Maps, photos and reviews with their authors */
  rating?: number | null; ratingCount?: number | null; openNow?: boolean | null; hours?: string[] | null; googleMapsUri?: string | null; photos?: PlacePhoto[]; reviews?: PlaceReview[];
}
export type NearbyResult =
  | { ok: true; provider: ProviderId; places: Place[]; fetchedAt: number; attribution?: string }
  | { ok: false; reason: FailReason };

/* ───────── what each provider can really do (the app hides controls a provider would ignore) ───────── */
export interface ProviderCaps { modes: TravelMode[]; alternatives: TravelMode[]; avoid: Avoid[]; departAt: boolean; arriveBy: boolean; maxStops: number; liveTraffic: TravelMode[]; region: 'global' | 'india'; places: boolean; search: boolean; attribution: string; /** only on these maps (undefined = any) */ surfaces?: MapSurface[]; details?: boolean }
export const PROVIDER_CAPS: Record<ProviderId, ProviderCaps> = {
  google: { modes: ['drive', 'walk', 'cycle', 'two_wheeler', 'transit'], alternatives: ['drive', 'two_wheeler', 'walk', 'cycle', 'transit'], avoid: ['tolls', 'highways', 'ferries'], departAt: true, arriveBy: false, maxStops: 8, liveTraffic: ['drive', 'two_wheeler'], region: 'global', places: true, search: true, attribution: 'Google Maps', surfaces: ['google'], details: true },
  apple: { modes: ['drive', 'walk', 'cycle', 'transit'], alternatives: ['drive', 'walk', 'cycle'], avoid: ['tolls', 'highways'], departAt: true, arriveBy: true, maxStops: 8, liveTraffic: [], region: 'global', places: true, search: true, attribution: 'Apple Maps' },
  mappls: { modes: ['drive', 'walk', 'two_wheeler'], alternatives: ['drive'], avoid: ['tolls', 'highways', 'ferries'], departAt: false, arriveBy: false, maxStops: 8, liveTraffic: ['drive'], region: 'india', places: true, search: false, attribution: 'Map data © Mappls (MapmyIndia)' },
  tomtom: { modes: ['drive', 'walk', 'cycle', 'two_wheeler'], alternatives: ['drive', 'two_wheeler', 'cycle', 'walk'], avoid: ['tolls', 'highways', 'ferries'], departAt: true, arriveBy: true, maxStops: 8, liveTraffic: ['drive', 'two_wheeler'], region: 'global', places: true, search: true, attribution: '© TomTom' },
  osm: { modes: ['drive', 'walk', 'cycle'], alternatives: ['drive', 'walk', 'cycle'], avoid: [], departAt: false, arriveBy: false, maxStops: 8, liveTraffic: [], region: 'global', places: true, search: true, attribution: '© OpenStreetMap contributors · routing OSRM (FOSSGIS)' },
};
/** Rough India box (Mappls' home region). Outside it Mappls is skipped. */
export const inIndia = (p: LatLng) => p.lat >= 6 && p.lat <= 37.5 && p.lng >= 68 && p.lng <= 97.5;

/* ───────── validation (the Edge Function rejects anything else before calling a provider) ───────── */
const MODES: TravelMode[] = ['drive', 'walk', 'cycle', 'two_wheeler', 'transit'];
const AVOIDS: Avoid[] = ['tolls', 'highways', 'ferries'];
export const CATEGORIES: PlaceCategory[] = ['police', 'hospital', 'pharmacy', 'restaurant', 'cafe', 'cinema', 'transit', 'park', 'store'];
const isLatLng = (p: unknown): p is LatLng => !!p && typeof (p as LatLng).lat === 'number' && typeof (p as LatLng).lng === 'number'
  && Math.abs((p as LatLng).lat) <= 90 && Math.abs((p as LatLng).lng) <= 180 && Number.isFinite((p as LatLng).lat) && Number.isFinite((p as LatLng).lng);
const isTime = (t: unknown) => t === undefined || (typeof t === 'number' && Number.isFinite(t) && t > 1.5e12 && t < 4e12);
const TEXT = /^[\p{L}\p{N}\p{M} ;$&,.'()/#-]+$/u;
const SURFACES: MapSurface[] = ['apple', 'google', 'maplibre'];
const okSurface = (x: unknown) => x === undefined || SURFACES.includes(x as MapSurface);
export function validRouteRequest(r: unknown): r is RouteRequest {
  const x = r as RouteRequest;
  return !!x && isLatLng(x.from) && isLatLng(x.to) && MODES.includes(x.mode) && (x.via === undefined || (Array.isArray(x.via) && x.via.length <= 8 && x.via.every(isLatLng)))
    && (x.avoid === undefined || (Array.isArray(x.avoid) && x.avoid.every((a) => AVOIDS.includes(a)))) && isTime(x.departAt) && isTime(x.arriveBy) && !(x.departAt && x.arriveBy) && okSurface(x.surface);
}
export function validNearbyRequest(r: unknown): r is NearbyRequest {
  const x = r as NearbyRequest;
  const kw = x?.keywords === undefined || (typeof x.keywords === 'string' && x.keywords.trim().length > 0 && x.keywords.length <= 80 && TEXT.test(x.keywords));
  const cat = x?.category === undefined || CATEGORIES.includes(x.category);
  return !!x && isLatLng(x.at) && kw && cat && (x.keywords !== undefined || x.category !== undefined)
    && (x.radiusM === undefined || (x.radiusM >= 500 && x.radiusM <= 10_000)) && (x.page === undefined || (Number.isInteger(x.page) && x.page >= 1 && x.page <= 5)) && okSurface(x.surface);
}
export function validSearchRequest(r: unknown): r is SearchRequest {
  const x = r as SearchRequest;
  return !!x && isLatLng(x.at) && typeof x.query === 'string' && x.query.trim().length >= 2 && x.query.length <= 100 && TEXT.test(x.query) && (x.limit === undefined || (Number.isInteger(x.limit) && x.limit >= 1 && x.limit <= 20)) && okSurface(x.surface);
}
export const validDetailsRequest = (r: unknown): r is DetailsRequest => { const x = r as DetailsRequest; return !!x && typeof x.id === 'string' && /^[A-Za-z0-9_-]{10,300}$/.test(x.id) && okSurface(x.surface); };
export const validAutocompleteRequest = (r: unknown): r is AutocompleteRequest => { const x = r as AutocompleteRequest; return !!x && isLatLng(x.at) && typeof x.input === 'string' && x.input.trim().length >= 3 && x.input.length <= 100 && TEXT.test(x.input) && typeof x.sessionToken === 'string' && /^[A-Za-z0-9-]{10,64}$/.test(x.sessionToken) && okSurface(x.surface); };
export const validReverseRequest = (r: unknown): r is ReverseRequest => { const x = r as ReverseRequest; return !!x && isLatLng(x.at) && okSurface(x.surface); };

/** A provider key must look like one. Placeholders ("…", "xxx", "<key>", "your-key") count as not set, so a mistyped
 *  secret can never switch a provider on and break routing for everyone. Real Mappls / TomTom keys are long tokens. */
export function plausibleKey(k: string | null | undefined): boolean {
  const v = (k ?? '').trim();
  if (!/^[A-Za-z0-9_-]{16,}$/.test(v)) return false; // "…", "<key>", short values
  if (/^(.)\1+$/.test(v)) return false; // "xxxxxxxxxxxxxxxx"
  return !/^(your|my|placeholder|changeme|replace)[-_]?/i.test(v) || !/key/i.test(v); // "your-tomtom-key-here"
}
/** Providers that could answer this route, in order: switched on, support the mode, cover the place, allow the stops. */
const onSurface = (p: ProviderId, surface: MapSurface | undefined) => !PROVIDER_CAPS[p].surfaces || (!!surface && PROVIDER_CAPS[p].surfaces!.includes(surface));
export function routeCandidates(r: RouteRequest, enabled: ProviderId[]): ProviderId[] {
  return enabled.filter((p) => {
    const c = PROVIDER_CAPS[p];
    if (!onSurface(p, r.surface)) return false;
    if (!c.modes.includes(r.mode)) return false;
    if (c.region === 'india' && !(inIndia(r.from) && inIndia(r.to))) return false;
    return (r.via?.length ?? 0) <= c.maxStops;
  });
}
export function placesCandidates(at: LatLng, enabled: ProviderId[], need: 'places' | 'search', surface?: MapSurface): ProviderId[] {
  return enabled.filter((p) => PROVIDER_CAPS[p][need] && onSurface(p, surface) && (PROVIDER_CAPS[p].region !== 'india' || inIndia(at)));
}
export const pickRouteProvider = (r: RouteRequest, enabled: ProviderId[]): ProviderId | null => routeCandidates(r, enabled)[0] ?? null;
export const pickPlacesProvider = (at: LatLng, enabled: ProviderId[], need: 'places' | 'search', surface?: MapSurface): ProviderId | null => placesCandidates(at, enabled, need, surface)[0] ?? null;
/** The provider's own problem (key refused, quota, outage, overload): worth asking the next provider. A real "no route"
 *  or a bad request is an answer and is returned as it is. */
export const tryNextProvider = (reason: FailReason): boolean => reason === 'quota' || reason === 'unavailable' || reason === 'rate_limited';

/* ───────── shared parsing helpers ───────── */
/** Google / OSRM encoded polyline (precision 5 or 6) → points. */
export function decodePolyline(str: string, precision = 6): LatLng[] {
  const f = 10 ** precision; const out: LatLng[] = []; let i = 0, lat = 0, lng = 0;
  while (i < str.length) {
    for (const which of [0, 1]) {
      let shift = 0, result = 0, b: number;
      do { b = str.charCodeAt(i++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20 && i < str.length);
      const d = result & 1 ? ~(result >> 1) : result >> 1;
      if (which === 0) lat += d; else lng += d;
    }
    out.push({ lat: lat / f, lng: lng / f });
  }
  return out;
}
const coord = (p: LatLng) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`;

/** Plain-language instruction from an OSRM maneuver (Mappls and OSRM share this format). */
export function osrmInstruction(m: { type?: string; modifier?: string } | undefined, name: string): string {
  const onto = name ? ` onto ${name}` : '';
  const mod = m?.modifier ?? '';
  switch (m?.type) {
    case 'depart': return `Head ${name ? `along ${name}` : 'off'}`.trim();
    case 'arrive': return 'Arrive at your destination';
    case 'roundabout': case 'rotary': return `At the roundabout, take the exit${onto}`;
    case 'merge': return `Merge${onto}`;
    case 'fork': return `Keep ${mod.includes('left') ? 'left' : 'right'} at the fork${onto}`;
    case 'end of road': return `At the end of the road, turn ${mod.includes('left') ? 'left' : 'right'}${onto}`;
    case 'new name': case 'continue': return mod === 'uturn' ? `Make a U-turn${onto}` : `Continue${onto}`;
    case 'on ramp': return `Take the ramp${onto}`;
    case 'off ramp': return `Take the exit${onto}`;
    default:
      if (mod === 'uturn') return `Make a U-turn${onto}`;
      if (mod === 'straight') return `Go straight${onto}`;
      if (mod) return `Turn ${mod}${onto}`;
      return `Continue${onto}`;
  }
}

type OsrmJson = { code?: string; routes?: { distance?: number; duration?: number; geometry?: string; legs?: { summary?: string; steps?: { distance?: number; duration?: number; name?: string; maneuver?: { type?: string; modifier?: string; location?: [number, number] } }[] }[] }[] };
/** OSRM-format routes (Mappls and FOSSGIS OSRM both answer in this shape). */
export function parseOsrmRoute(json: unknown, provider: ProviderId, traffic: TrafficKind, now = Date.now()): RouteResult {
  const j = json as OsrmJson;
  if (!j || typeof j !== 'object') return { ok: false, reason: 'unavailable' };
  if (j.code && j.code.toLowerCase() !== 'ok') return { ok: false, reason: j.code === 'NoRoute' ? 'no_route' : 'unavailable' };
  const routes = (j.routes ?? []).filter((r) => typeof r.distance === 'number' && typeof r.duration === 'number' && typeof r.geometry === 'string').map((r): Route => ({
    distanceM: r.distance!, durationS: r.duration!, geometry: decodePolyline(r.geometry!, 6),
    summary: (r.legs ?? []).map((l) => l.summary ?? '').filter(Boolean).join(' · '),
    steps: (r.legs ?? []).flatMap((l) => l.steps ?? []).map((s) => ({
      instruction: provider === 'mappls' && !s.maneuver?.location ? [s.maneuver?.type, s.maneuver?.modifier].filter(Boolean).join(' ') : osrmInstruction(s.maneuver, s.name ?? ''),
      distanceM: s.distance ?? 0, durationS: s.duration ?? 0, name: s.name ?? '', maneuver: [s.maneuver?.type, s.maneuver?.modifier].filter(Boolean).join(' '),
      ...(s.maneuver?.location ? { lng: s.maneuver.location[0], lat: s.maneuver.location[1] } : {}),
    })),
    trafficDelayS: null, hasTolls: null,
  }));
  if (!routes.length) return { ok: false, reason: 'no_route' };
  return { ok: true, provider, traffic, routes, fetchedAt: now, attribution: PROVIDER_CAPS[provider].attribution };
}

/* ───────── Mappls ───────── */
export const MAPPLS_ROUTE_BASE = 'https://route.mappls.com/route/direction';
export const MAPPLS_NEARBY_BASE = 'https://search.mappls.com/search/places/nearby/json';
/** Driving with traffic → route_traffic (live, India); walking → route_adv; two-wheeler → Mappls 'biking'. */
export function mapplsResource(r: RouteRequest): { resource: 'route_adv' | 'route_traffic'; profile: 'driving' | 'walking' | 'biking'; traffic: 'live' | 'none' } {
  if (r.mode === 'walk') return { resource: 'route_adv', profile: 'walking', traffic: 'none' };
  if (r.mode === 'two_wheeler') return { resource: 'route_adv', profile: 'biking', traffic: 'none' };
  return r.traffic === false ? { resource: 'route_adv', profile: 'driving', traffic: 'none' } : { resource: 'route_traffic', profile: 'driving', traffic: 'live' };
}
export function mapplsRouteUrl(r: RouteRequest): string {
  const { resource, profile } = mapplsResource(r);
  const pts = [r.from, ...(r.via ?? []), r.to].map(coord).join(';');
  const q = new URLSearchParams({ geometries: 'polyline6', overview: 'simplified', steps: 'true', alternatives: r.alternatives ? '2' : 'false', region: 'IND' });
  const ex = (r.avoid ?? []).map((a) => (a === 'tolls' ? 'toll' : a === 'highways' ? 'motorway' : 'ferry'));
  if (ex.length) q.set('exclude', ex.join(','));
  return `${MAPPLS_ROUTE_BASE}/${resource}/${profile}/${pts}?${q}`;
}
const MAPPLS_KEYWORDS: Record<PlaceCategory, string> = { police: 'police station', hospital: 'hospital', pharmacy: 'pharmacy', restaurant: 'restaurant', cafe: 'cafe', cinema: 'cinema', transit: 'bus station', park: 'park', store: 'supermarket' };
export function mapplsNearbyUrl(r: NearbyRequest): string {
  const kw = (r.keywords ?? (r.category ? MAPPLS_KEYWORDS[r.category] : '')).trim();
  const q = new URLSearchParams({ keywords: kw, refLocation: `${r.at.lat.toFixed(6)},${r.at.lng.toFixed(6)}`, radius: String(r.radiusM ?? 2000), sortBy: 'dist:asc', page: String(r.page ?? 1), region: 'IND' });
  return `${MAPPLS_NEARBY_BASE}?${q}`;
}
/** Kept for callers of the first version: Mappls routes in OSRM format. */
export const parseMapplsRoute = (json: unknown, traffic: 'live' | 'none', now = Date.now()) => parseOsrmRoute(json, 'mappls', traffic, now);
type MapplsNearbyJson = { suggestedLocations?: { eLoc?: string; placeName?: string; placeAddress?: string; distance?: number; latitude?: number | string; longitude?: number | string; mobileNo?: string; landlineNo?: string; type?: string }[] };
const num = (v: unknown) => (v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
export function parseMapplsNearby(json: unknown, now = Date.now()): NearbyResult {
  const j = json as MapplsNearbyJson;
  if (!j || typeof j !== 'object' || !Array.isArray(j.suggestedLocations)) return { ok: false, reason: 'unavailable' };
  const places = j.suggestedLocations.filter((p) => p.placeName).map((p): Place => ({
    id: p.eLoc ?? '', name: p.placeName!, address: p.placeAddress ?? '', distanceM: num(p.distance),
    lat: num(p.latitude), lng: num(p.longitude), phone: p.mobileNo || p.landlineNo || null, type: p.type ?? null, source: 'mappls',
  }));
  return { ok: true, provider: 'mappls', places, fetchedAt: now, attribution: PROVIDER_CAPS.mappls.attribution };
}

/* ───────── TomTom ───────── */
export const TOMTOM_BASE = 'https://api.tomtom.com';
const TT_MODE: Partial<Record<TravelMode, string>> = { drive: 'car', walk: 'pedestrian', cycle: 'bicycle', two_wheeler: 'motorcycle' };
export function tomtomRouteUrl(r: RouteRequest): string {
  const pts = [r.from, ...(r.via ?? []), r.to].map((p) => `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`).join(':');
  const q = new URLSearchParams({ travelMode: TT_MODE[r.mode] ?? 'car', traffic: r.traffic === false ? 'false' : 'true', instructionsType: 'text', routeRepresentation: 'polyline', language: 'en-GB' });
  if (r.alternatives && !(r.via?.length)) q.set('maxAlternatives', '2');
  for (const a of r.avoid ?? []) q.append('avoid', a === 'tolls' ? 'tollRoads' : a === 'highways' ? 'motorways' : 'ferries');
  if (r.departAt) q.set('departAt', new Date(r.departAt).toISOString().replace(/\.\d{3}Z$/, 'Z'));
  if (r.arriveBy) q.set('arriveAt', new Date(r.arriveBy).toISOString().replace(/\.\d{3}Z$/, 'Z'));
  return `${TOMTOM_BASE}/routing/1/calculateRoute/${pts}/json?${q}`;
}
type TomTomRouteJson = { routes?: { summary?: { lengthInMeters?: number; travelTimeInSeconds?: number; trafficDelayInSeconds?: number }; legs?: { points?: { latitude: number; longitude: number }[] }[]; guidance?: { instructions?: { message?: string; street?: string; maneuver?: string; routeOffsetInMeters?: number; travelTimeInSeconds?: number; point?: { latitude: number; longitude: number } }[] }; sections?: { sectionType?: string }[] }[]; error?: { description?: string } };
/** traffic is 'live' only when traffic=true was asked for a mode TomTom routes with live traffic. */
export function parseTomTomRoute(json: unknown, r: RouteRequest, now = Date.now()): RouteResult {
  const j = json as TomTomRouteJson;
  if (!j || typeof j !== 'object' || !Array.isArray(j.routes)) return { ok: false, reason: j && (j as TomTomRouteJson).error ? 'no_route' : 'unavailable' };
  const routes = j.routes.filter((x) => x.summary && typeof x.summary.lengthInMeters === 'number' && typeof x.summary.travelTimeInSeconds === 'number').map((x): Route => {
    const ins = x.guidance?.instructions ?? [];
    return {
      distanceM: x.summary!.lengthInMeters!, durationS: x.summary!.travelTimeInSeconds!,
      geometry: (x.legs ?? []).flatMap((l) => (l.points ?? []).map((p) => ({ lat: p.latitude, lng: p.longitude }))),
      summary: '',
      steps: ins.map((s, i) => ({ instruction: s.message ?? '', distanceM: Math.max(0, (ins[i + 1]?.routeOffsetInMeters ?? x.summary!.lengthInMeters!) - (s.routeOffsetInMeters ?? 0)), durationS: Math.max(0, (ins[i + 1]?.travelTimeInSeconds ?? x.summary!.travelTimeInSeconds!) - (s.travelTimeInSeconds ?? 0)), name: s.street ?? '', maneuver: s.maneuver?.toLowerCase().replace(/_/g, ' '), ...(s.point ? { lat: s.point.latitude, lng: s.point.longitude } : {}) })),
      trafficDelayS: typeof x.summary!.trafficDelayInSeconds === 'number' ? x.summary!.trafficDelayInSeconds : null,
      hasTolls: x.sections ? x.sections.some((s) => s.sectionType === 'TOLL_ROAD' || s.sectionType === 'TOLL') : null,
    };
  });
  if (!routes.length) return { ok: false, reason: 'no_route' };
  const live = r.traffic !== false && PROVIDER_CAPS.tomtom.liveTraffic.includes(r.mode);
  return { ok: true, provider: 'tomtom', traffic: live ? 'live' : 'none', routes, fetchedAt: now, attribution: PROVIDER_CAPS.tomtom.attribution };
}
const TT_CATEGORY: Record<PlaceCategory, string> = { police: 'police station', hospital: 'hospital', pharmacy: 'pharmacy', restaurant: 'restaurant', cafe: 'cafe', cinema: 'cinema', transit: 'public transport stop', park: 'park', store: 'shop' };
export function tomtomNearbyUrl(r: NearbyRequest): string {
  const what = (r.keywords ?? (r.category ? TT_CATEGORY[r.category] : '')).trim();
  const q = new URLSearchParams({ lat: r.at.lat.toFixed(6), lon: r.at.lng.toFixed(6), radius: String(r.radiusM ?? 3000), limit: '20', openingHours: 'nextSevenDays', language: 'en-GB' });
  return `${TOMTOM_BASE}/search/2/categorySearch/${encodeURIComponent(what)}.json?${q}`;
}
export function tomtomSearchUrl(r: SearchRequest): string {
  const q = new URLSearchParams({ lat: r.at.lat.toFixed(6), lon: r.at.lng.toFixed(6), limit: String(r.limit ?? 10), typeahead: 'false', openingHours: 'nextSevenDays', language: 'en-GB' });
  return `${TOMTOM_BASE}/search/2/search/${encodeURIComponent(r.query.trim())}.json?${q}`;
}
type TomTomSearchJson = { results?: { id?: string; dist?: number; poi?: { name?: string; phone?: string; url?: string; categories?: string[]; openingHours?: { timeRanges?: { startTime?: { date?: string; hour?: number; minute?: number }; endTime?: { hour?: number; minute?: number } }[] } }; address?: { freeformAddress?: string }; position?: { lat?: number; lon?: number }; type?: string }[] };
export function parseTomTomPlaces(json: unknown, now = Date.now()): NearbyResult {
  const j = json as TomTomSearchJson;
  if (!j || typeof j !== 'object' || !Array.isArray(j.results)) return { ok: false, reason: 'unavailable' };
  const hh = (h?: number, m?: number) => (h === undefined ? '' : `${String(h).padStart(2, '0')}:${String(m ?? 0).padStart(2, '0')}`);
  const places = j.results.map((x): Place => {
    const today = x.poi?.openingHours?.timeRanges?.[0];
    return {
      id: x.id ?? '', name: x.poi?.name ?? x.address?.freeformAddress ?? '', address: x.address?.freeformAddress ?? '', distanceM: num(x.dist),
      lat: num(x.position?.lat), lng: num(x.position?.lon), phone: x.poi?.phone ?? null, type: x.type ?? null, category: x.poi?.categories?.[0] ?? null,
      url: x.poi?.url ?? null, openingHours: today ? `${today.startTime?.date ?? ''} ${hh(today.startTime?.hour, today.startTime?.minute)}–${hh(today.endTime?.hour, today.endTime?.minute)}`.trim() : null, source: 'tomtom',
    };
  }).filter((p) => p.name);
  return { ok: true, provider: 'tomtom', places, fetchedAt: now, attribution: PROVIDER_CAPS.tomtom.attribution };
}

/* ───────── OpenStreetMap public services (staging / demo only) ───────── */
export const OSRM_BASE = 'https://routing.openstreetmap.de';
const OSRM_PROFILE: Partial<Record<TravelMode, string>> = { drive: 'routed-car', walk: 'routed-foot', cycle: 'routed-bike' };
export function osrmRouteUrl(r: RouteRequest): string {
  const pts = [r.from, ...(r.via ?? []), r.to].map(coord).join(';');
  const q = new URLSearchParams({ overview: 'simplified', geometries: 'polyline6', steps: 'true', alternatives: r.alternatives && !(r.via?.length) ? 'true' : 'false' });
  return `${OSRM_BASE}/${OSRM_PROFILE[r.mode] ?? 'routed-car'}/route/v1/driving/${pts}?${q}`;
}
export function nominatimSearchUrl(r: SearchRequest): string {
  const d = 0.25; // bias to ~25 km around her; not bounded, so a named city elsewhere still works
  const q = new URLSearchParams({ q: r.query.trim(), format: 'jsonv2', limit: String(r.limit ?? 10), addressdetails: '0', extratags: '1', viewbox: `${r.at.lng - d},${r.at.lat + d},${r.at.lng + d},${r.at.lat - d}`, bounded: '0' });
  return `https://nominatim.openstreetmap.org/search?${q}`;
}
type NominatimJson = { place_id?: number; osm_type?: string; osm_id?: number; lat?: string; lon?: string; name?: string; display_name?: string; category?: string; type?: string; extratags?: Record<string, string> }[];
export function parseNominatim(json: unknown, at: LatLng, now = Date.now()): NearbyResult {
  if (!Array.isArray(json)) return { ok: false, reason: 'unavailable' };
  const places = (json as NominatimJson).map((x): Place => {
    const lat = num(x.lat), lng = num(x.lon);
    return {
      id: `osm:${x.osm_type ?? ''}${x.osm_id ?? x.place_id ?? ''}`, name: x.name || (x.display_name ?? '').split(',')[0], address: x.display_name ?? '',
      distanceM: lat !== null && lng !== null ? Math.round(haversineM(at, { lat, lng })) : null, lat, lng,
      phone: x.extratags?.phone ?? x.extratags?.['contact:phone'] ?? null, type: x.type ?? null, category: x.category ?? null,
      url: x.extratags?.website ?? null, openingHours: x.extratags?.opening_hours ?? null, source: 'osm',
    };
  }).filter((p) => p.name);
  return { ok: true, provider: 'osm', places, fetchedAt: now, attribution: '© OpenStreetMap contributors (Nominatim)' };
}
const OVERPASS_TAGS: Record<PlaceCategory, string[]> = {
  police: ['nwr["amenity"="police"]'], hospital: ['nwr["amenity"="hospital"]', 'nwr["amenity"="clinic"]'], pharmacy: ['nwr["amenity"="pharmacy"]'],
  restaurant: ['nwr["amenity"="restaurant"]'], cafe: ['nwr["amenity"="cafe"]'], cinema: ['nwr["amenity"="cinema"]'],
  transit: ['nwr["amenity"="bus_station"]', 'nwr["railway"="station"]'], park: ['nwr["leisure"="park"]'], store: ['nwr["shop"="supermarket"]', 'nwr["shop"="convenience"]'],
};
export function overpassQuery(r: NearbyRequest): string | null {
  if (!r.category) return null; // free-text nearby goes to Nominatim instead
  const rad = r.radiusM ?? 2000, at = `${r.at.lat.toFixed(5)},${r.at.lng.toFixed(5)}`;
  return `[out:json][timeout:20];(${OVERPASS_TAGS[r.category].map((t) => `${t}(around:${rad},${at});`).join('')});out center 40;`;
}
type OverpassJson = { elements?: { type?: string; id?: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }[] };
export function parseOverpass(json: unknown, at: LatLng, now = Date.now()): NearbyResult {
  const j = json as OverpassJson;
  if (!j || typeof j !== 'object' || !Array.isArray(j.elements)) return { ok: false, reason: 'unavailable' };
  const places = j.elements.map((e): Place | null => {
    const lat = e.lat ?? e.center?.lat, lng = e.lon ?? e.center?.lon, t = e.tags ?? {};
    if (lat === undefined || lng === undefined || !t.name) return null;
    const addr = [t['addr:housenumber'], t['addr:street'], t['addr:suburb'] ?? t['addr:city']].filter(Boolean).join(', ');
    return { id: `osm:${e.type}${e.id}`, name: t.name, address: addr, distanceM: Math.round(haversineM(at, { lat, lng })), lat, lng, phone: t.phone ?? t['contact:phone'] ?? null, type: t.amenity ?? t.leisure ?? t.shop ?? t.railway ?? null, category: t.amenity ?? t.leisure ?? t.shop ?? null, url: t.website ?? null, openingHours: t.opening_hours ?? null, source: 'osm' };
  }).filter((p): p is Place => p !== null).sort((a, b) => (a.distanceM ?? 0) - (b.distanceM ?? 0)).slice(0, 25);
  return { ok: true, provider: 'osm', places, fetchedAt: now, attribution: '© OpenStreetMap contributors (Overpass)' };
}
/** Photon (photon.komoot.io): public OSM geocoder with location bias. Fallback for search and categories (fair use). */
const PHOTON_TAG: Record<PlaceCategory, [string, string]> = {
  police: ['police', 'amenity:police'], hospital: ['hospital', 'amenity:hospital'], pharmacy: ['pharmacy', 'amenity:pharmacy'], restaurant: ['restaurant', 'amenity:restaurant'],
  cafe: ['cafe', 'amenity:cafe'], cinema: ['cinema', 'amenity:cinema'], transit: ['bus station', 'amenity:bus_station'], park: ['park', 'leisure:park'], store: ['supermarket', 'shop:supermarket'],
};
export function photonUrl(r: { at: LatLng; query?: string; category?: PlaceCategory; limit?: number }): string {
  const [q, tag] = r.category ? PHOTON_TAG[r.category] : [r.query ?? '', ''];
  const p = new URLSearchParams({ q: q.trim(), lat: r.at.lat.toFixed(5), lon: r.at.lng.toFixed(5), limit: String(r.limit ?? 15), lang: 'en' });
  if (tag) p.set('osm_tag', tag);
  return `https://photon.komoot.io/api/?${p}`;
}
type PhotonJson = { features?: { geometry?: { coordinates?: [number, number] }; properties?: { osm_type?: string; osm_id?: number; osm_key?: string; osm_value?: string; name?: string; street?: string; housenumber?: string; district?: string; city?: string; state?: string; country?: string } }[] };
/** maxM: drop results farther than this (a "nearby" list must be near); undefined keeps all (text search). */
export function parsePhoton(json: unknown, at: LatLng, maxM?: number, now = Date.now()): NearbyResult {
  const j = json as PhotonJson;
  if (!j || typeof j !== 'object' || !Array.isArray(j.features)) return { ok: false, reason: 'unavailable' };
  const places = j.features.map((f): Place | null => {
    const c = f.geometry?.coordinates, pr = f.properties ?? {};
    if (!c || !pr.name) return null;
    const lat = c[1], lng = c[0], d = Math.round(haversineM(at, { lat, lng }));
    if (maxM !== undefined && d > maxM) return null;
    return { id: `osm:${(pr.osm_type ?? '').toLowerCase()}${pr.osm_id ?? ''}`, name: pr.name, address: [[pr.housenumber, pr.street].filter(Boolean).join(' '), pr.district, pr.city, pr.state, pr.country].filter(Boolean).join(', '), distanceM: d, lat, lng, phone: null, type: pr.osm_value ?? null, category: pr.osm_value ?? null, url: null, openingHours: null, source: 'osm' };
  }).filter((p): p is Place => p !== null);
  if (maxM !== undefined) places.sort((a, b) => (a.distanceM ?? 0) - (b.distanceM ?? 0));
  return { ok: true, provider: 'osm', places, fetchedAt: now, attribution: '© OpenStreetMap contributors (Photon by Komoot)' };
}
function haversineM(a: LatLng, b: LatLng): number {
  const R = 6371000, toR = Math.PI / 180, dLat = (b.lat - a.lat) * toR, dLng = (b.lng - a.lng) * toR;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}


/* ───────── Google Maps Platform (Routes API v2, Places API (New), Geocoding) — Google maps only ───────── */
export const GOOGLE_ROUTES_URL = 'https://routes.googleapis.com/directions/v2:computeRoutes';
export const GOOGLE_ROUTE_FIELDS = ['routes.duration', 'routes.staticDuration', 'routes.distanceMeters', 'routes.polyline.encodedPolyline', 'routes.description', 'routes.warnings', 'routes.routeToken',
  'routes.travelAdvisory.tollInfo', 'routes.legs.steps.distanceMeters', 'routes.legs.steps.staticDuration', 'routes.legs.steps.startLocation', 'routes.legs.steps.navigationInstruction', 'routes.legs.steps.transitDetails.transitLine.nameShort'].join(',');
const G_MODE: Record<TravelMode, string> = { drive: 'DRIVE', walk: 'WALK', cycle: 'BICYCLE', two_wheeler: 'TWO_WHEELER', transit: 'TRANSIT' };
const gLatLng = (p: LatLng) => ({ location: { latLng: { latitude: p.lat, longitude: p.lng } } });
/** Request body. Traffic-aware routing, avoid options and toll estimates exist only for DRIVE and TWO_WHEELER;
 *  no alternatives with stops (Google returns none); departure times in the past only for transit. */
export function googleRouteBody(r: RouteRequest, now = Date.now()): Record<string, unknown> {
  const motor = r.mode === 'drive' || r.mode === 'two_wheeler';
  const b: Record<string, unknown> = { origin: gLatLng(r.from), destination: gLatLng(r.to), travelMode: G_MODE[r.mode], languageCode: 'en', units: 'METRIC' };
  if (r.via?.length) b.intermediates = r.via.map(gLatLng);
  if (motor && r.traffic !== false) b.routingPreference = 'TRAFFIC_AWARE';
  if (r.alternatives && !r.via?.length) b.computeAlternativeRoutes = true;
  if (motor && r.avoid?.length) b.routeModifiers = { avoidTolls: r.avoid.includes('tolls'), avoidHighways: r.avoid.includes('highways'), avoidFerries: r.avoid.includes('ferries') };
  if (motor) b.extraComputations = ['TOLLS'];
  if (r.departAt && (r.departAt > now || r.mode === 'transit')) b.departureTime = new Date(r.departAt).toISOString();
  if (r.arriveBy && r.mode === 'transit') b.arrivalTime = new Date(r.arriveBy).toISOString();
  return b;
}
const secs = (d: unknown) => (typeof d === 'string' && /^\d+(\.\d+)?s$/.test(d) ? Number(d.slice(0, -1)) : null);
type GMoney = { currencyCode?: string; units?: string; nanos?: number };
const money = (m: GMoney) => { const v = Number(m.units ?? 0) + (m.nanos ?? 0) / 1e9; const sym: Record<string, string> = { INR: '₹', USD: '$', GBP: '£', EUR: '€', JPY: '¥' }; return `${sym[m.currencyCode ?? ''] ?? `${m.currencyCode ?? ''} `}${v.toFixed(v % 1 ? 2 : 0)}`; };
/** Walking, cycling and two-wheeler routes are beta in the Routes API; Google requires showing this warning. */
export const GOOGLE_BETA_WARNING = 'Walking, cycling and two-wheeler routes are in beta and might sometimes be missing clear sidewalks, pedestrian paths, or bicycling paths.';
type GRoute = { duration?: string; staticDuration?: string; distanceMeters?: number; polyline?: { encodedPolyline?: string }; description?: string; warnings?: string[]; routeToken?: string;
  travelAdvisory?: { tollInfo?: { estimatedPrice?: GMoney[] } }; legs?: { steps?: { distanceMeters?: number; staticDuration?: string; startLocation?: { latLng?: { latitude: number; longitude: number } }; navigationInstruction?: { maneuver?: string; instructions?: string }; transitDetails?: { transitLine?: { nameShort?: string } } }[] }[] };
export function parseGoogleRoute(json: unknown, r: RouteRequest, now = Date.now()): RouteResult {
  const j = json as { routes?: GRoute[] };
  if (!j || typeof j !== 'object') return { ok: false, reason: 'unavailable' };
  const motor = r.mode === 'drive' || r.mode === 'two_wheeler';
  const routes = (j.routes ?? []).filter((x) => typeof x.distanceMeters === 'number' && secs(x.duration) !== null && x.polyline?.encodedPolyline).map((x): Route => {
    const dur = secs(x.duration)!, stat = secs(x.staticDuration);
    const toll = x.travelAdvisory?.tollInfo;
    return {
      distanceM: x.distanceMeters!, durationS: dur, geometry: decodePolyline(x.polyline!.encodedPolyline!, 5), summary: x.description ?? '',
      steps: (x.legs ?? []).flatMap((l) => l.steps ?? []).map((st) => ({
        instruction: st.navigationInstruction?.instructions ?? (st.transitDetails?.transitLine?.nameShort ? `Take ${st.transitDetails.transitLine.nameShort}` : ''),
        distanceM: st.distanceMeters ?? 0, durationS: secs(st.staticDuration) ?? 0, name: '', maneuver: st.navigationInstruction?.maneuver?.toLowerCase().replace(/_/g, ' '),
        ...(st.startLocation?.latLng ? { lat: st.startLocation.latLng.latitude, lng: st.startLocation.latLng.longitude } : {}),
      })),
      trafficDelayS: motor && stat !== null ? Math.max(0, dur - stat) : null,
      hasTolls: motor ? toll !== undefined : null,
      tollText: toll?.estimatedPrice?.length ? toll.estimatedPrice.map(money).join(' + ') : toll ? 'Tolls on this route (no price estimate)' : null,
      advisories: [...(x.warnings ?? []), ...(r.mode === 'walk' || r.mode === 'cycle' || r.mode === 'two_wheeler' ? [GOOGLE_BETA_WARNING] : [])],
      routeToken: x.routeToken ?? null,
    };
  });
  if (!routes.length) return { ok: false, reason: 'no_route' };
  const live = motor && r.traffic !== false;
  return { ok: true, provider: 'google', traffic: live ? 'live' : 'none', routes, fetchedAt: now, attribution: PROVIDER_CAPS.google.attribution };
}

export const GOOGLE_PLACES_BASE = 'https://places.googleapis.com/v1';
const G_TYPES: Record<PlaceCategory, string[]> = {
  police: ['police'], hospital: ['hospital'], pharmacy: ['pharmacy', 'drugstore'], restaurant: ['restaurant'], cafe: ['cafe', 'coffee_shop'], cinema: ['movie_theater'],
  transit: ['transit_station', 'bus_station', 'train_station', 'subway_station'], park: ['park'], store: ['shopping_mall', 'supermarket'],
};
/** List fields: what a result row and pin need (rating and open-now help her choose; reviews and photos only on the card). */
export const GOOGLE_LIST_FIELDS = ['id', 'displayName', 'formattedAddress', 'location', 'primaryTypeDisplayName', 'googleMapsUri', 'rating', 'userRatingCount', 'currentOpeningHours.openNow'];
export const GOOGLE_DETAIL_FIELDS = [...GOOGLE_LIST_FIELDS, 'regularOpeningHours.weekdayDescriptions', 'nationalPhoneNumber', 'websiteUri', 'reviews', 'photos'];
export const googleNearbyBody = (r: NearbyRequest & { category: PlaceCategory }) => ({ includedTypes: G_TYPES[r.category], maxResultCount: 20, rankPreference: 'DISTANCE', languageCode: 'en',
  locationRestriction: { circle: { center: { latitude: r.at.lat, longitude: r.at.lng }, radius: r.radiusM ?? 3000 } } });
export const googleTextBody = (r: SearchRequest) => ({ textQuery: r.query.trim(), maxResultCount: r.limit ?? 15, languageCode: 'en', locationBias: { circle: { center: { latitude: r.at.lat, longitude: r.at.lng }, radius: 20_000 } } });
export const googleAutocompleteBody = (r: AutocompleteRequest) => ({ input: r.input.trim(), sessionToken: r.sessionToken, languageCode: 'en', locationBias: { circle: { center: { latitude: r.at.lat, longitude: r.at.lng }, radius: 20_000 } } });
type GPlace = { id?: string; displayName?: { text?: string }; formattedAddress?: string; location?: { latitude?: number; longitude?: number }; primaryTypeDisplayName?: { text?: string }; googleMapsUri?: string;
  rating?: number; userRatingCount?: number; currentOpeningHours?: { openNow?: boolean }; regularOpeningHours?: { weekdayDescriptions?: string[] }; nationalPhoneNumber?: string; websiteUri?: string;
  reviews?: { rating?: number; text?: { text?: string }; originalText?: { text?: string }; relativePublishTimeDescription?: string; authorAttribution?: { displayName?: string; uri?: string } }[];
  photos?: { name?: string; authorAttributions?: { displayName?: string; uri?: string }[] }[] };
export function googlePlace(x: GPlace, at?: LatLng): Place {
  const lat = num(x.location?.latitude), lng = num(x.location?.longitude);
  return {
    id: x.id ?? '', name: x.displayName?.text ?? '', address: x.formattedAddress ?? '', distanceM: at && lat !== null && lng !== null ? Math.round(haversineM(at, { lat, lng })) : null, lat, lng,
    phone: x.nationalPhoneNumber ?? null, type: x.primaryTypeDisplayName?.text ?? null, category: x.primaryTypeDisplayName?.text ?? null, url: x.websiteUri ?? null, openingHours: null, source: 'google',
    rating: typeof x.rating === 'number' ? x.rating : null, ratingCount: typeof x.userRatingCount === 'number' ? x.userRatingCount : null,
    openNow: typeof x.currentOpeningHours?.openNow === 'boolean' ? x.currentOpeningHours.openNow : null, hours: x.regularOpeningHours?.weekdayDescriptions ?? null, googleMapsUri: x.googleMapsUri ?? null,
    reviews: (x.reviews ?? []).filter((v) => v.authorAttribution?.displayName).slice(0, 5).map((v) => ({ author: v.authorAttribution!.displayName!, authorUri: v.authorAttribution?.uri ?? null, rating: typeof v.rating === 'number' ? v.rating : null, text: v.text?.text ?? v.originalText?.text ?? '', when: v.relativePublishTimeDescription ?? '' })),
  };
}
/** Photo names needing a media lookup (the server resolves them with skipHttpRedirect so no key reaches the app). */
export const googlePhotoRefs = (x: GPlace) => (x.photos ?? []).slice(0, 4).filter((p) => p.name).map((p) => ({ name: p.name!, author: p.authorAttributions?.[0]?.displayName ?? null, authorUri: p.authorAttributions?.[0]?.uri ?? null }));
export function parseGooglePlaces(json: unknown, at: LatLng, now = Date.now()): NearbyResult {
  const j = json as { places?: GPlace[] };
  if (!j || typeof j !== 'object') return { ok: false, reason: 'unavailable' };
  const places = (j.places ?? []).map((x) => googlePlace(x, at)).filter((p) => p.name);
  return { ok: true, provider: 'google', places, fetchedAt: now, attribution: 'Google Maps' };
}
export function parseGoogleAutocomplete(json: unknown, now = Date.now()): AutocompleteResult {
  const j = json as { suggestions?: { placePrediction?: { placeId?: string; text?: { text?: string }; structuredFormat?: { mainText?: { text?: string }; secondaryText?: { text?: string } } } }[] };
  if (!j || typeof j !== 'object') return { ok: false, reason: 'unavailable' };
  const suggestions = (j.suggestions ?? []).map((x) => x.placePrediction).filter((p): p is NonNullable<typeof p> => !!p?.placeId)
    .map((p) => ({ id: p.placeId!, main: p.structuredFormat?.mainText?.text ?? p.text?.text ?? '', secondary: p.structuredFormat?.secondaryText?.text ?? '' })).filter((x) => x.main);
  return { ok: true, provider: 'google', suggestions, fetchedAt: now };
}
export const googleReverseUrl = (r: ReverseRequest) => `https://maps.googleapis.com/maps/api/geocode/json?${new URLSearchParams({ latlng: `${r.at.lat.toFixed(6)},${r.at.lng.toFixed(6)}`, language: 'en' })}`;
export function parseGoogleReverse(json: unknown, now = Date.now()): ReverseResult {
  const j = json as { status?: string; results?: { formatted_address?: string }[] };
  if (!j || typeof j !== 'object') return { ok: false, reason: 'unavailable' };
  if (j.status === 'ZERO_RESULTS') return { ok: false, reason: 'no_route' };
  if (j.status && j.status !== 'OK') return { ok: false, reason: j.status === 'OVER_QUERY_LIMIT' ? 'quota' : j.status === 'REQUEST_DENIED' ? 'quota' : 'unavailable' };
  const a = j.results?.[0]?.formatted_address;
  return a ? { ok: true, provider: 'google', address: a, fetchedAt: now } : { ok: false, reason: 'no_route' };
}

/** HTTP status from a provider → our reason (403 from Mappls/TomTom = quota or key restriction). */
export function providerFailure(status: number): 'quota' | 'unavailable' | 'bad_request' | 'no_route' | 'rate_limited' {
  if (status === 401 || status === 403) return 'quota'; // key refused / restricted / over quota
  if (status === 429) return 'rate_limited';
  if (status === 400) return 'bad_request';
  if (status === 204 || status === 404) return 'no_route';
  return 'unavailable';
}
