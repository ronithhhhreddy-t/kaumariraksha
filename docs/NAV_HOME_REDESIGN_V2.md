# Menu + Home redesign (v2) and safety logic (27 Nov 2026)

Screenshots: `docs/screenshots/nav-home-v2/` (`before/` = the screens that were criticised). All captures are from the
iPhone 18 Pro Max simulator and the Android emulator; **no physical device was used**. Nothing is committed.

## 1. Feature inventory (source of truth: `apps/mobile/src/nav/config.ts`, unchanged)

55 features in 6 groups, all kept, same ids, routes, labels (en/te/hi), PIN flags and statuses. No second list was
created: the drawer, its search, Sakhi's guide (`routeForFeature`) and the tests all read this one registry.

| Group | Features |
|---|---|
| **Dashboard** (1) | Dashboard |
| **Protect** (15) | Safety Shield · Emergency SOS · Silent SOS · Voice Safety *(partial)* · Safe Mode *(partial)* · Walk With Me · Arrival Timer · Fake Call · Trusted Contacts · Helplines · SOS History · Offline Safety · Night Drop *(partial)* · Safety Triggers · Accessibility |
| **Locate** (9) | Safe Map · Report an Incident *(partial)* · Safer Routes *(partial)* · Live Trips · Cab Tracking *(partial)* · Safe Spaces · Nearby Help Points · Disaster Alerts *(partial)* · Child Safety QR |
| **Nurture** (10) | Maternal Dashboard · Pregnancy Tracker · Medical ID · Danger Signs · Vaccination Calendar · Nutrition / Poshan Thali · Mental Wellness / Manasu · ASHA Connect *(partial)* · Children Profiles · Kids' Safety Mode |
| **Empower** (12) | Sakhi AI Assistant · Scam Detection · Missing Child Assistance · Online Abuse Protection · Tracker Scan *(blocked)* · Safety Planning 🔒 · Legal Library · Complaint Generator · Government Schemes · Scheme Applications · Encrypted Safety Vault 🔒 · Safety Journal 🔒 |
| **Account** (8) | Notifications · Privacy & Security · Permissions · Offline Downloads · Settings · Demo Mode · About · Help Centre |

Verified by automated test that each one opens a real screen: `apps/mobile/tests/nav.test.ts` and `sakhi-guide.test.ts`.
On the devices: `scripts/nav-test.sh` deep-links all 55 (last result 55/55 on iOS and Android).

## 2. Menu (drawer) — `apps/mobile/src/nav/drawer.tsx`

| Problem (before) | Now |
|---|---|
| Several groups open at once; a long settings-like list | Accordion: **one** category open at a time. Opened from Home, all categories start **collapsed**, so the whole structure (Dashboard + 5 categories with counts) fits on one screen. Opened from a feature, its own category is open |
| Categories looked alike | Each category: tinted icon circle (Protect red, Locate blue, Nurture green, Empower violet, Account grey), title, **count badge**, rotating chevron, and a dot when the current screen is inside a collapsed category |
| Large profile card | One compact row: initials, name, account type ("Guest · on this phone only" or e-mail), small **Demo** tag (its accessibility label says "Demo data, not a verified identity") |
| Search felt detached | Pill search directly under the profile, "Search 55 features". Searches labels in en / te / hi, descriptions, category names and **Sakhi's guide keywords** (e.g. "evidence" finds the Vault). Results are a flat list with the category under each name. Only registered items can appear |
| No prioritisation | **Recent**: the last 4 features she opened from the menu, kept in the encrypted local state (`settings.navRecents`). Nothing is pre-filled or invented |
| Language selector and version not integrated | Pinned footer (does not scroll): full-width segmented control English / తెలుగు / हिन्दी, plus the version line |
| Too wide | Width `min(320, 84% of screen)`, so the page behind stays visible on large phones |

Kept: spring slide-in (fade with Reduce Motion), dimmed scrim, close by ✕, scrim tap, left swipe or Android back
(`onRequestClose`); `navigationBarTranslucent` for edge-to-edge Android; navigation uses `withAnchor` so back
always works.

## 3. Home — `apps/mobile/app/(tabs)/home/index.tsx`

| Problem (before) | Now |
|---|---|
| Hero too tall, 100-point orb dominating | Compact hero: ☰ · wordmark · ⚙ · **one** hold-to-SOS. The readiness becomes a **58-pt ring** inside a card that says what it is: "Setup readiness: 6 of 6 safety steps done · not a measure of risk". Tap it to see the checklist (trusted contact, second contact, both PINs, Medical ID, name, practice drill) |
| Status claims not tied to facts | "Your safety companion is ready." only when contacts **and** the PIN **and** location (permission or demo location) exist. Otherwise "A few things still need setting up." "Safe Mode is listening" only when it is |
| Decorative week dots | The week strip shows **real** SOS / drill history per day and a sentence: "This week · 1 drill · 13 SOS alerts" (demo history) |
| White sheet overlapping the hero | Hero with rounded bottom corners; content starts below it, no overlap |
| Oversized trusted-circle card | One row: overlapping initials, "Trusted circle · 3", names, "Manage" |
| Duplicate SOS | The SOS accessory above the tab bar is **hidden on Home** (iOS: `NativeTabs.BottomAccessory` rendered only off Home; Android: the glass capsule likewise). Every other screen still has it, so SOS is always one reach away and never twice on one screen |
| Bottom navigation covering content | Content padding clears the tab bar (and on Android the floating pill); the last section scrolls fully into view |
| No order of importance | Sections in order: **Protection** status rows (contacts, location permission, notifications, PINs, Safe Mode switch) → Trusted circle → Quick actions (Protected journey, Share location, Safe places, Ask Sakhi, Safety plan, Fake call) → **Nearby safety** (score + nearest 24×7 help, labelled "demo location" and "straight-line estimate") → Recent activity (SOS / drills only, no logs) |

