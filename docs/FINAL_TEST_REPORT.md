# Final test report — v4 pass (26 Nov 2026, this Mac)

## Second pass (same day): Android + new tabs
| Check | Result |
|---|---|
| Android release APK built (`npm run android`, Expo prebuild + Gradle, JDK 17, SDK 37, NDK 27) | ✅ 55 MB, installs and runs on the Pixel 8 / Android 16 emulator |
| Android onboarding (quick path), resumable after reinstall, permission grant + denial | ✅ |
| Android glass tab bar, ☰ drawer + search, hardware back (in-tab, cross-tab, exit at Home), dark mode | ✅ |
| Android SOS: hold 3 s → plan (demo-simulated SMS / WhatsApp / 112) → PIN cancel → history | ✅ |
| Android PIN hashing via new Kotlin PBKDF2 (verified the PINs hashed earlier by the JS code: byte parity) | ✅ |
| Navigation deep-link test, 55 menu items | ✅ iOS 55/55 · ✅ Android 55/55 |
| Mobile unit tests (menu config 8 + Android icon map 2) | ✅ 10 / 10 |
| Fixed this pass | silent / duress SOS was visible on the Emergency SOS screen and in Notifications (privacy); Android Safe Mode / voice / dictation copy; SOS microphone message; PIN hashing speed on Android |
| Not tested | physical iPhone or Android phone; Android background location with the screen off; TalkBack / VoiceOver walkthrough; small screens |
Details: `IOS_ANDROID_PARITY.md`, `FEATURE_COMPLETION_MATRIX.md`, `ANDROID_BUILD_GUIDE.md`.

## Automated results
| Command | Result |
|---|---|
| `npm run test:core` | **200 / 200** (166 original + 14 sync/contact-response + 12 Sakhi regressions + 8 sound) |
| `npm test -w @mother/web` | **19 / 19** (1 original + 11 navigation / routes / account + 7 web SOS engine on the coordinator) |
| `npm test -w @mother/admin` | **20 / 20** (9 original + 11 Supabase role mapping / aal2 gate) |
| `npm run test:db` | **107 / 107** pgTAP-style assertions over 8 migrations + seed checks, and **6 / 6** Edge Function logic tests |
| `npm run vectors` | regenerated; no change (Swift parity intact) |
| `npm run test:watch` | **5 / 5** XCTest (WatchCore) |
| `npm run typecheck` · mobile `tsc --noEmit` | clean · clean |
| `npm run web:build` · `npm run admin:build` | built (admin includes `tsc --noEmit`) |
| Sakhi suites (`ml/eval/sakhi/run.ts`) | main 170/170 · H1 40/40 · H2 32/32 · **H3 61/64** (first run 47/64; 43/60 without leaked items) |
| Sound logic (`ml/sound/eval.ts`) | simulated: countdown precision 95.2 %, false countdowns 2.1 % (v3: 72.0 % / 16.2 %) |
`npm test` runs core, web, admin, vectors and test:db in one go.

