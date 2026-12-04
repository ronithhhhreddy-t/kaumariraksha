# Mobile navigation & feature completion report — iPhone + Android (26 Nov 2026)

> **Update (second pass, same day):** the tabs are now **Home · Protect · Map · Sakhi · More** on both platforms, and every
> menu screen lives inside one of those five tab stacks (no separate menu-only stacks). The Android app was built and
> verified on the emulator. Routes below are the current ones.

Statuses: **PASS** (works and verified) · **PARTIAL** (works with a stated limit) · **FAIL** · **BLOCKED** (needs an external
service or platform capability) · **NOT TESTED**.

## 1. Initial audit (before this change)
| | Count | Notes |
|---|---|---|
| Web menu items (apps/web/src/nav.js) | 55 | six groups: Dashboard · Protect · Locate · Nurture · Empower · Account |
| Mobile screens that already existed | 31 routes | Shield, Safe Map, Mother, Yojana, Sakhi tabs + their sub-screens, settings, SOS sheets, disguise, fake call |
| Menu items with an existing mobile screen | 27 | reused as they are (Silent SOS, Safe Mode, Walk, Contacts, Helplines, History, Map, Mother, Danger signs, Vaccines, Manasu, Medical ID, Sakhi, Scam, Legal, Complaint, Yojana, Vault, Settings, About…) |
| Items that existed only on the web | 28 | built for mobile in this change (section 6) |
| Mobile navigation | 5 native tabs only | no menu; most features unreachable from the tabs |
| Broken / issues found | Button `flex` was applied to the inner view (paired buttons never shared a row); map pack definitions lived inside the map screen | both fixed |

## 2. Hamburger button
`src/nav/drawer.tsx → MenuButton`: three-line SF Symbol in the header's Liquid Glass circle, top-left of the root screen of
all five tabs (mirrors the settings gear on the right); floating round button on the full-screen Safe Map. 38 pt target
(+10 pt hit slop), haptic tap, VoiceOver label "Open menu". Pushed screens keep the system back button instead.

## 3. Drawer
`NavDrawer` mounted once in `app/_layout.tsx`, shown in a transparent `Modal` above the native tab bar.
- **Header:** gradient MOTHER:001 mark, "Kaumari Raksha", close ✕. **Profile:** her name, "Guest · data stays on this phone", DEMO badge.
- **Search:** filters all 55 items across English / Telugu / Hindi as she types; groups auto-expand while searching.
- **Groups:** Dashboard (single row) + five collapsible groups showing item counts; only the group of the current screen
  starts open; expanded state survives closing the drawer. Indented items with a guide line, rounded rose highlight for the
  current screen, a lock icon on PIN-protected items, a short note on limited items.
- **Footer:** EN / తె / हि language switch, version + number of trusted contacts.
- **Behaviour:** spring slide from the left (instant with Reduce Motion), closes on selection / scrim / ✕ / left swipe /
  Android back (`onRequestClose`). Selecting an item uses `router.navigate`, so tabs switch instead of stacking duplicates.
- **Back:** every screen sits in a tab stack. The drawer and the More list open items with `withAnchor`, so the tab's first
  screen is underneath. iOS shows the system back button; Android's back key pops the stack, then returns to the previous
  tab (`backBehavior: history`), and at Home it leaves the app.

