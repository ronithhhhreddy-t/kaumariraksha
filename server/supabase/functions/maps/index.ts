// Edge Function `maps`: the ONLY place that talks to server-side maps providers and the only place that knows their
// keys (Supabase secrets; never shipped in an app). The apps send a small, validated request; this function picks a
// provider, calls it, normalises the answer (_shared/maps.ts) and returns provider-neutral JSON.
//   POST { op: 'caps' }                                            → which providers are switched on, and what each can do
//   POST { op: 'route', from, to, via?, mode, alternatives?, traffic?, avoid?, departAt?, arriveBy? }
//   POST { op: 'nearby', at, category? | keywords?, radiusM?, page? }
//   POST { op: 'search', at, query, limit?, surface? }            (on submit only — never per keystroke)
//   POST { op: 'details' | 'autocomplete' | 'reverse', …, surface: 'google' }  Google only (Android / web Google maps)
// Every request may say which map will show the answer (surface). Google results are only given to surface 'google'
// (Maps Platform terms: Google content on Google maps only); Apple and MapLibre maps get the other providers.
// Providers, in order (MAPS_PROVIDER_ORDER, default mappls,tomtom,osm), each only when switched on:
//   mappls  MAPPLS_STATIC_KEY set; India only
//   tomtom  TOMTOM_API_KEY set; global
//   osm     OSM_PUBLIC_FALLBACK=on — public OpenStreetMap servers (FOSSGIS OSRM routing, Photon + Nominatim search,
//           Overpass + Photon nearby), STAGING / DEMO ONLY (fair-use: ≤ 1 request/s across
//           all users, identifying User-Agent, results cached here, no autocomplete). Never switch on in production.
// Honesty rules: `traffic: 'live'` only from a provider's live-traffic routing; no provider → { ok:false,
// reason:'not_configured' } and the apps show their straight-line estimate, labelled as such; nothing is invented.
// Rate limited per IP; no request or location is logged.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { clientIp, cors, json, safeLog } from '../_shared/logic.ts';
import {
  validRouteRequest, validNearbyRequest, validSearchRequest, validDetailsRequest, validAutocompleteRequest, validReverseRequest, routeCandidates, placesCandidates, tryNextProvider, plausibleKey, PROVIDER_CAPS,
  GOOGLE_ROUTES_URL, GOOGLE_ROUTE_FIELDS, GOOGLE_PLACES_BASE, GOOGLE_LIST_FIELDS, GOOGLE_DETAIL_FIELDS, googleRouteBody, parseGoogleRoute, googleNearbyBody, googleTextBody, googleAutocompleteBody,
  parseGooglePlaces, parseGoogleAutocomplete, googlePlace, googlePhotoRefs, googleReverseUrl, parseGoogleReverse,
  mapplsRouteUrl, mapplsNearbyUrl, mapplsResource, parseOsrmRoute, parseMapplsNearby,
  tomtomRouteUrl, tomtomNearbyUrl, tomtomSearchUrl, parseTomTomRoute, parseTomTomPlaces,
  osrmRouteUrl, nominatimSearchUrl, parseNominatim, overpassQuery, parseOverpass, photonUrl, parsePhoton, providerFailure,
  type RouteRequest, type RouteResult, type NearbyRequest, type SearchRequest, type DetailsRequest, type AutocompleteRequest, type ReverseRequest, type ProviderId, type NearbyResult, type PlaceCategory,
} from '../_shared/maps.ts';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const MAPPLS = Deno.env.get('MAPPLS_STATIC_KEY') ?? '';
const TOMTOM = Deno.env.get('TOMTOM_API_KEY') ?? '';
const GOOGLE = Deno.env.get('GOOGLE_MAPS_SERVER_KEY') ?? '';
const OSM = (Deno.env.get('OSM_PUBLIC_FALLBACK') ?? '').toLowerCase() === 'on';
// Google first: it only ever answers for Google maps (Android, web); Apple and MapLibre maps use the rest of the chain.
const ORDER = (Deno.env.get('MAPS_PROVIDER_ORDER') ?? 'google,mappls,tomtom,osm').split(',').map((s) => s.trim()) as ProviderId[];
// A key that cannot be real (e.g. a pasted placeholder like "…") does not switch its provider on; `caps` names it.
const ENABLED = ORDER.filter((p) => (p === 'google' && plausibleKey(GOOGLE)) || (p === 'mappls' && plausibleKey(MAPPLS)) || (p === 'tomtom' && plausibleKey(TOMTOM)) || (p === 'osm' && OSM));
const MISCONFIGURED = [...(GOOGLE && !plausibleKey(GOOGLE) ? ['GOOGLE_MAPS_SERVER_KEY'] : []), ...(MAPPLS && !plausibleKey(MAPPLS) ? ['MAPPLS_STATIC_KEY'] : []), ...(TOMTOM && !plausibleKey(TOMTOM) ? ['TOMTOM_API_KEY'] : [])];
const UA = 'MOTHER001-staging/3.0 (women-safety app; staging demo)';
const TIMEOUT_MS = 12000;