## Verified by hand in the browser (web, this pass)
Fresh install → launch animation → 12-step onboarding (language, contact validation rejects "12345", accepts a
10-digit mobile and removes demo contacts, real permission states, 3-second practice drill, honest readiness "2 of 6")
→ dashboard with the new pillar sidebar · sidebar search ("vault"), collapse/expand, breadcrumbs ("Home › Protect ›
Silent SOS") and `?focus=` deep links · login page without a backend says accounts are not configured (no fake login)
· live-tracking page against the real SQL (local dev API): name, accuracy, expiry, map + 13-point trail, "I am on my
way" recorded and shown, duress incident shows only ACTIVE · admin AI-operations page renders the real reports.
**Web SOS on the coordinator (after merging the follow-up work):** hold SOS 3 s → plan with honest steps (location, server sync with 3 per-contact tracking links, SMS/WhatsApp/112 simulated in demo, microphone blocked reported as such) → no answer for 20 s escalated to contact 2 → contact 1 tapped “I am on my way” on her tracking page → the app logged “escalation stopped”. Admin demo mode still works after the Supabase Auth change.
**iPhone + Watch rebuilt** after the `SafeModeListener.swift` change (`npm run sim -- --rebuild`, Release, exit 0): installed and launched on the paired simulators; the app unlocks from the PayLite disguise with the demo PIN and Safe Mode shows both on-device models ready. Live microphone detection was not exercised (simulator).
**Not run this pass:** a hosted Supabase (admin sign-in with TOTP is untested against a live project). Android: see the second-pass section above.

## Platform capability matrix (first pass; the current iOS / Android matrix is in `IOS_ANDROID_PARITY.md`)
| Capability | iPhone | Apple Watch | Web PWA | Android |
|---|---|---|---|---|
| Hold / silent SOS via coordinator | ✅ | ✅ (via phone or server) | ✅ (`core/sos-engine.js`) | ⛔ not built |
| SMS | composer, one tap (iOS limit) | ⛔ (no SMS on watch) | `sms:` link, one tap | planned: auto-send behind SEND_SMS + setting |
| Server sync / tracking link | ✅ outbox (needs backend) | fallback POST | ✅ outbox + tracking page | ⛔ |
| Contact responses → ladder | ✅ (polls via tracking link) | shows steps | ✅ page sends them | ⛔ |
| Voice SOS / code word | ✅ on-device (app open) | ⛔ on-watch KWS | ✅ Web Speech (page open) | ⛔ |
| Sound pipeline (Safe Mode) | ✅ v4 pipeline (app open / audio session) | ⛔ | ⚠️ v3 fusion | ⛔ |
| Fall / shake | heuristic | needs Apple entitlement | DeviceMotion where allowed | ⛔ |
| Sakhi on-device | ✅ + dictation + TTS | ⛔ | ✅ + Web Speech | ⛔ |
| Accounts (Supabase Auth) | ⛔ not wired | ⛔ | ✅ phone OTP / email / Apple / guest (needs project) · admin: password + TOTP (needs project) | ⛔ |
| Onboarding | ✅ (v3 flow) | — | ✅ v4 12 steps | ⛔ |
| Background listening | ⛔ iOS forbids (documented) | ⛔ | ⛔ | — |

## Feature classification
**Fully functional (code + tests):** coordinator/planner/ladder with contact responses; duress; honest delivery
states; offline outbox (core + iPhone); Supabase schema/RLS/functions (local); tracking page + contact acknowledgement;
web sidebar/onboarding/login UI; Sakhi v4.1; sound pipeline logic; admin AI-operations (demo data + real reports).
**Partially functional:** admin portal (real Supabase Auth + TOTP + reads under RLS wired, untested live; several pages still save only locally); maternal /
schemes server sync (tables exist, apps still local); notifications (local + account list; no push delivery).
**Requires external credentials / approval:** Supabase project + region check, Auth SMS provider, DLT SMS for SOS,
Apple Sign-in, Apple fall entitlement, licensed audio datasets, lawyer / clinician / native-speaker review.
**Platform restricted:** silent SMS/calls on iOS, background listening on iOS, watch SMS.
**Not implemented:** Android sound / voice listening and dictation, Wear OS, iPhone account sign-in, push delivery, tracker-scan (BLE).

## v4 acceptance checklist
- [x] Existing architecture preserved (no route removed — test enforces all 47) · [x] 46+1 web routes audited · [x] left sidebar · [x] responsive drawer (kept)
- [x] logo animation · [~] login & auth (web UI + Supabase Auth calls; untested against a live project) · [x] onboarding (web) · [~] user profiles (local + `profiles` sync on web)
- [~] dashboard (existing; readiness now honest in onboarding) · [x] SOS coordinator verified (tests) · [~] SMS workflow (honest states; no provider)
- [~] live location (iPhone + tracking page) · [x] tracking page · [~] trusted contacts (schema + invitations; apps local)
- [x] Sakhi integrated · [x] AI dataset & evaluation pipeline · [~] sound detection evaluated (logic only) · [~] TV/speaker false-alarm evaluation (simulated)
- [~] maternal, schemes, legal, vault (existing local features; legal library page new) · [x] offline operation (local-first)
- [~] Apple Watch rebuilt and launched on simulators (round trip not re-run) · [x] Android build (emulator; physical phone not tested) · [x] migrations · [x] RLS · [~] Auth · [x] Realtime config · [x] Edge Functions (not deployed)
- [x] seed data · [x] demo/production separation · [~] admin connected to Supabase (code, untested live) · [x] AI operations dashboard · [x] automated tests · [x] security review · [x] documentation · [~] demo readiness (see HACKATHON_DEMO_SCRIPT.md)