## 4–5. Inventory and route mapping (single source: `apps/mobile/src/nav/config.ts`)
Each entry has id, en/te/hi label, SF Symbol, group, Expo Router route, optional description, status and note.
| Group | Item | Route | Screen | Status |
|---|---|---|---|---|
| Dashboard | Dashboard | `/(tabs)/home` | existing | PASS |
| Protect | Safety Shield | `/(tabs)/protect` | new | PASS |
| | Emergency SOS | `/(tabs)/protect/sos` | new (reuses HoldToSOS + the coordinator's planner) | PASS |
| | Silent SOS | `/(tabs)/protect/silent` | existing | PASS |
| | Voice Safety | `/(tabs)/protect/voice` | new | PARTIAL — listens only while the app is open (iOS) |
| | Safe Mode | `/(tabs)/protect/safe-mode` | existing (v4 sound pipeline) | PARTIAL — app open only |
| | Walk With Me | `/(tabs)/protect/walk` | existing | PASS |
| | Arrival Timer | `/(tabs)/protect/walk?mode=arrival` | existing, titled "Arrival timer" | PASS |
| | Fake Call | `/fake-call` | existing | PASS |
| | Trusted Contacts | `/(tabs)/protect/contacts` | existing | PASS |
| | Helplines | `/(tabs)/sakhi/helplines` | existing | PASS |
| | SOS History | `/(tabs)/protect/history` | existing | PASS |
| | Offline Safety | `/(tabs)/protect/offline` | new | PASS |
| | Night Drop | `/(tabs)/protect/night-drop` | new | PARTIAL — plans the trip + timer; no ride booking exists |
| | Safety Triggers | `/(tabs)/protect/triggers` | new | PASS |
| | Accessibility | `/(tabs)/protect/accessibility` | new | PASS |
| Locate | Safe Map | `/(tabs)/map` | existing | PASS |
| | Report an Incident | `/(tabs)/map/report` | new | PARTIAL — saved on the phone, colours her map; no server sharing |
| | Safer Routes | `/(tabs)/map/route` | new | PARTIAL — straight-line check; no routing server |
| | Live Trips | `/(tabs)/map/trips` | new | PASS |
| | Cab Tracking | `/(tabs)/map/trips?mode=cab` | new (same screen) | PARTIAL — logs + shares the vehicle; no live cab feed |
| | Safe Spaces | `/(tabs)/map/places?type=safe` | new | PASS (pins marked unverified) |
| | Nearby Help Points | `/(tabs)/map/places` | new (same screen) | PASS (verified / unverified shown) |
| | Disaster Alerts | `/(tabs)/map/disaster` | new | PARTIAL — no IMD/APSDMA feed; no invented alerts |
| | Child Safety QR | `/(tabs)/map/child-qr` | new | PASS (scan notifications need the server) |
| Nurture | Maternal Dashboard | `/(tabs)/more/mother` | existing | PASS |
| | Pregnancy Tracker | `/(tabs)/more/nurture/pregnancy` | new | PASS |
| | Medical ID | `/(tabs)/protect/medical` | existing | PASS |
| | Danger Signs | `/(tabs)/more/mother/danger` | existing | PASS |
| | Vaccination Calendar | `/(tabs)/more/mother/vaccines` | existing | PASS |
| | Nutrition / Poshan Thali | `/(tabs)/more/nurture/nutrition` | new | PASS |
| | Mental Wellness / Manasu | `/(tabs)/more/mother/manasu` | existing | PASS |
| | ASHA Connect | `/(tabs)/more/nurture/asha` | new | PARTIAL — she shares manually; server link not live |
| | Children Profiles | `/(tabs)/more/nurture/children` | new | PASS |
| | Kids' Safety Mode | `/(tabs)/more/nurture/kids` | new | PASS |
| Empower | Sakhi AI Assistant | `/(tabs)/sakhi` | existing | PASS |
| | Scam Detection | `/(tabs)/sakhi/scam` | existing | PASS |
| | Missing Child Assistance | `/(tabs)/more/empower/missing-child` | new | PASS |
| | Online Abuse Protection | `/(tabs)/more/empower/online-harm` | new (links vault + complaint drafter) | PASS |
| | Tracker Scan | `/(tabs)/more/empower/tracker-scan` | new | BLOCKED — iOS gives apps no reliable tracker scan; screen guides to built-in alerts |
| | Safety Planning | `/(tabs)/sakhi/vault?plan=1` | existing vault (PIN) | PASS |
| | Legal Library | `/(tabs)/sakhi/legal` | existing | PASS |
| | Complaint Generator | `/(tabs)/sakhi/complaint` | existing | PASS |
| | Government Schemes | `/(tabs)/more/yojana` | existing | PASS |
| | Scheme Applications | `/(tabs)/more/empower/applications` | new | PASS (statuses are hers: "approved — reported by you") |
| | Encrypted Safety Vault | `/(tabs)/sakhi/vault` | existing (PIN) | PASS |
| | Safety Journal | `/(tabs)/sakhi/vault?journal=1` | existing vault notes (PIN) | PASS |
| Account | Notifications | `/(tabs)/more/account/notifications` | new | PASS (local items; account notifications need the server) |
| | Privacy & Security | `/(tabs)/more/account/privacy` | new | PASS |
| | Permissions | `/(tabs)/more/account/permissions` | new | PASS |
| | Offline Downloads | `/(tabs)/more/account/downloads` | new | PASS |
| | Settings | `/settings` | existing | PASS |
| | Demo Mode | `/(tabs)/more/account/demo` | new | PASS |
| | About | `/settings/about` | existing | PASS |
| | Help Centre | `/(tabs)/more/account/help` | new | PASS |

## 6. New screens (28) — all on shared code, no second implementations
Shared kit `src/nav/kit.tsx` (Page, Line, Pill, Toggle, Steps, Note, demo-safe `useDial`) keeps them consistent.
- Real data only: permissions read from iOS (`expo-location`, `expo-notifications`, `expo-audio`, `expo-sensors`, `expo-contacts`);
  network from `expo-network`; outbox / SMS queue from the encrypted store; SOS plan from the coordinator's own `buildPlan`;
  help points / schemes / meals / stories / vaccines from `@mother/core`; map packs from MapLibre `OfflineManager`.
- Calls go through `agent.routeNumber` (demo mode never dials 112 / 108 / 181 / 1098 or real contacts).
- QR tags: pure-JS encoder (`qrcode`) drawn with `react-native-svg`; tokens are random and replaceable.
- New store fields (encrypted): `trips`, `applications`, `notificationsRead`; reports gained `note` / `when`.
- Map packs moved to `src/platform/mappacks.ts` so the map and Offline Downloads share one definition.

## 7. Existing screens reused (27) — see the table; Walk gained an "Arrival timer" title via `?mode=arrival`.

## 8. Backend integration status
Supabase schema, RLS (107 assertions) and Edge Functions exist and are tested locally (`npm run test:db`), and the iPhone
SOS mirrors incidents through its outbox when a backend URL is configured. **No hosted Supabase project is connected**,
so: reports, ASHA sharing, trips and scheme applications stay on the phone; account notifications, child-QR scan alerts
and Realtime contact replies are shown as "needs the server". Nothing on these screens pretends to be live.

## 9. iOS verification (iPhone 18 Pro Max simulator, Release build)
| Check | Result |
|---|---|
| ☰ visible top-left on the dashboard; opens the drawer | PASS (screenshots 01, 02) |
| Groups expand / collapse; current item highlighted | PASS |
| Search "vacc" → Vaccination Calendar → tap opens it, drawer closes, More tab selected | PASS (03) |
| More → Emergency SOS (Protect tab) shows a back button | PASS (`docs/screenshots/ios/`) |
| New tab bar: Home · Protect · Safe Map · Sakhi · More (native Liquid Glass) | PASS (`docs/screenshots/ios/01-home-liquid-glass-tabs.png`) |
| **Automated run: all 55 items opened by deep link, screen mounted, app alive** | **55 / 55 PASS** (`docs/mobile-nav-test-results.md`) |
| Large text, landscape, small iPhone (SE) | NOT TESTED |
| VoiceOver walkthrough | NOT TESTED (labels set on every control) |
| Tapping every item through the drawer UI (not deep link) | PARTIAL — 3 items by hand; all 55 by deep link |

## 10. Android verification (Pixel 8 emulator, Android 16, release APK)
| Check | Result |
|---|---|
| Glass tab bar: five tabs switch, sliding pill, SOS capsule above | PASS (`docs/screenshots/android/01, 05–08`) |
| ☰ drawer opens; search "vacc" → Vaccination Calendar; drawer closes | PASS (02, 03, 04) |
| Hardware back: in-tab pop; cross-tab More → SOS → Protect → More → Home; leaves the app at Home | PASS |
| **Automated run: all 55 items by deep link, screen mounted, app alive** | **55 / 55 PASS** (`docs/mobile-nav-test-results-android.md`) |
| Dark mode | PASS (11) |
| SOS hold → plan → PIN cancel → history | PASS (12, 13) |
| Physical Android phone | NOT TESTED (none connected) |
| TalkBack, small screens | NOT TESTED |

## 11. Automated tests
| Suite | Result |
|---|---|
| `apps/mobile/tests/nav.test.ts` — six groups, all 55 spec items in order, every route has a screen file, unique ids, three languages, notes on limited items, search, active item | 8 / 8 PASS |
| `scripts/nav-test.sh` — iOS simulator deep-link run over every item | 55 / 55 PASS |
| `scripts/nav-test.sh --android` — emulator deep-link run over every item | 55 / 55 PASS |
| `apps/mobile/tests/icons.test.ts` — every SF Symbol has a Material Symbol that exists in the font | 2 / 2 PASS |
| Whole repo `npm test` (core 200, web 19, admin 20, mobile 8, database 107 + 6) and mobile `tsc` | PASS |

## 12. Broken or blocked
- Tracker Scan — BLOCKED on iOS by platform policy (honest guidance screen instead).
- Android: built and verified on the emulator. Sound / voice listening and dictation are not built for Android (PLATFORM LIMITED).
- Live data that needs the server — BLOCKED until a Supabase project is linked (see 8).

## 13. External dependencies remaining
Supabase project + region check · DLT-registered SMS provider · routing server (OSRM) for safer routes · IMD / APSDMA
alert feed · a physical Android phone and iPhone for device testing · Apple fall-detection entitlement · legal / clinical / native-speaker review.

## 14. Screenshots (iOS) — `docs/screenshots/mobile-nav/`
`01-dashboard-menu-button.png` · `02-drawer-open.png` · `03-drawer-search.png` · `04-emergency-sos.png` ·
`05-permissions.png` · `06-child-qr.png` · `07-scheme-applications.png` (first pass). New tabs: `docs/screenshots/ios/`.
Android: `docs/screenshots/android/01-home … 13-sos-cancelled-history.png`.