/** The provider's own short error text (never the request URL, so never the key), for diagnosis. */
function providerNote(text: string): string {
  try { const j = JSON.parse(text); const e = j?.detailedError ?? j?.error ?? j; return String(e?.code ?? '') + (e?.message || e?.description ? `: ${e.message ?? e.description}` : ''); } catch { /* not JSON */ }
  return text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}
async function get(url: string, opts: { auth?: 'mappls' | 'tomtom' | 'google' | 'google-query'; body?: string; json?: unknown; fieldMask?: string } = {}): Promise<{ status: number; body: unknown; note?: string }> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const sep = url.includes('?') ? '&' : '?';
    const full = opts.auth === 'mappls' ? `${url}${sep}access_token=${encodeURIComponent(MAPPLS)}` : opts.auth === 'tomtom' ? `${url}${sep}key=${encodeURIComponent(TOMTOM)}` : opts.auth === 'google-query' ? `${url}${sep}key=${encodeURIComponent(GOOGLE)}` : url;
    const headers: Record<string, string> = { Accept: 'application/json', 'User-Agent': UA };
    if (opts.body) headers['Content-Type'] = 'application/x-www-form-urlencoded';
    if (opts.json !== undefined) headers['Content-Type'] = 'application/json';
    if (opts.auth === 'google') headers['X-Goog-Api-Key'] = GOOGLE;
    if (opts.fieldMask) headers['X-Goog-FieldMask'] = opts.fieldMask;
    const r = await fetch(full, { method: opts.body || opts.json !== undefined ? 'POST' : 'GET', body: opts.json !== undefined ? JSON.stringify(opts.json) : opts.body, signal: ctl.signal, headers });
    const text = r.status === 204 ? '' : await r.text().catch(() => '');
    let body: unknown = null; try { body = text ? JSON.parse(text) : null; } catch { body = null; }
    return { status: r.status, body, note: r.status === 200 ? undefined : providerNote(text).slice(0, 140) };
  } catch { return { status: 0, body: null }; } finally { clearTimeout(t); }
}

/** Public OSM servers allow about 1 request per second for the whole app: one shared slot, waited for once. */
async function osmSlot(): Promise<boolean> {
  for (let i = 0; i < 3; i++) {
    const { data } = await admin.rpc('rate_limit_hit', { p_key: 'maps:osm:global', p_max: 1, p_window_seconds: 1 });
    if (data !== false) return true;
    await new Promise((r) => setTimeout(r, 1100));
  }
  return false;
}

// Small per-instance cache for places (Nominatim and Overpass ask for caching; also saves quota on paid providers).
const cache = new Map<string, { at: number; value: NearbyResult }>();
const CACHE_MS = 15 * 60_000;
const cacheKey = (o: Record<string, unknown>) => JSON.stringify(o, (_k, v) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1000) / 1000 : v));
function cached(key: string): NearbyResult | null { const e = cache.get(key); if (!e || Date.now() - e.at > CACHE_MS) return null; return e.value; }
function remember(key: string, value: NearbyResult) { if (!value.ok) return; if (cache.size > 300) cache.delete(cache.keys().next().value!); cache.set(key, { at: Date.now(), value }); }

