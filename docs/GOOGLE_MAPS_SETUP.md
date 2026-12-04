# Google Maps Platform set-up for MOTHER:001 (Android + web + server) — 28 Nov 2026

iPhone uses Apple MapKit and needs no Google key. Android and the web use Google; our server uses Google for routes
and places shown on Google maps only (Google's terms forbid Google route content on a non-Google map).

## 1. Project and billing (owner)

1. In the Google Cloud console, create a project (e.g. `mother001-maps`) and attach a **billing account**. Google
   Maps Platform will not serve requests without billing.
2. **Enable these APIs** (APIs & Services → Library):

   | API | Used by | Why |
   |---|---|---|
   | Maps SDK for Android | Android key | Map tiles on Android |
   | Navigation SDK | Android key | In-app turn-by-turn, voice guidance, rerouting (Android) |
   | Routes API | Server key | Routes, alternatives, traffic-aware times, tolls |
   | Places API (New) | Server key | Nearby, text search, autocomplete, details, photos, reviews |
   | Geocoding API | Server key | "What's here?" (reverse geocoding) |
   | Maps JavaScript API | Browser key | Map on the web |

3. Set **budget alerts** (Billing → Budgets) and per-API **quotas** (APIs & Services → each API → Quotas) before
   switching anything on for real users.

## 2. Three keys, each restricted (Credentials → Create credentials → API key)

| Key | Application restriction | API restriction | Where it goes |
|---|---|---|---|
| **Android** | Android apps: package `in.mother001.app`, SHA-1 `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25` (the current build's signing key, the Expo debug keystore). Add the Play upload / app-signing SHA-1 later | Maps SDK for Android, Navigation SDK | `apps/mobile/.env.local` → `GOOGLE_MAPS_ANDROID_API_KEY` (built into the APK; restricted, so not privileged) |
| **Server** | None possible (Supabase Edge has no fixed IP); keep it server-only | Routes API, Places API (New), Geocoding API | Supabase secret `GOOGLE_MAPS_SERVER_KEY` (never in an app) |
| **Browser** | Websites: `http://localhost:5173/*`, `http://127.0.0.1:5173/*`, and your deployed web origin | Maps JavaScript API | `apps/web/.env.local` → `VITE_GOOGLE_MAPS_BROWSER_KEY` |

Enter them with the hidden-input script (nothing is printed or kept in shell history):

```bash
zsh scripts/set-google-keys.sh
```

Then rebuild Android (the key goes into the Android manifest at prebuild):

```bash
zsh scripts/android.sh --rebuild
```

## 3. Expected cost (Google's global price list read 27 Nov 2026; confirm in the console)

Every SKU has a free monthly cap: Essentials 10,000, Pro 5,000, Enterprise 1,000 billable events.

| What the app does | SKU (as documented) | Free / month | Price after (per 1,000) |
|---|---|---|---|
| Show the Android map | Maps SDK (mobile) | unlimited | — |
| Show the web map | Dynamic Maps | 10,000 loads | $7.00 |
| Route with live traffic (drive) | Compute Routes **Pro** (TRAFFIC_AWARE is a Pro feature) | 5,000 | $10.00 |
| Two-wheeler route | Compute Routes **Enterprise** (two-wheel routing is an Enterprise feature) | 1,000 | not confirmed on the pages read |
| Walk / cycle route (no traffic preference) | Compute Routes Essentials | 10,000 | $5.00 |
| Category search (police, cafés…) | Nearby Search Pro, or Enterprise when rating counts / websites are asked for | 5,000 / 1,000 | $32.00 (Pro) |
| Text search | Text Search Pro / Enterprise | 5,000 / 1,000 | $32.00 (Pro) |
| Place card with reviews and photos | Place Details Enterprise + Atmosphere, Place Photos | 1,000 | not confirmed |
| Turn-by-turn in the app (Android) | Navigation Request (Enterprise), per destination | 1,000 | $25.00 |

**How the app keeps cost down:** results are cached for 15 minutes on the server; search runs on submit, and
autocomplete only after 3 letters with a 350 ms pause and one session token per search; place details (reviews and
photos) are fetched only when she opens a card; routes are requested when she opens Directions, not on every pan.

**Rough pilot estimate** (500 active users, each: 4 searches, 3 place cards, 4 routes, 1 navigated trip a week ≈
2,000 searches, 1,500 cards, 2,000 routes, 500 navigations a month): inside the free caps except possibly Place
Details Enterprise (1,500 > 1,000 free). Recheck before a wider launch.

## 4. Attribution and display rules we follow

- Google routes and places are only shown on a Google map (Android, web). iPhone never shows Google content.
- Place cards from Google show "Google Maps" attribution, a link to the place on Google Maps (`googleMapsUri`), and
  the author's name for every review and photo.
- Google route text is **not** read aloud by our own text-to-speech (Google's terms forbid converting Google Maps
  content into synthesized speech). Spoken guidance on Android comes from the Navigation SDK itself.
- Walk, cycle and two-wheeler routes from Google are beta; the app shows Google's required warning on those routes.
- The Navigation SDK's terms dialog is shown to her before the first navigated trip, as the SDK requires.
