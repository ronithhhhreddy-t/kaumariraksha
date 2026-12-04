# Platform-native maps: Apple Maps on iPhone, Google Maps on Android and web — 28 Nov 2026

Owner decision (28 Nov 2026): **iOS → Apple MapKit · Android → Google Maps Platform · Web → Google Maps JavaScript
API.** Every platform shares the same safety engine, journey checks, SOS coordinator, trusted contacts and Sakhi.

## 1. What each platform uses

| | iPhone | Android | Web |
|---|---|---|---|
| **Map** | Apple Maps (expo-maps) | Google Maps through the Navigation SDK's `MapView` | Google Maps JavaScript API |
| **Map when no Google key is set** | — | MapLibre + OpenStreetMap | Leaflet + OpenStreetMap |
| **Place search / categories** | Apple MapKit (on the device) | Google Places (New), via our server | Google Places, via our server |
| **Place card extras** | Look Around | Rating, open now, weekly hours, photos and reviews (with authors), "View on Google Maps" | Rating in results |
| **Autocomplete** | — (search on submit) | Google Places Autocomplete (session tokens, from the 3rd letter, 350 ms pause) | — |
| **Reverse geocoding** | — | Long-press drops a pin with Google's address | — |
| **Routes, alternatives** | Apple MapKit; a server provider with live traffic when one exists (TomTom / Mappls) | Google Routes API v2 (up to 3 alternatives, stops, avoid tolls / highways / ferries, tolls) | Google Routes on a Google map, else TomTom / OSM |
| **Traffic** | Apple's traffic layer; route times labelled "live traffic not stated" | Google traffic layer; TRAFFIC_AWARE routing ('live'), delay = duration − staticDuration | Google traffic layer |
| **Turn-by-turn** | MOTHER:001 in-app guidance (manoeuvres, progress, re-routing, arrival) + hand-off "Spoken directions in Apple Maps" | **Google Navigation SDK**: Google's header, lanes, **voice guidance**, re-routing, arrival; MOTHER:001's safety checks run on its location updates | Hand-off "Spoken directions in Google Maps" (no in-browser turn-by-turn) |
| **Shared safety** | deviation check, zone alerts, SOS coordinator, watch line | same code (`journeyTick`, `tickZone`, coordinator) | shared `assessRoute`; trip watch |

**Why the Navigation SDK also draws the Android map:** Google's set-up guide says "You cannot use the Navigation SDK
and Maps SDK in the same app", and in-app voice guidance needs the Navigation SDK. So `expo-maps`'s Google view
(Maps SDK) is not used on Android.

**No Google content on Apple maps:** the server returns Google routes and places only for requests that say they
will be shown on a Google map (`surface: 'google'`).

## 2. Compatibility checks (done before adding SDKs)

| Check | Result |
|---|---|
| `@googlemaps/react-native-navigation-sdk` | 0.19.1 (16 Nov 2026), Navigation SDK for Android 8.1.0; peer `react-native >= 0.87` (we use 0.88.1); **requires the New Architecture** (on in Expo 58) |
| Android SDK levels | the SDK needs target SDK 36 (Expo 58: target 36, compile 37); minSdk 24 (we use 26) |
| Expo config plugin | The package plugin also edits the iOS AppDelegate and requires an iOS Google key, so it is **not used**. `plugins/with-google-navigation-android.js` applies only its Android steps (core library desugaring, Jetifier). The Android key is written by Expo from `android.config.googleMaps.apiKey` |
| iOS | the package is excluded from iOS autolinking (`expo.autolinking.ios.exclude`); expo-maps is excluded from Android autolinking |
| Expo Go | not supported (native SDKs). Builds are development / release builds (`scripts/android.sh`, Xcode) |
| MapLibre | kept: Android fallback until the Google key is verified, and used by Safer Routes pages |
| Build results | see §5 |

## 3. Keys, billing and costs

See **`GOOGLE_MAPS_SETUP.md`** for:
- the APIs to enable;
- the three keys (Android-restricted to `in.mother001.app` + SHA-1; server, API-restricted; browser,
  origin-restricted);
- the hidden-input script `scripts/set-google-keys.sh`;
- the cost table with the free caps.

The server key never ships in an app. The Android and browser keys are client keys by design and are restricted.

## 4. Honesty rules (in code and tests)

- **Traffic labels:**
  - `traffic: 'live'` only for Google TRAFFIC_AWARE driving / two-wheeler, TomTom traffic, or Mappls `route_traffic`.
  - Google walk / cycle routes say "No traffic data".
  - Apple says "live traffic not stated".
- **Alternatives** are only the provider's own (Google returns none with stops).
- **Required notices are shown:**
  - Google's beta warning on walk, cycle and two-wheeler routes;
  - Google review and photo authors on every review and photo;
  - "View on Google Maps" on Google place cards;
  - "Google Maps" attribution.
- **No synthesized speech of Google route text** (Places policies list "convert text-based driving times into
  synthesized speech" as prohibited). Voice comes from the Navigation SDK.
- **The web "Safer route" page used to draw three invented routes** ("Direct / Via main road / Past help points").
  It now shows only real routes from the maps service. The web trip watch also uses a real road route, or says it is
  watching a straight line.

## 5. Tests and verification (28 Nov 2026)

| What | Result |
|---|---|
| Core unit tests | 349 passed (Google Routes / Places / autocomplete / reverse / surface rules: `tests/maps-google.test.ts`) |
| Sakhi eval | 170/170, hold-outs 40/40, 32/32, 64/64, unchanged. New routes: "share my location with Amma" → share live location (with confirmation); "compare travel time" → directions; "find a cinema and show the route" → cinemas on the map |
| Mobile unit tests + typecheck | 24 passed, clean |
| Web build | passes; Safer route verified in the browser with real TomTom routes (OpenStreetMap map, no Google key yet), desktop and phone widths |
| Staging `maps` function | deployed with Google support; **inactive until `GOOGLE_MAPS_SERVER_KEY` is set** |
| Android release build with the Navigation SDK | passes (prebuild + Gradle). Desugaring and Jetifier applied. The app runs on the emulator with the MapLibre fallback (no key yet); no crash |
| iOS release build | passes. The Google SDK is not linked on iOS; Apple Maps search still verified (cafés near the demo position) |
| Live staging maps tests | 8/8 (unchanged chain for non-Google maps) |
| Google map, places, routes and navigation on a device | **not verified: no Google keys yet** |