type Skipped = { provider: ProviderId; status: number; note: string };
async function routeWith(p: ProviderId, r: RouteRequest): Promise<{ out: RouteResult; status: number; note?: Skipped }> {
  let res: { status: number; body: unknown };
  if (p === 'google') res = await get(GOOGLE_ROUTES_URL, { auth: 'google', json: googleRouteBody(r), fieldMask: GOOGLE_ROUTE_FIELDS });
  else if (p === 'mappls') res = await get(mapplsRouteUrl(r), { auth: 'mappls' });
  else if (p === 'tomtom') res = await get(tomtomRouteUrl(r), { auth: 'tomtom' });
  else { if (!(await osmSlot())) return { out: { ok: false, reason: 'rate_limited' }, status: 429 }; res = await get(osrmRouteUrl(r)); }
  if (res.status !== 200) { safeLog('maps', 'route_fail', { provider: p, status: res.status }); return { out: { ok: false, reason: providerFailure(res.status) }, status: res.status === 0 ? 504 : 502, note: { provider: p, status: res.status, note: res.note ?? '' } }; }
  const out = p === 'google' ? parseGoogleRoute(res.body, r) : p === 'mappls' ? parseOsrmRoute(res.body, 'mappls', mapplsResource(r).traffic) : p === 'tomtom' ? parseTomTomRoute(res.body, r) : parseOsrmRoute(res.body, 'osm', 'none');
  safeLog('maps', out.ok ? 'route_ok' : `route_${out.reason}`, { provider: p });
  return { out, status: out.ok ? 200 : 404 };
}
/** First provider that answers; a provider-side failure (key refused, quota, outage) moves on to the next one. */
async function route(r: RouteRequest) {
  const list = routeCandidates(r, ENABLED);
  if (!list.length) return ENABLED.length ? { body: { ok: false, reason: 'unsupported_mode' }, status: 422 } : { body: { ok: false, reason: 'not_configured' }, status: 503 };
  let last: { out: RouteResult; status: number; note?: Skipped } = { out: { ok: false, reason: 'unavailable' }, status: 502 };
  const skipped: Skipped[] = [];
  for (const p of list) {
    last = await routeWith(p, r);
    if (last.note) skipped.push(last.note);
    if (last.out.ok || !tryNextProvider(last.out.reason)) break;
  }
  // say which provider failed before the one that answered (status + the provider's own error code; no key, no location)
  return { body: skipped.length ? { ...last.out, skipped } : last.out, status: last.status };
}

async function nearby(r: NearbyRequest) {
  const list = placesCandidates(r.at, ENABLED, 'places', r.surface);
  if (!list.length) return { body: { ok: false, reason: 'not_configured' }, status: 503 };
  let last: { body: unknown; status: number } = { body: { ok: false, reason: 'unavailable' }, status: 502 };
  for (const p of list) {
    last = await nearbyWith(p, r);
    const b = last.body as { ok?: boolean; reason?: string };
    if (b.ok || !tryNextProvider((b.reason ?? 'unavailable') as never)) break;
  }
  return last;
}
async function nearbyWith(p: ProviderId, r: NearbyRequest): Promise<{ body: unknown; status: number }> {
  const key = cacheKey({ op: 'nearby', p, ...r });
  const hit = cached(key); if (hit) return { body: hit, status: 200 };
  let out: NearbyResult; let diag = 0; let diagNote = '';
  if (p === 'google') {
    if (!r.category) return { body: { ok: false, reason: 'bad_request' }, status: 400 };
    const res = await get(`${GOOGLE_PLACES_BASE}/places:searchNearby`, { auth: 'google', json: googleNearbyBody(r as NearbyRequest & { category: PlaceCategory }), fieldMask: GOOGLE_LIST_FIELDS.map((f) => `places.${f}`).join(',') });
    out = res.status === 200 ? parseGooglePlaces(res.body, r.at) : { ok: false, reason: providerFailure(res.status) as never };
    diag = res.status; if (res.note) diagNote = `google ${res.status} ${res.note}`;
  } else if (p === 'mappls') {
    const res = await get(mapplsNearbyUrl(r), { auth: 'mappls' });
    out = res.status === 204 ? { ok: true, provider: 'mappls', places: [], fetchedAt: Date.now() } : res.status === 200 ? parseMapplsNearby(res.body) : { ok: false, reason: providerFailure(res.status) as never };
  } else if (p === 'tomtom') {
    const res = await get(tomtomNearbyUrl(r), { auth: 'tomtom' });
    out = res.status === 200 ? parseTomTomPlaces(res.body) : { ok: false, reason: providerFailure(res.status) as never };
    diag = res.status; if (res.note) diagNote = `tomtom ${res.status} ${res.note}`;
  } else {
    const q = overpassQuery(r);
    if (!q) return search({ at: r.at, query: r.keywords ?? '', limit: 15 });
    if (!(await osmSlot())) return { body: { ok: false, reason: 'rate_limited' }, status: 429 };
    const res = await get('https://overpass-api.de/api/interpreter', { body: `data=${encodeURIComponent(q)}` });
    out = res.status === 200 ? parseOverpass(res.body, r.at) : { ok: false, reason: res.status === 429 ? 'rate_limited' : 'unavailable' };
    diag = res.status;
    if (!out.ok && await osmSlot()) { // Overpass is often full: Photon (same OSM data, fewer details), kept to the radius
      const ph = await get(photonUrl({ at: r.at, category: r.category, limit: 25 }));
      if (ph.status === 200) out = parsePhoton(ph.body, r.at, r.radiusM ?? 2000);
      diag = ph.status;
    }
  }
  safeLog('maps', out.ok ? 'nearby_ok' : 'nearby_fail', { provider: p, status: diag });
  remember(key, out);
  return { body: out.ok ? out : { ...out, providerStatus: diag, ...(diagNote ? { providerNote: diagNote } : {}) }, status: out.ok ? 200 : 502 };
}

