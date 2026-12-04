// One maps service for the app. Which provider answers:
//   iPhone   Apple MapKit on the device (search, points of interest, drive / walk / cycle / transit directions; no key),
//            except when the server has a provider with LIVE traffic for this mode and place (e.g. Mappls for driving
//            in India): then that one, because live traffic beats an estimate. Two-wheeler always goes to the server.
//   Android  the `maps` Edge Function (Mappls / TomTom / public OSM on staging), keys only on the server.
// Results always carry the provider, the traffic kind and the fetch time. Failures come back as plain reasons;
// nothing is ever filled in. The verified help-point list stays local and works offline (src/map/help.ts).
import { Platform } from 'react-native';
import { proxyMapsProvider, PROVIDER_CAPS, inIndia, type MapsProvider, type RouteRequest, type RouteResult, type NearbyRequest, type NearbyResult, type SearchRequest, type ProviderCaps, type ProviderId, type TravelMode, type Avoid, type PlaceCategory, type MapSurface, type DetailsResult, type AutocompleteResult, type ReverseResult, type LatLng } from '@mother/core';
import { googleMapsReady } from './google';
import { mapkit } from '../../modules/mother-native';
import { backendBase, backendHeaders } from '../platform/backend';
import { log } from '../platform/log';

let cached: { base: string; p: MapsProvider } | null = null;
function server(): MapsProvider | null {
  const base = backendBase();
  if (!base) return null;
  if (cached?.base !== base) cached = { base, p: proxyMapsProvider({ endpoint: `${base}/functions/v1/maps`, headers: () => backendHeaders(false), timeoutMs: 25_000 }) };
  return cached.p;
}

export type ServerProvider = ProviderCaps & { id: ProviderId; stagingOnly?: boolean };
/** The map this app is drawing on. Google results are only ever asked for (and given) on a Google map. */
export const mapSurface = (): MapSurface => (Platform.OS === 'ios' ? 'apple' : googleMapsReady ? 'google' : 'maplibre');
const onThisMap = (p: ProviderCaps) => !p.surfaces || p.surfaces.includes(mapSurface());
export interface MapCaps { apple: boolean; server: ServerProvider[]; checkedAt: number }
let capsMemo: Promise<MapCaps> | null = null;
/** What this build can do right now (asked once per app run; the server answers in one small call). */
export function mapCaps(refresh = false): Promise<MapCaps> {
  if (capsMemo && !refresh) return capsMemo;
  capsMemo = (async () => {
    const s = server();
    const r = s ? await s.caps() : { ok: false as const, reason: 'not_configured' as const };
    return { apple: Platform.OS === 'ios' && !!mapkit, server: r.ok ? r.providers : [], checkedAt: Date.now() };
  })();
  return capsMemo;
}

/** Providers that would answer a route for this place, in the order the service tries them. */
function routeOrder(c: MapCaps, mode: TravelMode, from: { lat: number; lng: number }): ProviderId[] {
  const srv = c.server.filter((p) => onThisMap(p) && p.modes.includes(mode) && (p.region !== 'india' || inIndia(from)));
  const liveSrv = srv.filter((p) => p.liveTraffic.includes(mode));
  const apple = c.apple && PROVIDER_CAPS.apple.modes.includes(mode) ? (['apple'] as ProviderId[]) : [];
  return [...liveSrv.map((p) => p.id), ...apple, ...srv.filter((p) => !liveSrv.includes(p)).map((p) => p.id)];
}
/** Modes she can pick here (only modes some provider really routes). */
export function availableModes(c: MapCaps, at: { lat: number; lng: number }): TravelMode[] {
  return (['drive', 'walk', 'cycle', 'two_wheeler', 'transit'] as TravelMode[]).filter((m) => routeOrder(c, m, at).length > 0);
}
/** The options the first provider for this mode really applies (so no control is decorative). */
export function optionsFor(c: MapCaps, mode: TravelMode, at: { lat: number; lng: number }): { provider: ProviderId | null; avoid: Avoid[]; departAt: boolean; arriveBy: boolean; maxStops: number; liveTraffic: boolean; alternatives: boolean } {
  const id = routeOrder(c, mode, at)[0] ?? null;
  const caps = id ? PROVIDER_CAPS[id] : null;
  return { provider: id, avoid: caps?.avoid ?? [], departAt: !!caps?.departAt, arriveBy: !!caps?.arriveBy, maxStops: caps?.maxStops ?? 0, liveTraffic: !!caps?.liveTraffic.includes(mode), alternatives: !!caps?.alternatives.includes(mode) };
}

