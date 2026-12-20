# MOTHER:001 — V9 final gap closure report

**Date:** 17 Dec 2026
**Branch:** `v5-simpler-menu-theme` at commit 3816ee5. All V9 changes are uncommitted; nothing is committed or pushed.
**Backend:** Supabase **staging** only. Migrations 0001–0016 were already applied; none were re-applied.
No Edge Function was redeployed in V9. Production data was not touched.

**No physical hardware was used in V9.** No phone or watch was connected. A physical iPad was listed by Xcode but
was unavailable. Everything below ran on emulators and simulators, or on the staging server. The test sequence
for real devices is in `docs/PHYSICAL_DEVICE_TEST_PLAN.md`, and nothing in it is marked as passed.

## Test environments

| Name | Device / OS | Build |
|---|---|---|
| Android A | Android emulator `Mother_Pixel` (Pixel 8 profile), Android 16 (API 36, arm64, Google APIs) | Staging Release APK (`MOTHER_BUILD=staging zsh scripts/android.sh`), app 4.0.0, Hermes |
| Android B | Android emulator `Mother_Relay_B`, same image | The same APK |
| iPhone | iPhone 18 Pro Max simulator, iOS 27.2 | Staging Release (`MOTHER_BUILD=staging npm run sim -- --rebuild`) |
| Watch | watchOS 27.2 simulator | Not rebuilt in V9 |
| Web / admin | Vite production builds (`dist/`) and a staging build | Built 17 Dec 2026 |
| Server | Supabase staging project (functions: sos v8, relay-inbox, sms-status v1, whatsapp-webhook v1) | Deployed in V8, unchanged |

## Feature matrix

Status categories, as defined in the V9 brief: **1** implemented and tested on physical hardware · **2**
implemented, simulator-tested only · **3** implemented but not fully verified · **4** sandbox-tested only ·
**5** requires external credentials · **6** requires hardware · **7** restricted by the operating system ·
**8** not implemented.

A dash (—) means the feature does not exist on that platform.

| Feature | iOS | Android | Watch | Web | Status |
|---|---|---|---|---|---|
| Quick Login (staging only), six personas | 2 | 2 | — | 3 | 2 for the phones. Web: build checked, not driven in V9. |
| Quick Login absent from production builds | 2 | 2 | — | 2 | Secret scan of the production phone, web and admin bundles: 0 findings. |
| Navigation: 42 screens in en / te / hi | 3 | 2 | — | — | Android 42/42 in each language. iOS was 55/55 in V5 and was not re-run in V9. |
| Dark mode, small screen (720×1280), Back button | — | 2 | — | — | Screenshots only, no automated assertions. |
| Hold SOS → plan → PIN cancel, demo mode | 2 | 2 | 3 | 3 | Run end to end on Android A in V9. |
| SOS offline → Bluetooth relay → server | 6 | 2 (two emulators) | — | — | **Not complete:** the brief needs physical phones exchanging packets. The emulators did exchange real BLE packets through the emulated radio. |
| Relay stops after the server has the SOS | 3 | 3 | — | — | Fixed in V9 in the shared coordinator, with a unit test. Not re-run on the emulators. |
| Server SMS (Twilio, India DLT) | 5 | 5 | — | — | Adapter and status callbacks tested with fakes. No credentials or DLT templates. Native composer still needs one tap (7). |
| WhatsApp Cloud API | 5 | 5 | — | — | Webhook signature and templates tested with fakes. No Meta credentials. Live delivery is **blocked**. |
| Evidence backup: encrypt, upload, integrity check | 3 | 2 | — | — | Full UI run on Android A against staging. Not run on the iOS simulator in V9. |
| Evidence share with expiry, revoke, access history, delete | 3 | 2 | — | — | As above. A revoked share cannot be renewed (by design, live test). |
| Nearby alerts with source, distance, time, verification | 3 | 2 | — | — | Synthetic staging data, removed afterwards. |
| Offline Telugu / Hindi speech recognition | 8 | 8 | 8 | 8 | No mobile-ready, properly licensed model was found that fits the app. See `OFFLINE_INDIC_VOICE_TEST_REPORT.md`. |
| Offline voice output (bundled voice lines en / te / hi) | 2 | 2 | — | — | This is speech output only, so offline support is **not** called complete. |
| Lock-screen SOS, battery-optimisation warning, auto-start after reboot | 8 | 8 | — | — | Listed as gaps in the device test plan (A3, A4, A15). |
| Apple Watch SOS round trip | — | — | 2 | — | Verified in V5. Not re-run in V9. |

## Test log

The table shows what each test **actually** produced. Evidence paths are relative to the repository root.