async function search(r: SearchRequest) {
  const list = placesCandidates(r.at, ENABLED, 'search', r.surface);
  if (!list.length) return { body: { ok: false, reason: 'not_configured' }, status: 503 };
  let last: { body: unknown; status: number } = { body: { ok: false, reason: 'unavailable' }, status: 502 };
  for (const p of list) {
    last = await searchWith(p, r);
    const b = last.body as { ok?: boolean; reason?: string };
    if (b.ok || !tryNextProvider((b.reason ?? 'unavailable') as never)) break;
  }
  return last;
}
async function searchWith(p: ProviderId, r: SearchRequest): Promise<{ body: unknown; status: number }> {
  const key = cacheKey({ op: 'search', p, ...r });
  const hit = cached(key); if (hit) return { body: hit, status: 200 };
  let out: NearbyResult; let diag = 0; let diagNote = '';
  if (p === 'google') {
    const res = await get(`${GOOGLE_PLACES_BASE}/places:searchText`, { auth: 'google', json: googleTextBody(r), fieldMask: GOOGLE_LIST_FIELDS.map((f) => `places.${f}`).join(',') });
    out = res.status === 200 ? parseGooglePlaces(res.body, r.at) : { ok: false, reason: providerFailure(res.status) as never };
    diag = res.status; if (res.note) diagNote = `google ${res.status} ${res.note}`;
  } else if (p === 'tomtom') {
    const res = await get(tomtomSearchUrl(r), { auth: 'tomtom' });
    out = res.status === 200 ? parseTomTomPlaces(res.body) : { ok: false, reason: providerFailure(res.status) as never };
    diag = res.status; if (res.note) diagNote = `tomtom ${res.status} ${res.note}`;
  } else {
    if (!(await osmSlot())) return { body: { ok: false, reason: 'rate_limited' }, status: 429 };
    const res = await get(photonUrl({ at: r.at, query: r.query, limit: r.limit ?? 10 })); // Photon first: built for search, location-biased
    out = res.status === 200 ? parsePhoton(res.body, r.at) : { ok: false, reason: providerFailure(res.status) as never };
    diag = res.status;
    if (!out.ok && await osmSlot()) { // Nominatim as the second public geocoder (it refuses some cloud addresses)
      const nm = await get(nominatimSearchUrl(r));
      if (nm.status === 200) out = parseNominatim(nm.body, r.at);
      diag = nm.status;
    }
  }
  safeLog('maps', out.ok ? 'search_ok' : 'search_fail', { provider: p, status: diag });
  remember(key, out);
  return { body: out.ok ? out : { ...out, providerStatus: diag, ...(diagNote ? { providerNote: diagNote } : {}) }, status: out.ok ? 200 : 502 };
}

