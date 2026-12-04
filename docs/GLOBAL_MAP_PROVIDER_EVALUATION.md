# Global map provider evaluation (27 Nov 2026)

> **Update 28 Nov 2026 — owner decision:** Android uses **Google Maps Platform** (Navigation SDK map and turn-by-turn,
> Routes API, Places API (New)) and the web uses the **Google Maps JavaScript API**; iPhone stays on Apple MapKit.
> Google content is only shown on Google maps. TomTom, Mappls and OpenStreetMap remain the chain for Apple and
> MapLibre maps and the fallback when a Google key is missing. See `PLATFORM_MAPS_INTEGRATION.md` and
> `GOOGLE_MAPS_SETUP.md`. The table below is the 27 Nov evaluation.

I evaluated each provider from its official documentation and pricing pages, read on 27 Nov 2026. Where something
was tested live, this document says so. Where a page did not state something, it says that too.

## Decision

| Capability | iPhone | Android / web (server function `maps`) |
|---|---|---|
| Map rendering | **Apple Maps** (MapKit through Expo's `expo-maps`) | **MapLibre + OpenFreeMap / OSM** (unchanged; Apple Maps does not exist on Android) |
| Routing | **Apple MapKit** on the device, no key. A server provider with live traffic is preferred when one is set up | **Mappls** (India, when its key is set) → **TomTom** (global, when its key is set) → **public OSM** (FOSSGIS OSRM; staging and demo only) |
| Live traffic | Apple's traffic layer on the map. Apple does not say whether route times include live traffic, so they are labelled "Apple Maps estimate" | Mappls `route_traffic` (driving, India) or TomTom `traffic=true` (driving, two-wheeler). OSM has none |
| Places and search | Apple MapKit (`MKLocalSearch`, points of interest) | TomTom search, or Mappls nearby. The public OSM geocoders refuse requests from Supabase's servers (see below) |
| Turn-by-turn | Steps from the route answer, plus our own progress, re-routing and arrival logic (`packages/core/src/navigation.ts`) | Same |

**Recommended global provider for Android and web: TomTom.** The reasons, all from its docs:

- real-time traffic is listed for India, the US, the UK and Germany on its routing coverage page;
- routes, alternatives (up to 5), avoid options, depart / arrive times, waypoints and guidance text all come from one
  routing API;
- there is a free monthly allowance (Routing 20,000 a month);
- it works with any basemap, so the MapLibre map stays.

**Mappls stays the India preference** (the owner's earlier decision). Its live-traffic routing is only available in
India.

**Google is not used.** Its service terms say "Customer must not use Google Maps Content from the Directions API in
conjunction with a non-Google map". Using Google would mean replacing the basemap on Android. Google remains the only
provider here with transit directions and with ratings, reviews and photos, so it is the one to add if those become
required. The provider layer is ready for it.

**Mapbox is a viable alternative to TomTom, but it is not implemented.**

- In its favour: Directions has 100,000 free requests a month, and the `driving-traffic` profile has per-segment
  congestion.
- Against it: alternatives are capped at 2, and I could not confirm the Mapbox product terms (a linked PDF) on using
  its results with a non-Mapbox map.

## Evidence per provider

### Apple MapKit (iOS) — used, no key, tested on the simulator

- **`MKDirections.Request`:** `transportType`, `requestsAlternateRoutes`, `departureDate`, `arrivalDate`,
  `tollPreference`, `highwayPreference`. Transport types are `automobile`, `walking`, `cycling`, `transit` and `any`.
- **Transit:** one source and one destination per request. Developer reports say third-party apps often get no
  transit route, so the app then asks for the transit time only (`calculateETA`) and labels it "time only".
- **`MKRoute`:** `distance`, `expectedTravelTime` (documented only as "The expected travel time, in seconds"; nothing
  about live traffic), `steps`, `polyline`, `advisoryNotices`, `hasTolls`, `hasHighways`.
- **`MKLocalPointsOfInterestRequest`:** a centre plus a radius up to `maxRadius`, filtered by category. `MKMapItem`
  gives the name, phone, URL, category and time zone. **No ratings, reviews, photos or opening hours** through the
  public API, so the app shows none.
- **Not on Android.** MapKit JS (web) has a free daily limit of 250,000 map views and 25,000 service calls per Apple
  Developer membership, but it needs a MapKit JS key from the owner.

### TomTom — adapter built and unit-tested; needs `TOMTOM_API_KEY` (not set)

- **Calculate Route:**
  - `travelMode`: car, pedestrian, bicycle, motorcycle (beta), and others;
  - `maxAlternatives` 0–5;
  - `avoid`: tollRoads, motorways, ferries, …;
  - `departAt` or `arriveAt`;
  - `traffic=true` ("Use all available traffic information during routing");
  - up to 150 waypoints;
  - `trafficDelayInSeconds` in the summary.
- **Coverage (routing coverage page, edited 17 Sep 2026):** real-time traffic is ✔ for India, the United States, the
  United Kingdom and Germany.
- **Pricing (docs.tomtom.com/pricing):** free monthly requests per API:
  - Routing 20K;
  - Search API 2.5K;
  - Places Search Details 5K;
  - Traffic Incidents 2.5K;
  - Traffic Flow Segment Data 20K;
  - traffic tiles 200K.

  Prices above the free tier, and whether requests fail or are charged past it, are **not stated** on that page.
- **Traffic tiles:** not used yet. They need a key in the tile URL, so they need a tile-only restricted key or a
  proxy.

### Mappls (MapmyIndia) — adapter live on staging; needs `MAPPLS_STATIC_KEY` (not set)

- Covered in `docs/MAPS_MAPPLS_INTEGRATION.md`.
- `route_traffic` searches routes with live traffic, India only. Walking is only on `route_adv`.
- **No published quotas.** A 403 means a daily or hourly limit was reached.
- **Profiles:** this app sends two-wheeler requests to Mappls `biking`. **Confirm with Mappls** that `biking` means a
  motorised two-wheeler.
- **Display licence over an OSM basemap:** still needs human review.

### Google Maps Platform — not used (licence conflict with our basemap)

- **Free monthly caps per SKU:** Essentials 10,000, Pro 5,000, Enterprise 1,000.
- **Compute Routes:** Essentials $5 / 1,000; Pro $10 / 1,000.
- **Places Text / Nearby Search Pro:** $32 / 1,000.
- **Navigation Request:** $25 / 1,000.
- **Routes API travel modes:** DRIVE, BICYCLE, WALK, TWO_WHEELER, TRANSIT. WALK, BICYCLE and TWO_WHEELER are beta,
  with a warning that must be shown to the user.
- **Terms:** the service terms forbid using Directions content with a non-Google map. I could not load the current
  Routes and Places sections.

### Mapbox — not used

- **Pricing:** Directions has 100,000 free requests a month, then $2.00 / 1,000. Mobile maps are free up to 25,000
  monthly active users. Search Box is free up to 2,500 sessions a month (standard pricing).
- **Directions API:**
  - profiles: `driving-traffic`, `driving`, `walking`, `cycling`;
  - up to 25 coordinates;
  - up to 2 alternatives;
  - `exclude`: motorway, toll, ferry, …;
  - `depart_at` for driving; `arrive_by` for driving only;
  - `annotations=congestion` only on `driving-traffic`.
- **Terms:** the product terms PDF was not read.

### Public OpenStreetMap services — used on staging only (owner approved 27 Nov 2026)

**FOSSGIS OSRM** (`routing.openstreetmap.de`):

- **Policy:** "One request per second max", "No scraping, no heavy usage", a valid User-Agent, and attribution.
- **Data:** OSRM 5.27.1, worldwide car / bike / foot, updated "roughly every two days".
- **Tested live from staging:** real routes in India, the US, the UK and Japan.
- **Limits found:** `exclude=toll` is rejected ("Exclude flag combination is not supported"), so the app offers no
  avoid options on OSM. There are no alternatives for some city trips, and no traffic.

**Nominatim:**

- **Policy:** "an absolute maximum of 1 request per second", an identifying User-Agent, caching, and **no
  autocomplete**.
- **Tested:** it works from a normal machine but answers **403 from Supabase's Edge servers**.

**Photon** (Komoot):

- **Policy:** fair use.
- **Tested:** it works from a normal machine but answers **403 from Supabase's Edge servers**.

**Overpass:**

- **Policy:** "No more than 10,000 queries per day", divided by 100 for regular use; "Commercial use should use
  self-hosted or paid Overpass servers".
- **Tested:** both public instances timed out or answered "at capacity" during testing.

**Decision:** keyless place search therefore does not work from our server. I did **not** move these calls onto the
phone, because that would send her location and IP address straight to a third party. Android place search needs a
TomTom (or Mappls) key.

**Production:** `OSM_PUBLIC_FALLBACK` must be off.

## What a production launch needs (requires human action)

1. **TomTom:** create an account and an API key; set `TOMTOM_API_KEY` as a Supabase secret; check the plan's quota
   behaviour.
2. **Mappls:** set `MAPPLS_STATIC_KEY`; confirm the display terms over an OSM basemap and what `biking` covers.
3. **OSM fallback:** turn `OSM_PUBLIC_FALLBACK` off (or never set it) on the production project.
4. **Web:** to show Apple Maps on the web, create a MapKit JS key. Otherwise keep MapLibre.
5. **Transit, ratings, reviews, photos:** these need Google, with a Google basemap on Android and web. Decide before
   building.

Sources:
- [Apple MKDirections.Request](https://developer.apple.com/documentation/mapkit/mkdirections/request)
- [Apple MKRoute](https://developer.apple.com/documentation/mapkit/mkroute)
- [Apple MKDirectionsTransportType](https://developer.apple.com/documentation/mapkit/mkdirectionstransporttype)
- [Apple MKLocalPointsOfInterestRequest](https://developer.apple.com/documentation/mapkit/mklocalpointsofinterestrequest)
- [Apple MKMapItem](https://developer.apple.com/documentation/mapkit/mkmapitem)
- [MapKit JS](https://developer.apple.com/maps/mapkitjs/)
- [TomTom pricing](https://docs.tomtom.com/pricing)
- [TomTom Calculate Route](https://docs.tomtom.com/routing-api/documentation/tomtom-maps/calculate-route)
- [TomTom market coverage](https://docs.tomtom.com/routing-api/documentation/tomtom-maps/v1/product-information/market-coverage)
- [Mapbox pricing](https://www.mapbox.com/pricing)
- [Mapbox Directions API](https://docs.mapbox.com/api/navigation/directions/)
- [Mapbox ToS](https://www.mapbox.com/legal/tos)
- [Google Maps Platform pricing](https://developers.google.com/maps/billing-and-pricing/pricing)
- [Routes API travel modes](https://developers.google.com/maps/documentation/routes/reference/rest/v2/RouteTravelMode)
- [Google Maps service terms](https://cloud.google.com/maps-platform/terms/maps-service-terms)
- [Nominatim usage policy](https://operations.osmfoundation.org/policies/nominatim/)
- [OSRM demo server](https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server)
- [FOSSGIS routing](https://routing.openstreetmap.de/about.html)
- [Overpass API](https://wiki.openstreetmap.org/wiki/Overpass_API)
- [Mappls Route API](https://developer.mappls.com/documentation/sdk/rest-apis/mappls-routing-api/readme/)
