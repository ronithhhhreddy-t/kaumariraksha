# Global coverage matrix (27 Nov 2026)

What actually works in each region today, and what would work once each provider key is added.

**Key:**

| Mark | Meaning |
|---|---|
| ✅ | tested live |
| 🟡 | built and unit-tested, not live-tested (needs a key) |
| 📄 | provider's documentation says so, not tested |
| ❌ | not available |

## Today: staging with no paid keys (OSM fallback on; iPhone uses Apple MapKit)

| | India (Visakhapatnam) | United States (New York) | United Kingdom (London) | Japan (Tokyo) |
|---|---|---|---|---|
| **Map on iPhone** | ✅ Apple Maps (simulator) | 📄 Apple Maps | 📄 Apple Maps | 📄 Apple Maps |
| **Map on Android** | ✅ MapLibre / OSM (emulator) | 📄 | 📄 | 📄 |
| **Drive route, server (OSM)** | ✅ 3.7 km / 5.6 min, no traffic | ✅ 1.6 km | ✅ | ✅ |
| **Walk route, server (OSM)** | ✅ | ✅ | ✅ | ✅ 3.7 km, 45 steps |
| **Cycle route, server (OSM)** | ✅ (routed-bike) | 📄 | ✅ 1.3 km | 📄 |
| **Two-wheeler route** | ❌ refused (`unsupported_mode`), no fake route | ❌ | ❌ | ❌ |
| **Routes on iPhone (Apple)** | ✅ drive / walk (simulator, see screenshots) | 📄 | 📄 | 📄 |
| **Live traffic on routes** | ❌ none labelled as live | ❌ | ❌ | ❌ |
| **Traffic layer on the map** | 📄 Apple's layer on iPhone (toggle) | 📄 | 📄 | 📄 |
| **Place search on iPhone (Apple)** | ✅ (simulator) | 📄 | 📄 | 📄 |
| **Place search on Android (server)** | ❌ public geocoders refuse Supabase's servers (403); Overpass overloaded | ❌ | ❌ | ❌ |
| **24×7 help points** | ✅ verified list, offline | ❌ list is Visakhapatnam only | ❌ | ❌ |
| **Safety check (score)** | ✅ time of day + reports + help points | 🟡 time of day only; limited data shown | 🟡 | 🟡 |

## With the owner's keys (built and unit-tested, not live-tested)

| | India | US | UK | Germany / other EU | Notes |
|---|---|---|---|---|---|
| **TomTom routing with live traffic** (`TOMTOM_API_KEY`) | 📄 ✔ | 📄 ✔ | 📄 ✔ | 📄 ✔ | TomTom's coverage page lists real-time traffic for all four |
| **TomTom search / nearby** | 📄 | 📄 | 📄 | 📄 | Opening hours with `openingHours=nextSevenDays` where TomTom has them |
| **Mappls routing with live traffic** (`MAPPLS_STATIC_KEY`) | 📄 ✔ driving | ❌ | ❌ | ❌ | India only (`route_traffic`) |
| **Mappls nearby** | 📄 | ❌ | ❌ | ❌ | |
| **Transit directions** | ❌ | ❌ | ❌ | ❌ | Apple: time only, where Apple has it. Google would be needed (licence conflict, see the evaluation) |
| **Ratings, reviews, photos** | ❌ | ❌ | ❌ | ❌ | None of the providers in use give them to apps. The app shows none and says so |
| **Movie showtimes and ticketing** | ❌ | ❌ | ❌ | ❌ | No licensed source. Sakhi says so and points to the cinema's own app |

## Language and address handling

- **Apple MapKit:** returns names and addresses in the device's language where Apple has them.
- **TomTom requests:** use `language=en-GB` (change per app language later).
- **OSM:** uses the names as mapped. In Visakhapatnam these are mostly English.
- **App labels:** the app's own labels are in English, Telugu and Hindi.

## Region-specific limits found

- **India:** the verified help-point list covers only the Visakhapatnam pilot. Elsewhere the "24×7 help" chip has no
  entries, and place search uses the providers instead.
- **OSM routing (FOSSGIS):**
  - no avoid options (the server rejects `exclude`);
  - often no alternatives;
  - not for production.
- **Apple transit:** may return time only, with no steps. GO is then disabled with an explanation.