## 4. Safety logic added to the shared core (tested, not yet connected to a live route)

**Protected journey monitor** — `packages/core/src/journey.ts`, 10 tests:

- **Corridor by mode:** a fix counts as on route within the corridor width for its mode (walk 60 m, auto / cab /
  own vehicle 150 m, bus 220 m).
- **Filtering GPS noise:**
  - fixes with accuracy worse than 100 m are ignored;
  - the accuracy radius is subtracted from each distance;
  - it asks only after **3 consecutive** off-route fixes **and** a minimum time (walk 90 s, vehicles 60 s, bus 120 s).
- **Other triggers for asking "Are you safe?":**
  - a stall: no progress towards the destination for 8–12 min (e.g. a parked cab);
  - an overdue trip: more than 1.5 × ETA + 10 min, asked once.
- **Her answers:**
  - **"I'm safe"** starts a 10-minute detour window, which ends early once she is back on route;
  - **"Need help"**, or no answer within 2 min, returns `escalate`, which the app hands to the coordinator's existing
    check-in → countdown flow.
- **No direct SOS:** the monitor never starts an SOS itself.

**Dynamic safety-zone alerts** — `packages/core/src/zones.ts`, 5 tests:

- **Model:** builds on the existing `computeScore` (time of day, moderated reports decaying over 72 h, distance to
  staffed help).
- **When it alerts:** only when the band gets **worse**, with a 10-minute cooldown and at least 150 m of movement, so
  GPS jitter never re-alerts.
- **Sensitivity:** low / normal / high moves the band edges.
- **Confidence:** low / medium / high, from how much fresh verified data exists; a low-confidence alert says it is a
  rough estimate.
- **Explanation:** every alert carries its reasons.
- **No invented statistics:** it never makes up crime figures.

## 5. Real maps, traffic, places, cab and payment — assessment

| Capability | Status | What is needed |
|---|---|---|
| Base map, 3D buildings, current location, offline packs | **Working** (MapLibre + OpenFreeMap / OSM) | — |
| Road routing, alternatives, ETA | **Not connected** (Safer Routes shows straight-line estimates and says so) | A routing provider. Options: self-hosted **OSRM** or **Valhalla** on OSM India data (no per-request licence, needs a server); **Mappls (MapmyIndia)** routing; **Google Routes API**. Each needs credentials or hosting. **Owner decision** |
| Live traffic, closures, incidents | **Not available** | Licensed traffic data (Google Routes with traffic, Mappls, TomTom / HERE India). OSM has no live traffic. Nothing fake is shown |
| Place search (restaurants, cafés, cinemas) | **Not connected** | Google Places / Mappls / Foursquare with a key. Sakhi must quote ratings only from the provider (its tool registry would get a `search_places` tool that returns provider data verbatim) |
| Protected journey on the phone | Core logic ready (§4) | Needs a route from a provider; until then Walk With Me uses the arrival timer |
| Uber / Ola | **Not integrated** | Uber's Ride Request API is restricted to approved partners; Ola has no public booking API. Supported today: **deep links** to open the app with pickup and drop pre-filled (no fares, no booking). No ride is ever shown as booked |
| Payments | **Not integrated, by design** | Any payment needs explicit confirmation in the provider's own UI |
| Emergency evidence | **Working** (`record_audio` during SOS: encrypted chunks, SHA-256 hashes, vault, timeline) | No covert recording; no "sent to police" claim without an authorised channel |

## 6. Verification (27 Nov 2026)

| Check | Result |
|---|---|
| `npm run test -w @mother/core` | **311 / 311** (new: journey 10, zones 5) |
| `npm run test -w @mother/mobile` | **24 / 24** (new: menu search en/te/hi + no dead routes) |
| web / admin tests | 20 / 20, 20 / 20 |
| typecheck core · mobile · admin | clean |
| web / admin production builds | built |
| Sakhi evaluation | 170/170, urgent recall 100 %, false SOS 0/247 (unchanged) |
| iOS Release build (phone + watch) | exit 0, installed on the iPhone 18 Pro Max simulator |
| Android release build | exit 0, installed on the emulator |

Screens inspected on the devices (`docs/screenshots/nav-home-v2/`):

- **iOS:** Home (top and scrolled to the bottom); the menu collapsed, with Recent, with Protect / Nurture / Account
  expanded, and with Empower expanded in Telugu; search ("vaccine" → Vaccination Calendar, which opens it).
- **Android:** Home with an active SOS, Home after it ended, and Home scrolled; the menu collapsed.

Fixed during the device checks:

- **iOS status bar:** the blue hero left a pale strip under the status bar; a blue status-bar strip now covers it on
  both platforms.
- **Recent activity order:** it listed the *oldest* events; it now shows the newest first.
- **Silent SOS on Home:** silent alerts were shown on Home, where someone looking over her shoulder could see them.
  They are now kept out of Home's activity list and week count; they stay in SOS History.
- **Leftover demo SOS:** one demo SOS was still running on each platform (demo mode: nothing real was sent). Both
  were ended with the demo PIN.

**Not done in this pass:**

- No physical devices were tested.
- Small-phone layout, dark mode and large text were not checked on a device.
- The web Home and web navigation were not reworked again (only the styles from the previous pass apply).
- The journey and zone logic is tested in the shared core but not yet wired into a live route screen, because no
  routing provider is connected (§5).