function fromApple(raw: Record<string, unknown>): RouteResult {
  if (raw.ok !== true || !Array.isArray(raw.routes)) return { ok: false, reason: (raw.reason as never) ?? 'unavailable' };
  return { ok: true, provider: 'apple', traffic: 'unstated', routes: raw.routes as never, fetchedAt: Number(raw.fetchedAt) || Date.now(), attribution: 'Apple Maps' };
}
function placesFromApple(raw: Record<string, unknown>): NearbyResult {
  if (raw.ok !== true || !Array.isArray(raw.places)) return { ok: false, reason: (raw.reason as never) ?? 'unavailable' };
  const places = (raw.places as Record<string, unknown>[]).map((p) => ({
    id: String(p.id), name: String(p.name ?? ''), address: String(p.address ?? ''), distanceM: typeof p.distanceM === 'number' ? p.distanceM : null,
    lat: typeof p.lat === 'number' ? p.lat : null, lng: typeof p.lng === 'number' ? p.lng : null, phone: (p.phone as string) ?? null, type: (p.category as string) ?? null,
    category: (p.category as string) ?? null, url: (p.url as string) ?? null, openingHours: null, source: 'apple' as const,
  })).filter((p) => p.name);
  return { ok: true, provider: 'apple', places, fetchedAt: Number(raw.fetchedAt) || Date.now(), attribution: 'Apple Maps' };
}

/** Road route(s). Tries the providers in order; the first real answer wins. */
export async function route(r: RouteRequest): Promise<RouteResult> {
  const c = await mapCaps();
  const order = routeOrder(c, r.mode, r.from);
  if (!order.length) return { ok: false, reason: c.apple || c.server.length ? 'unsupported_mode' : 'not_configured' };
  let last: RouteResult = { ok: false, reason: 'unavailable' };
  for (const id of order) {
    if (id === 'apple' && mapkit) {
      last = fromApple(await mapkit.directions(r as unknown as Record<string, unknown>).catch(() => ({ ok: false, reason: 'unavailable' })));
    } else {
      const s = server();
      if (!s) continue;
      last = await s.route({ ...r, surface: mapSurface() });
    }
    if (last.ok || last.reason === 'no_route' || last.reason === 'bad_request') return last;
    log.warn('map', `route via ${id} failed: ${last.reason}`);
  }
  return last;
}

const APPLE_CAT: Record<PlaceCategory, string[]> = { police: ['police'], hospital: ['hospital'], pharmacy: ['pharmacy'], restaurant: ['restaurant'], cafe: ['cafe'], cinema: ['cinema'], transit: ['transit'], park: ['park'], store: ['store'] };
/** Places of a kind near a point. */
export async function nearby(r: NearbyRequest & { category: PlaceCategory }): Promise<NearbyResult> {
  const c = await mapCaps();
  if (c.apple && mapkit) {
    const out = placesFromApple(await mapkit.pois(r.at.lat, r.at.lng, r.radiusM ?? 3000, APPLE_CAT[r.category], 25).catch(() => ({ ok: false, reason: 'unavailable' })));
    if (out.ok) return out;
  }
  return server()?.nearby({ ...r, surface: mapSurface() }) ?? { ok: false, reason: 'not_configured' };
}
/** Free-text place search (on submit only). */
export async function search(r: SearchRequest): Promise<NearbyResult> {
  const c = await mapCaps();
  if (c.apple && mapkit) {
    const out = placesFromApple(await mapkit.search(r.query, r.at.lat, r.at.lng, 20_000, r.limit ?? 15).catch(() => ({ ok: false, reason: 'unavailable' })));
    if (out.ok) return out;
  }
  return server()?.search({ ...r, surface: mapSurface() }) ?? { ok: false, reason: 'not_configured' };
}

/* Google map only (Android with a Google key): place card with ratings, hours, reviews and photos; as-you-type
 * suggestions (one session token per search, from the 3rd letter); "what's here?" addresses. */
export const placeDetails = (id: string): Promise<DetailsResult> => (mapSurface() === 'google' ? server()?.details({ id, surface: 'google' }) : undefined) ?? Promise.resolve({ ok: false, reason: 'not_configured' });
export const autocomplete = (at: LatLng, input: string, sessionToken: string): Promise<AutocompleteResult> =>
  (mapSurface() === 'google' && input.trim().length >= 3 ? server()?.autocomplete({ at, input, sessionToken, surface: 'google' }) : undefined) ?? Promise.resolve({ ok: false, reason: 'not_configured' });
export const reverseGeocode = (at: LatLng): Promise<ReverseResult> => (mapSurface() === 'google' ? server()?.reverse({ at, surface: 'google' }) : undefined) ?? Promise.resolve({ ok: false, reason: 'not_configured' });
