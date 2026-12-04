# MOTHER:001 — Apple Maps-style Safe Map, global providers, navigation, safety layer: final report (27 Nov 2026)

**Scope of this pass:** the Safe Map tab is rebuilt in the iOS 26 Maps style; the maps providers become a global
chain; real directions with turn-by-turn and re-routing; protected journeys on the map; progressive safety alerts;
Sakhi place discovery; a watch journey line.

**Not committed.** Every change is in the working tree, waiting for the owner's go-ahead.

**Testing:** on the iPhone 18 Pro Max simulator, the Apple Watch Series 12 simulator and the Mother_Pixel Android
emulator. **No physical phone or watch was used.**

## Phase 0: what existed before this pass

| Feature | Existing implementation | Provider | Gap found |
|---|---|---|---|
| Safe Map | MapLibre 3D map, glass help-point bubbles, search panel, safety score, offline packs | OpenFreeMap / OSM | No real search, routes or directions; did not look like Apple Maps |
| Safer Routes | Destination chips; Mappls road routes through the `maps` function | Mappls (no key → `not_configured`) | No routes without the key; India only |
| Help points | Verified list (Visakhapatnam), offline | MOTHER:001 data | Pilot city only |
| Safety score | `computeScore` + `zones.ts` (progressive alerts) | own data | Zones not used anywhere yet |
| Journeys | `journey.ts` route-deviation monitor (tested) | — | No screen used it |
| Sakhi | On-device brain; `find_help_point` opens the map | — | No outing / place discovery |
| Watch | SOS, check-ins, PIN | — | No journey information |

## What was built

| Area | Files |
|---|---|
| Apple Maps on iPhone (expo-maps), MapLibre on Android, one props contract | `apps/mobile/src/map/canvas.ios.tsx`, `canvas.tsx`, `types.ts` |
| Native Apple MapKit search, points of interest, directions | `apps/mobile/modules/mother-native/ios/MapKitServices.swift` (+ module registration) |
| Provider service (Apple on device / server chain, capability-driven controls) | `apps/mobile/src/map/service.ts` |
| iOS 26-style UI kit: sheet, control stack, search pill, action buttons, stats row, mode bar | `apps/mobile/src/map/ui.tsx` |
| Browse / place card / directions / navigation / deviation check | `apps/mobile/src/map/panels.tsx`, `apps/mobile/app/(tabs)/map/index.tsx` |
| Global provider layer: Mappls, TomTom, public OSM (OSRM, Nominatim, Photon, Overpass); capabilities; validation | `server/supabase/functions/_shared/maps.ts` |
| Edge Function provider chain (`caps`, `route`, `nearby`, `search`), OSM 1 request/s slot, cache | `server/supabase/functions/maps/index.ts` (deployed to staging) |
| Navigation progress, re-route rule, route safety, formatting | `packages/core/src/navigation.ts` |
| Configurable "are you safe?" answer window | `packages/core/src/journey.ts` (`answerMs`) |
| Sakhi outings: `find_places` tool, outing intent, honest phrases | `packages/core/src/sakhi/{brain,tools,phrases}.ts`, `apps/mobile/src/sakhi/runtime.ts` |
| Watch journey line | `targets/watch/AppModel.swift`, `Views/HomeView.swift`, `src/sos/engine.ts` (`setWatchJourney`) |
| Safer Routes moved onto the service | `apps/mobile/app/(tabs)/map/route.tsx` |

## Feature status

