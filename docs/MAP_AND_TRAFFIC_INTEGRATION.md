# Map, routing, places and traffic integration — 27 Nov 2026

## Architecture

```
iPhone ─ src/map/service.ts ──► Apple MapKit on the device (modules/mother-native/ios/MapKitServices.swift)
   │                        └─► `maps` Edge Function when a server provider has LIVE traffic for this trip, or for two-wheeler
Android ─ src/map/service.ts ──► `maps` Edge Function ──► Mappls (India) → TomTom (global) → public OSM (staging only)
                                   (keys only here: MAPPLS_STATIC_KEY, TOMTOM_API_KEY; OSM_PUBLIC_FALLBACK=on)
```

### The abstraction

The types are shared by everything:

- **Location:** `server/supabase/functions/_shared/maps.ts`, re-exported by `@mother/core`.
- **Request and result types:** `RouteRequest`, `RouteResult`, `NearbyRequest`, `SearchRequest`, `Place`.
- **Every result carries:**
  - `provider`;
  - `traffic` ('live' | 'none' | 'unstated');
  - `fetchedAt`;
  - `attribution`.
- **Failures:** `{ ok:false, reason }`, with one of `not_configured`, `no_route`, `rate_limited`, `quota`,
  `unavailable`, `bad_request` or `unsupported_mode`.

### Capabilities

- **The table:** `PROVIDER_CAPS` says, per provider:
  - which modes it routes;
  - which modes get alternatives;
  - avoid options;
  - depart / arrive support;
  - max stops;
  - live-traffic modes;
  - region;
  - whether it does places and search.
- **Server:** the function answers `op: 'caps'` with the providers that are switched on.
- **Apps:** they show only the controls that change the request (`availableModes`, `optionsFor`).

### Provider choice

- **Server:** `pickRouteProvider` takes the first provider that is switched on, supports the mode, covers the trip
  (Mappls: India only) and allows the number of stops.
- **iPhone:** the service prefers a server provider with live traffic for this mode and place, then Apple, then any
  other server provider.

### Bad keys and provider fallback

- **Placeholder keys are ignored.** A key that cannot be real (e.g. a pasted placeholder like "…", "xxx" or
  "your-key-here") does not switch its provider on, and `caps` lists it under `ignoredKeys`. (On 27 Nov 2026 a
  placeholder `TOMTOM_API_KEY` briefly broke staging routes; this rule was added and staging recovered.)
- **Failing providers hand over.** When a provider fails on its side (key refused, quota, outage), the function asks
  the next provider in the chain. A real "no route" or a bad request is returned as it is.

### Adding Google or Mapbox later

Add a URL builder and a parser to `_shared/maps.ts`, an entry to `PROVIDER_CAPS`, and a branch in the function. The
screens don't change.

## Honesty rules (all in code and tests)

**Traffic labels:**

- `traffic: 'live'` only from Mappls `route_traffic` (driving, India) or TomTom with `traffic=true` (driving and
  two-wheeler).
- Apple's route times say "Apple Maps estimate · live traffic not stated". Apple's documentation does not say.
- OSM says "No traffic data · typical speeds".

**No fake answers:**

- No provider for a mode: `unsupported_mode`. The mode button doesn't appear. Two-wheeler is refused on OSM.
- Apple transit with no route: "time only". GO is disabled.
- Places without coordinates are left out, and the user is told how many.
- Unnamed OSM places are dropped.
- Ratings, reviews, photos and showtimes are never shown (no source).

**Freshness:** every route list shows its source and the time it was fetched.

**Traffic layer:**

- iPhone: Apple's own layer (Layers → Traffic).
- Android: none, and the layers panel says why.
- TomTom traffic tiles would need a tile-only key or a tile proxy (not built).

**Incidents and closures:** not shown.

- Mappls' REST route API documents no incident fields.
- TomTom's Traffic Incidents API is not wired (needs the key).
- Apple gives `advisoryNotices`, which are shown on the route card.

## Security and privacy

- **Keys:** paid provider keys exist only as Supabase secrets. The app sends the publishable Supabase key only.
- **Server function:**
  - validates every request before calling a provider;
  - rate-limits 60 requests a minute per IP;
  - holds one shared slot of 1 request a second for the public OSM servers;
  - caches place answers for 15 minutes in the instance.
- **Logs:** event names, provider names and status codes only (`safeLog`). Never coordinates.
- **Public OSM geocoders:** they are not called from the phone, because that would send her location and IP to a
  third party.
- **No new SDKs:** no advertising or analytics SDK was added. `expo-maps` is Expo's official module, and is excluded
  from Android autolinking because Android uses MapLibre.

## Tests

- **`packages/core/tests/maps-global.test.ts` (14):**
  - provider choice by mode and region;
  - validation;
  - TomTom URLs and parsing (traffic live only for driving; delay from the provider);
  - OSRM, Nominatim, Overpass and Photon parsing;
  - honest labels;
  - navigation progress, re-routing and route safety.
- **`packages/core/tests/maps-provider.test.ts` (9):** the Mappls layer and the app client.
- **`server/supabase/live/maps.test.ts` (8, staging):**
  - bad input refused;
  - `caps` (OSM marked staging-only);
  - real drive and walk routes in **India, the US, the UK and Japan**;
  - two-wheeler refused rather than faked;
  - places return results or an honest reason.

## Switching providers on (owner)

```bash
read -s "TT?TomTom API key: " && supabase secrets set TOMTOM_API_KEY="$TT" --workdir server; unset TT
```

(Prompts for the key without showing it or saving it in shell history. Check with `op: 'caps'` or
`npm run test:live`; an ignored key shows up under `ignoredKeys`.)

```bash
supabase secrets set MAPPLS_STATIC_KEY=… --workdir server
```

```bash
npm run test:live
```

Production: never set `OSM_PUBLIC_FALLBACK`.