/* Google-only operations: shown on Google maps only, so they need surface 'google' and the Google key. */
const googleReady = (surface: unknown) => ENABLED.includes('google') && surface === 'google';
async function details(r: DetailsRequest) {
  if (!googleReady(r.surface)) return { body: { ok: false, reason: 'not_configured' }, status: 503 };
  const res = await get(`${GOOGLE_PLACES_BASE}/places/${encodeURIComponent(r.id)}`, { auth: 'google', fieldMask: GOOGLE_DETAIL_FIELDS.join(',') });
  if (res.status !== 200) return { body: { ok: false, reason: providerFailure(res.status), providerStatus: res.status, providerNote: res.note }, status: 502 };
  const raw = res.body as Parameters<typeof googlePlace>[0];
  const place = googlePlace(raw);
  // photos: ask Google for the image address only (skipHttpRedirect), so the app never sees the key
  const photos = await Promise.all(googlePhotoRefs(raw).map(async (ph) => {
    const m = await get(`${GOOGLE_PLACES_BASE}/${ph.name}/media?maxWidthPx=800&skipHttpRedirect=true`, { auth: 'google' });
    const uri = (m.body as { photoUri?: string } | null)?.photoUri;
    return uri ? { uri, author: ph.author, authorUri: ph.authorUri } : null;
  }));
  place.photos = photos.filter((x): x is NonNullable<typeof x> => !!x);
  safeLog('maps', 'details_ok', { provider: 'google' });
  return { body: { ok: true, provider: 'google', place, fetchedAt: Date.now(), attribution: 'Google Maps' }, status: 200 };
}
async function autocomplete(r: AutocompleteRequest) {
  if (!googleReady(r.surface)) return { body: { ok: false, reason: 'not_configured' }, status: 503 };
  const res = await get(`${GOOGLE_PLACES_BASE}/places:autocomplete`, { auth: 'google', json: googleAutocompleteBody(r) });
  return res.status === 200 ? { body: parseGoogleAutocomplete(res.body), status: 200 } : { body: { ok: false, reason: providerFailure(res.status), providerStatus: res.status, providerNote: res.note }, status: 502 };
}
async function reverse(r: ReverseRequest) {
  if (!googleReady(r.surface)) return { body: { ok: false, reason: 'not_configured' }, status: 503 };
  const res = await get(googleReverseUrl(r), { auth: 'google-query' });
  const out = res.status === 200 ? parseGoogleReverse(res.body) : { ok: false as const, reason: providerFailure(res.status) };
  return { body: out, status: out.ok ? 200 : 502 };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors() });
  if (req.method !== 'POST') return json({ ok: false, reason: 'bad_request' }, 405);
  const { data: allowed } = await admin.rpc('rate_limit_hit', { p_key: `maps:ip:${clientIp(req.headers)}`, p_max: 60, p_window_seconds: 60 });
  if (allowed === false) return json({ ok: false, reason: 'rate_limited' }, 429, { 'Retry-After': '30' });
  const body = await req.json().catch(() => null) as ({ op?: string } & Record<string, unknown>) | null;
  if (!body || !['caps', 'route', 'nearby', 'search', 'details', 'autocomplete', 'reverse'].includes(body.op ?? '')) return json({ ok: false, reason: 'bad_request' }, 400);
  if (body.op === 'caps') return json({ ok: true, providers: ENABLED.map((id) => ({ id, ...PROVIDER_CAPS[id], stagingOnly: id === 'osm' })), ignoredKeys: MISCONFIGURED });
  const valid = body.op === 'route' ? validRouteRequest(body) : body.op === 'nearby' ? validNearbyRequest(body) : body.op === 'search' ? validSearchRequest(body)
    : body.op === 'details' ? validDetailsRequest(body) : body.op === 'autocomplete' ? validAutocompleteRequest(body) : validReverseRequest(body);
  if (!valid) return json({ ok: false, reason: 'bad_request' }, 400);
  if (!ENABLED.length) { safeLog('maps', 'not_configured'); return json({ ok: false, reason: 'not_configured' }, 503); }
  const out = body.op === 'route' ? await route(body as unknown as RouteRequest) : body.op === 'nearby' ? await nearby(body as unknown as NearbyRequest) : body.op === 'search' ? await search(body as unknown as SearchRequest)
    : body.op === 'details' ? await details(body as unknown as DetailsRequest) : body.op === 'autocomplete' ? await autocomplete(body as unknown as AutocompleteRequest) : await reverse(body as unknown as ReverseRequest);
  return json(out.body, out.status);
});