| # | Platform / device | Scenario | Expected | Actual | Evidence | Limitation |
|---|---|---|---|---|---|---|
| T1 | Android A | Maestro Quick Login for each of the 6 personas: sign in, check the identity on the account screen, sign out | 6/6 pass | **6/6 PASS** (after test-timing fixes; no app bug) | `docs/evidence/quick-login-e2e-android/` | Emulator |
| T2 | Android A | Deep-link navigation to 42 screens in en, te, hi | 42/42 each | **42/42 in each language** | `docs/mobile-nav-test-results-android{,-te,-hi}.md`, `docs/evidence/android-lang/` | Deep link sent in the first instant after a launcher start can be dropped. Cold start by link works. |
| T3 | Android A | Telugu and Hindi: the SOS plan and safety lines are translated | No English left | English was found on first run, then fixed (`reasonText`), then rebuilt | `docs/evidence/android-lang/hi-*-fixed.png` | Only the planner and safety-score sentences are covered |
| T4 | Android A | Dark mode and a 720×1280 screen on Home, SOS, Walk, Account, Vault | Readable, no clipping | Laid out correctly | `docs/evidence/android-screens/` | Visual check only |
| T5 | Android A | Back button from More → Account → Help | Returns step by step, app stays open | `/more/account/help` → `/more` → `/home`, app alive | Nav log in this report | — |
| T6 | Android A + staging | Generated 2.5 MB test recording → back up → integrity check → share 24 h → history → revoke → delete | Every step succeeds; server row ends `deleted` with 0 chunks | **As expected.** Server: status deleted, 0 chunks left, log = upload_started, upload_completed, download, share, revoke, delete. Contact share revoked. | `docs/evidence/evidence-ui/android-1…10*.png` | Generated file, not a real recording. Only contacts who have opened the app can receive a share. |
| T7 | Staging (live test) | A revoked share is renewed; delete in the phone's order | 23505 conflict; chunks removed, then row marked deleted | Pass (8/8 in the evidence suite) | `server/supabase/live/evidence.test.ts` | — |
| T8 | Android A + staging | Synthetic fixture: 1 TEST bulletin, a report ~30 m away, one ~500 m away, one 31 days old | Normal: bulletin + the 30 m report. High: also the 500 m one. Never the old one. | **As expected**, each with its source, distance, age and verification label. After removal: "No alerts near you". | `docs/evidence/nearby/android-home-fixture-{normal,high,removed}.png` | Demo location. Fixture removed (count 0). |
| T9 | Android A (offline) + B (online) + staging | A: Wi-Fi and data off, Bluetooth on, relay on; Demo SOS. B: relay on. | Staging gets the SOS through the relay before A is back online | **Received through the relay (1 hop) 16 s after the SOS.** A's own server alert arrived only after reconnecting, 2 min later. Then cancelled with the normal PIN. | `docs/evidence/relay/emu-pair-*.png`, incident timeline in staging | Emulators, not phones. B's upload is inferred: the release build has no relay log, A had no network route, and no other device has Bluetooth. |
| T10 | Android A | After reconnecting, the relay kept re-sending every 60 s | It stops once the server has the SOS | **Defect found**, fixed in `coordinator.ts`, with a new unit test | `packages/core/tests/agent.test.ts` | The fix is not yet re-run on the emulators |
| T11 | Production builds | Secret scan of the production phone bundle (iOS + Android Hermes), web dist and admin dist | 0 findings | First run: **6 test-account emails in the phone bundle** (no password). Fixed by splitting the module, then **0 findings**. | `docs/SECURITY_REVIEW.md` (V9 update) | No CI runs the scan yet |
| T12 | Staging APK | Secret scan | Only the staging test password; no server keys | As expected | — | By design for Quick Login |
| T13 | Dev machine | `npm test` | All pass | core 438, web 22, admin 20, mobile 33, DB 178, server 43: **all pass** | — | — |
| T14 | Staging | `npm run test:live` | All pass | **71/71** | — | — |
| T15 | iPhone simulator (staging Release, rebuilt) | Maestro Quick Login, 6 personas | 6/6 | First run 0/6: the simulator's saved state had disguise (calculator) on. Disguise was turned off, then the test was re-run: **4 of 6 passed by the time this report was written**; the last 2 were still running | `docs/evidence/quick-login-e2e/` | Final iOS result not recorded |

## Defects found and fixed in V9

1. The evidence test-recording button failed silently: the request exceeded the 64 KB limit of `getRandomValues`,
   and the vault showed errors only on the PIN screen. Both are fixed.
2. Evidence delete marked the row deleted before removing its chunks, so Storage refused the chunk delete.
   It now removes chunks first. Three orphaned synthetic chunks on staging were cleaned up.
3. Telugu and Hindi screens showed English SOS-plan and safety-score sentences. Added `reasonText`.
4. The production phone bundle contained the test-account emails. The Quick Login gate now has its own module.
5. The Bluetooth relay kept re-broadcasting after the server already had the SOS. It now stops.
6. The nearby card had no way to refresh by hand. Added Refresh and "Updated … ago"; the "you are in this area"
   label now shows the distance.
7. Evidence share times were shown in UTC. They now use the phone's time zone.

## Known limitations (not closed in V9)

- **Physical devices:** nothing was tested on a real phone or watch. That includes the Bluetooth relay, which
  the brief says must not be called complete until real phones exchange packets.
- **SMS / WhatsApp:** no provider credentials, so live delivery is untested. In-app wording never says
  "delivered" unless a provider callback reports it.
- **Offline speech recognition for Telugu / Hindi:** not implemented on the phone (see the voice report).
- **One staging device row** created on 26 Nov by an older build is labelled `ios` though it is an Android
  emulator. Current builds send the right platform, and the row was left unchanged.
- **Dependencies:** 16 `npm audit` findings, none in code the shipped app runs. Triaged in `SECURITY_REVIEW.md`.
- **Pen test:** a plan is written (P1–P12 in `SECURITY_REVIEW.md`); it has not been run.
