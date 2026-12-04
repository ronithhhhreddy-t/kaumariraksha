# Maps: Mappls (MapmyIndia) integration (27 Nov 2026)

> **Superseded in part (later on 27 Nov 2026):** Mappls is now one provider in a global chain (Apple MapKit on iPhone; Mappls → TomTom → public OSM on the server). See `GLOBAL_MAP_PROVIDER_EVALUATION.md` and `MAP_AND_TRAFFIC_INTEGRATION.md`. The Mappls details below still apply.

**Status:**
- **Code, tests and staging deployment:** done.
- **Live data:** not yet. No Mappls key has been set, so the service answers `not_configured`, and every screen
  shows its straight-line estimate labelled as such.
- **Nothing is mocked.**

## 1. What was verified before building (official Mappls developer docs)

| Topic | Finding |
|---|---|
| **Routing endpoint** | `GET https://route.mappls.com/route/direction/{resource}/{profile}/{lng,lat;lng,lat…}`. Resources: `route_adv` (no traffic), **`route_traffic`** (routes *searched* with live traffic, **India only**), `route_eta` (default route with live-traffic durations, India only). Profiles: driving, biking, walking (**walking only on `route_adv`**), trucking. Optional: `alternatives`, `steps`, `geometries` (polyline / polyline6 / geojson), `overview`, `exclude` (toll, motorway, ferry), `region` |
| **Route response** | `code` ("Ok" / "NoRoute"), `routes[]` with `distance` (m), `duration` (s), `geometry`, `legs[].steps[]`. **No incident / closure fields** are documented, so the app shows none |
| **Predictive ETA** | Separate `routev2/direction/route` API, India only, max 100 points, "released for select use cases only". **Not used** |
| **Nearby places** | `GET https://search.mappls.com/search/places/nearby/json`. Required: `keywords`, `refLocation` (lat,lng). Optional: `radius` (500–10 000 m), `sortBy`, `page`, `filter`. Response: `suggestedLocations[]` (eLoc, placeName, placeAddress, distance, phone…). Coordinates are not always returned; the app never guesses them |
| **Auth** | A **static key** from the Mappls Console, sent as `access_token`. Keys can be restricted by IP or domain. (Older docs describe OAuth client id / secret with 24 h tokens) |
| **Pricing and limits** | Mappls does **not publish** free-tier quotas or rate-limit numbers. A 403 means a daily / hourly limit was reached. Mappls advertises a free Maps SDK programme for qualifying startups (assessed case by case). The only public price found is an AWS Marketplace listing for the Mappls Directions API: up to 100 000 requests for $160 / month. **Confirm your plan in the Mappls Console before launch** |
| **Display and licence** | The REST pages do not say that results must be drawn on a Mappls map, but they link **branding guidelines** separately. **Requires human review:** confirm with Mappls that showing their routes over our OpenStreetMap basemap (MapLibre) is allowed, and what attribution they need. The app currently shows "Map data © Mappls (MapmyIndia)" under every route list |

Sources: Mappls docs for the [Route API](https://developer.mappls.com/documentation/sdk/rest-apis/mappls-routing-api/readme/), the [Nearby API](https://developer.mappls.com/documentation/sdk/rest-apis/mappls-maps-near-by-api-example/Readme) and [Predictive ETA](https://developer.mappls.com/documentation/sdk/rest-apis/mappls-predictive-routing-api/readme/); Mappls [route API product page](https://about.mappls.com/api/routes-and-navigation/); [AWS Marketplace listing](https://aws.amazon.com/marketplace/pp/prodview-6if2aybofgvqk).

## 2. Architecture

```
phone / web ──POST──► Supabase Edge Function `maps` ──GET + access_token──► route.mappls.com / search.mappls.com
                 (publishable key only)      (holds MAPPLS_STATIC_KEY)
```

- **Provider-neutral types and parsers:** `server/supabase/functions/_shared/maps.ts`.
  - **Types:** `RouteRequest`, `RouteResult`, `NearbyRequest`, `Place`.
  - **Mappls URL builders:** they never include the key.
  - **Parsers:** a polyline decoder and the result parsers.
  - **Traffic rule:** the result says `traffic: 'live'` **only** when `route_traffic` answered (driving). Walking and
    two-wheeler always say `'none'`.
- **The function:** `server/supabase/functions/maps/index.ts`. It validates input first (bad input → 400), rate-limits
  60 / min per IP, then:
  - no key → `not_configured` (503);
  - provider 403 / 429 → `quota`;
  - no route → `no_route`.

  It logs only the event name and status code, never locations.
- **Apps:** `packages/core/src/maps-provider.ts` defines the `MapsProvider` interface and `proxyMapsProvider()` (shared
  by phone and web). The phone uses `apps/mobile/src/platform/maps.ts`.
- **Adding Google later:** add `googleRouteUrl` / `parseGoogleRoute` in `_shared/maps.ts` and pick the provider in
  the function. The apps don't change.
- **Basemap:** stays MapLibre + OpenFreeMap (OSM) with the current immersive styling. Mappls vector tiles need the
  Mappls SDK and its terms; see "Display and licence" in §1.

## 3. What the user sees

- **Safer Routes:** pick a destination, then Walk / Cab-auto-car / Two-wheeler.
  - **With a key:** road routes with time, distance and alternatives (driving). A **Live traffic** chip appears only
    when traffic is live; otherwise "No traffic data".
  - **Without a key, offline or over quota:** one plain sentence explaining why, and the straight-line estimate
    labelled "Straight line".
  - The safety check and "24×7 help near the way" use the road route when there is one.
- **Sakhi's guide:** it now explains when road routes and live traffic are available.

## 4. To switch it on (owner)

1. Create a project in the Mappls Console and copy its **static key**. Check the plan's quota and the display terms.
2. Put the key in `server/supabase/.env.local` as `MAPPLS_STATIC_KEY=…`, then run:

```bash
supabase secrets set --env-file server/supabase/.env.local --workdir server
```

3. Optionally restrict the key in the Console to Supabase's egress (where your plan supports it).
4. Check it against staging:

```bash
npm run test:live
```

`maps.test.ts` then expects a real route with `traffic: 'live'` for driving.

## 5. Tests

- `packages/core/tests/maps-provider.test.ts` (9): validation, URLs without a key, traffic rule, polyline decoding,
  parsing, failure reasons, client never throwing.
- `server/supabase/live/maps.test.ts` (3, staging): bad input refused; honest `not_configured` without a key; walking
  never claims traffic.
- **On the iOS simulator** (Release build, staging backend, no key): Safer Routes shows "Finding road routes…", then the
  not-configured sentence above the straight-line card. Screenshot:
  `docs/screenshots/nav-home-v2/ios-10-safer-routes-mappls-not-configured.png`. Not checked on Android or a real device.

## 6. Not done (needs the key or a decision)

- **Live results:** not verified, because there is no key.
- **Nearby places on the Safe Map:** the API layer is ready, but no screen uses it yet.
- **Turn-by-turn navigation and voice:** not built.
- **Hazards and closures:** not available, because Mappls's REST route API documents no incident fields.
- **Protected journey:** feeding the road route into the journey monitor (`packages/core/src/journey.ts`) is the next step.
- **Web app:** not wired yet; the same `proxyMapsProvider` works there.