| # | Feature | Status |
|---|---|---|
| 1 | Figma-inspired map UI (search pill, sheet detents, controls, place card, directions sheet, GO, route bubbles) | **Implemented and verified** (iPhone and Android simulators, screenshots) |
| 2 | Apple Maps basemap, 3D, Look Around (iPhone) | **Implemented and verified** (simulator). Look Around opens Apple's viewer; not screenshotted |
| 3 | Real place search and categories, iPhone (Apple MapKit) | **Implemented and verified**: Kailashigiri search; Cinemas and Cafés categories |
| 4 | Real place search, Android | **Requires API credentials** (TomTom or Mappls). The public geocoders refuse Supabase's servers; Overpass was overloaded. The app shows an honest message |
| 5 | Real road routes, iPhone (Apple) | **Implemented and verified**: drive with three alternatives, walk |
| 6 | Real road routes, Android / server (OSM, staging) | **Implemented and verified**: India, US, UK and Japan (live test 8/8) and on the emulator |
| 7 | Route alternatives | **Implemented and verified** (Apple: 3 drive alternatives). OSM gives alternatives only sometimes |
| 8 | Transport selector (only supported modes) | **Implemented and verified**: Apple drive / walk / cycle / transit; OSM drive / walk / cycle |
| 9 | Two-wheeler routes | **Requires API credentials** (Mappls or TomTom). It is refused rather than faked without them |
| 10 | Transit directions | **Unsupported in some regions.** Apple gives time only where it has it. A full transit provider (Google) would need **commercial approval** and a Google basemap |
| 11 | Multiple stops, add / remove / reorder / swap | **Implemented, not fully verified** (UI and code paths built; a multi-stop route was not captured on screen) |
| 12 | Leave at / arrive by | **Implemented, not fully verified**: Apple (and TomTom); the pill is hidden on OSM |
| 13 | Avoid tolls / highways / ferries | **Implemented, not fully verified**: Apple tolls / highways, TomTom / Mappls all three; hidden on OSM (its server rejects them) |
| 14 | GO → turn-by-turn navigation (next manoeuvre, distance, ETA, remaining) | **Implemented and verified** (iPhone Apple route; Android OSM route). Demo movement is simulated and labelled |
| 15 | Re-routing after deviation | **Implemented and verified**: after "expected detour" a new route came from her position |
| 16 | Live traffic in route times | **Requires API credentials**: Mappls (driving, India) or TomTom (IN / US / GB / DE coverage). Apple's times are labelled "live traffic not stated" |
| 17 | Traffic layer | **Implemented and verified (iPhone)**: Apple's layer. **Not implemented (Android)**: needs TomTom traffic tiles and a tile key or proxy |
| 18 | Incidents and closures | **Not implemented**: no source wired (TomTom Incidents needs the key). Apple advisories are shown when present |
| 19 | Safety overlays (help points, reports) | **Implemented and verified**. Reports are synthetic in demo mode and labelled |
| 20 | Route safety assessment (lowest score, help near, limited-data flag) | **Implemented and verified** (on route cards) |
| 21 | Progressive safety alerts during navigation (sensitivity presets, worsening only, cooldown) | **Implemented, not fully verified** on screen (logic unit-tested in `zones.test.ts`). Custom numeric threshold: **not implemented** |
| 22 | Official advisories / verified incidents | **Not implemented** (no licensed source). Moderated reports are not yet synced to the map |
| 23 | Sakhi place discovery ("good places near me", cafés, cinemas, parks…) | **Implemented and verified** (iPhone: Sakhi → map → real cafés). Ratings, reviews and showtimes: none, and Sakhi says so |
| 24 | Protected journey: route-deviation check with 4 answers, configurable answer window, escalation through the coordinator | **Implemented and verified**: question, detour → re-route, arrival. "I need help" / no-answer escalation is coded on the existing coordinator paths (`trigger('button')`, `startCheckin`) but was **not pressed** in this pass |
| 25 | Trusted-contact sharing during the map journey | **Implemented, not fully verified**: "Contact Amma" opens an SMS composer (nothing sent in demo mode). Live share-link creation from the map journey is **not implemented** |
| 26 | Journey recovery after restart | **Not implemented** |
| 27 | Watch journey line (time left, ETA, place if allowed, "Are you safe? Check phone") | **Implemented and verified** (watch simulator screenshot) |
| 28 | Web app maps / directions | **Not implemented** in this pass (`proxyMapsProvider` is ready for it) |
| 29 | Cab providers (Uber / Ola) | **Not implemented** in this pass. Assessment from the earlier pass stands: official booking APIs need partner approval, so deep links only |
| 30 | Production provider set-up (TomTom / Mappls keys; OSM fallback off) | **Requires API credentials** and the owner's decision |

## Tests run (27 Nov 2026)

| Suite | Result |
|---|---|
| `packages/core` (unit) | **338 passed** (was 320; +14 global maps / navigation, +4 Sakhi outings) |
| `apps/mobile` (unit, incl. Android icon mapping) | **24 passed**; typecheck clean |
| `apps/web` | 20 passed |
| `apps/admin` | 20 passed |
| `server/supabase/live/maps.test.ts` (staging) | **8 passed**: bad input, caps, India / US / UK / Japan routes, two-wheeler refused, places honest |
| Sakhi scenario eval (`ml/eval/sakhi/run.ts`) | 170/170; hold-outs 40/40, 32/32 and 64/64, unchanged by the outing intent |
| iOS Release build (simulator) | exit 0 |
| Android release APK (emulator) | exit 0 |

## Screenshots

All in `docs/screenshots/maps-v3/`:

| Device | Screens |
|---|---|
| iPhone (`ios-01` … `ios-14`) | default map; search results; place card; Places / Recents; cinemas; navigation; walk directions; drive alternatives; deviation check; re-route; arrival; safety and traffic layers; Sakhi; Sakhi → cafés |
| Android (`android-01` … `05`) | default map; honest places failure; place card; OSM directions; OSM navigation |
| Watch (`watch-01`) | journey line |

`ios-03-place-card.png` was taken before the sheet-inset fix (its bottom button sits behind the SOS bar). The fix is
visible in `ios-07`, `ios-08` and `android-03`.

## Owner actions needed

1. **TomTom key:** create one, then `supabase secrets set TOMTOM_API_KEY=… --workdir server`. This switches on Android
   place search, live-traffic routing and two-wheeler routing globally.
2. **Mappls key:** optional (India). Also confirm the display terms and what its `biking` profile covers.
3. **Production:** never set `OSM_PUBLIC_FALLBACK` (it is on for staging only).
4. **Decide later:**
   - Google (transit, ratings, photos) requires a Google basemap;
   - MapKit JS for the web needs an Apple key.
5. **Commit:** review and commit when ready. Nothing is committed.

See also:
- `GLOBAL_MAP_PROVIDER_EVALUATION.md`
- `GLOBAL_COVERAGE_MATRIX.md`
- `MAPS_UI_IMPLEMENTATION.md`
- `MAP_AND_TRAFFIC_INTEGRATION.md`
- `DIRECTIONS_AND_NAVIGATION.md`
- `SAFETY_MAP_INTEGRATION.md`
- `JOURNEY_PROTECTION.md`
