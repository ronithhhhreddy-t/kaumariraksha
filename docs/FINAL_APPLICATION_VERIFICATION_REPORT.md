# FINAL APPLICATION VERIFICATION REPORT — MOTHER:001 / Kaumari Raksha

**Date:** 26 Nov 2026 · **Machine:** this Mac (Apple silicon)

**Devices:**
- iPhone 18 Pro Max simulator (iOS 27.2), paired with an Apple Watch simulator
- Pixel 8 emulator (Android 16, arm64)
- **No physical phone was available**

**Backend:** Supabase project `MOTHER-001` (`ngovjdgkbuzsjxhkgdwr`), deployed in this pass as **STAGING**, region **Tokyo
(ap-northeast-1)**. The owner chose this; production belongs in a new Mumbai project.

**Statuses:** PASS · PARTIAL · FAIL · BLOCKED · NOT TESTED. Nothing below is marked PASS without a run in this session.
**Demo mode stayed on throughout:** no real call, SMS or notification was sent.

---

## 1. Project summary
**Inspected:**
- the whole repository: mobile, web, admin, core, ML, server, docs
- the previous audit (`IMPLEMENTATION_AUDIT.md`)
- all migrations and Edge Functions
- the test suites and the existing evaluation baselines

**Implemented in this pass:**
- **Supabase deployed.**
  - Migrations 0001–0010 applied to staging.
  - 4 Edge Functions deployed (`sos`, `track`, `contact-ack`, `publish-pack`) with their secrets.
  - Fictional seed loaded, guarded so it can only run on staging.
- **Live test suites against the hosted project.**
  - `server/supabase/live/live.test.ts`: 26 tests, with real signed-in sessions for 6 fictional users.
  - `mobile-auth.test.ts`: 8 tests, running the phone's own account code against staging.
- **Mobile accounts** (`apps/mobile/src/platform/auth.ts` + More → Your account):
  - sign up, sign in and sign out
  - session restore and token refresh
  - password-reset request
  - contact backup
  - account-deletion request
  - Sessions live only in the iOS Keychain / Android Keystore. SOS syncs carry her token, so a signed-in user's incident is linked to her account.
- **Explainable Safe Mode** (`sound.explain()` in core, plus the Safe Mode screen). The screen shows:
  - what was heard
  - how confident the models are (not proof of danger)
  - which signals raised or lowered the decision
  - what happened, and what to do next

  The "Try a scene" demos now run the same v4 pipeline, and a comedy scene was added.

**Repaired** (all found by live or device testing in this pass; each fix has a test):

| # | Problem | Where | Test |
|---|---|---|---|
| R1 | Migrations 0001/0003 failed on hosted Supabase: pgcrypto was not schema-qualified. The local test shim hid it. | migrations, `tests/local/supabase-shim.sql` | DB suite now runs without the search-path crutch |
| R2 | Security advisor **ERROR**: SECURITY DEFINER view `hotspot_cells`. Also mutable search paths, and an anon-executable function. | `0009_hosted_advisor_fixes.sql` | advisors: 0 errors |
| R3 | A late "active" retry could reopen a closed incident. | `0010_closed_incident_stays_closed.sql` | local pgTAP + live test |
| R4 | **After a duress "cancel", her real-PIN stop never reached the server.** Contacts and responders kept seeing an emergency that was over. | `packages/core/src/sync.ts` | core regression test; Android + iOS verified on staging |
| R5 | A sync requested while another was in flight was dropped. The newest state (e.g. "cancelled") stayed on the phone until the app reopened. | mobile `sync.ts`, web `sos-sync.js` | web regression test; Android verified |
| R6 | Android devices registered as `ios`. | mobile `sync.ts` | live DB check |
| R7 | Android SOS sheet opened half-height: Cancel/PIN pad off screen, a swipe dismissed it. | `app/_layout.tsx` | Android verified |
| R8 | Silent / duress SOS was visible on the Emergency SOS screen and in Notifications (privacy). | `protect/sos.tsx`, `account/notifications.tsx` | iOS verified |
| R9 | SOS plan showed a raw developer error when the microphone permission was off. | `sos/engine.ts` | Android verified |

**What remains incomplete** (details in §8):
- physical-device testing
- production Supabase in Mumbai
- live sign-in typed into the app and admin UIs
- real-audio sound evaluation
- Android sound and voice listening
- push notifications
- the SMS provider (needs DLT registration)
- store signing

## 2. Feature verification matrix
| Feature | iOS | Android | Backend | Test result | Evidence |
|---|---|---|---|---|---|
| Install + launch | PASS (sim) | PASS (emu) | — | PARTIAL: no physical device | builds below |
| Onboarding (quick, resumable) | NOT TESTED this pass (demo-seeded) | PASS | — | PARTIAL | Android run: language → contact → PINs → recovery code → permissions → readiness 60 % |
| Five tabs + ☰ drawer + More | PASS | PASS | — | PASS | nav test **55/55 iOS, 55/55 Android** (`docs/mobile-nav-test-results*.md`) |
| Accounts (Supabase Auth) | PARTIAL | PARTIAL | PASS | PARTIAL | live: register, login, refresh, sign-out, wrong password, deletion request (34/34). On-screen sign-in not typed by the agent (see §6). |
| Trusted contacts create / edit / persist | PASS (local) | PASS (local, survives reinstall) | PASS | PASS | live: create, edit, cross-user blocked; app backup with no duplicates |
| Contact invitation → verified relationship | — (no UI yet) | — | PASS | PARTIAL | live: invite → accept; self-accept and re-use refused |
| Normal SOS → sync → history | PASS | PASS | PASS | PASS | incidents `inc_1g2jemsZtJ4V`, `inc_ED6AQrs692Yt` (Android), `inc_XVyjccI7VCHj` (iOS) on staging |
| Silent SOS / duress PIN | PASS | PASS | PASS | PASS | Android: screen "cancelled" while server stays `active, duress=true`; the normal PIN reveals it; real stop syncs `cancelled` (R4) |
| Offline SOS → later sync | NOT TESTED (no network toggle on sim) | PASS | PASS | PASS | airplane mode: started 13:20:53, server 13:21:26 after reconnect, 1 copy, plan re-planned "notify backend: done" (screenshots 14, 15) |
| Live tracking for contacts (Realtime + page) | — | — | PASS | PASS | live: contact B receives location inserts, stranger C none; web tracking page rendered staging data |
| Contact acknowledgement stops escalation | — | — | PASS | PASS | live: "on my way" recorded and returned to the phone's next sync |
| Responder / admin access by role | — | — | PASS | PASS | live: responder needs MFA (aal2), sees own district only; super admin aal2 sees trail |
| Admin portal (staging mode) | — | — | PARTIAL | PARTIAL | portal loads in STAGING mode with TOTP gate; sign-in not performed by the agent |
| Safe Mode explanations | PASS | PASS | — | PASS | core tests (4); scenes on both platforms (screenshots) |
| Safe Mode live listening | PARTIAL (app open) | PLATFORM LIMITED | — | PARTIAL | iOS models present (classifier ✓, MotherKWS ✓); no live microphone on the simulator |
| Sakhi (en / te / hi / Tenglish / Hinglish) | PASS | PASS (typing) | — | PASS (scenarios) | 170/170 main; held-out first runs 60 % / 62.5 % / 73.4 % kept; H3 now 61/64 |
| Maternal: profile, child, vaccine reminder (server) | — | — | PASS | PARTIAL | live tests; on-device notification firing not re-tested this pass |
| Schemes + demo application | PASS (local) | PASS (local) | PASS | PASS | live: application persisted, private to her |
| Map, help points, tracking page | PASS | PASS | PASS | PASS | Android map screenshot 06; web tracking page |
| Account deletion | PARTIAL | PARTIAL | PASS (request filed) | PARTIAL | erase request stored. Staff processing is a manual workflow; no automatic purge function. |
| Push notifications | NOT IMPLEMENTED | NOT IMPLEMENTED | — | BLOCKED | needs APNs / FCM credentials |
| Server SMS (DLT) | — | — | BLOCKED | BLOCKED | no DLT-registered provider; demo returns "simulated" |
| Lock-screen / quick access | PARTIAL | NOT IMPLEMENTED | — | PARTIAL | iOS: Apple Watch, the SOS accessory and deep links exist. No widget / app shortcut / Android tile built this pass. Lock-screen actions that bypass the device lock are not possible on either OS. |

## 3. Database report
- **Tables:** 50 public tables, **all 50 with RLS enabled** (checked on staging), plus 1 table in `private`.
- **Migrations:** 0001–0008 preserved unchanged, except 0001/0003 now schema-qualify pgcrypto. 0009 and 0010 are new. **All applied to staging.**
- **RLS:** on every user-data table. Local **108/108** pgTAP-style assertions (PGlite). **Live 34/34** with real separate sessions (one flaky run noted in §7).
- **Cross-user checks (live):**
  - profile
  - contacts: read, edit, delete
  - foreign-owner insert
  - maternal / child / vaccine records
  - scheme applications
  - self-granting a role
  - anonymous access to 7 personal tables
  - incident and location visibility for owner, accepted contact, stranger, responder of another district, and staff without MFA
- **Realtime:** postgres_changes on incidents, events, locations, acknowledgements, notifications, trips and trip locations. RLS-filtered delivery was verified live (B receives, C doesn't). Channels are removed after use.
- **Auth:**
  - email/password works on staging
  - **email confirmation is OFF on staging only**, changed with the owner's approval, from a temporary config that changed nothing else
  - TOTP MFA is on
- **Seed:** `seed/dev.sql`, 16 fictional users (`.invalid` emails, `+91 55555` numbers), contacts, 6 incidents, roles, help points. It refuses to run in production.
- **Advisors:** 0 errors (see `DATABASE_MIGRATIONS.md`).

## 4. AI evaluation report
- **Sakhi:** no change to the model in this pass. Re-run: main 170/170, held-out 1: 40/40, held-out 2: 32/32, held-out 3: 61/64.
- **First-run baselines preserved:** 60.0 % / 62.5 % / 73.4 % (71.7 % without leaked items).
- **Urgent "danger now" recall:** 100 %, with 0 automatic-SOS false positives out of 247. These figures include tuning data; see `AI_EVALUATION_REPORT.md`.
- **Sound** (held-out, simulated classifier outputs, not real audio), confusion matrix over 1,600 distress and 2,400 non-distress runs:

  | | ignore | check-in | countdown |
  |---|---|---|---|
  | distress | 41 | 559 | 1,000 |
  | not distress | 2,037 | 313 | 50 |

  - **Any alert:** precision 81.1 %, recall 97.4 %, F1 0.885.
  - **Countdown only:** precision 95.2 %, recall 62.5 %, F1 0.755.
  - **False alarms per simulated noisy hour:** 2 countdowns + 14 check-ins.
  - **TV / speaker / comedy scenes** (ignore / check-in / countdown, of 200 each):
    - TV in the room: 126 / 74 / 0
    - phone video: 200 / 0 / 0
    - laptop speaker: 141 / 17 / **42**
    - comedy: 185 / 7 / **8**
  - **Latency:** the decision step takes 5 µs median (77 µs p99) on this Mac. End-to-end detection latency on a phone is dominated by the classifier's audio window and was **NOT TESTED** on a device.
- **Known limits:**
  - synthetic data only
  - Tenglish weakest (2/6 first run)
  - no licensed real-audio set (needs owner approval)
  - the keyword model was trained on synthetic voices
- **Privacy:** Sakhi runs fully on the device with no cloud model. Raw audio and Sakhi chats are never uploaded.

## 5. Security report
- **Encryption:** AES-256-GCM app state and vault (core tests). PBKDF2 PINs: CommonCrypto on iOS, a new Kotlin module on Android, verified byte-identical against existing hashes.
- **Duress:** verified on Android and iOS. The server never sees a fake cancel as real, and now does see a genuine stop (R4).
- **Authorization:** server-side RLS, tested live with real sessions. The service-role key is used only in local test scripts and Edge Functions, kept in gitignored `server/supabase/.env.local`. Apps contain only the publishable key.
- **Sessions:** Keychain / Keystore only. Refresh happens automatically. A revoked refresh token signs her out.
- **Privacy fixes:** silent / duress SOS is no longer revealed on two screens (R8).
- **Remaining risks:**
  - the staging project is in Tokyo: not for real users' data
  - email confirmation is off on staging
  - rate limits exist in the `sos` function but not on every RPC
  - no external penetration test
  - 4 intentionally callable SECURITY DEFINER RPCs (reviewed)

## 6. Platform report
| | iOS | Android |
|---|---|---|
| Build | Release, Xcode, simulator: **PASS** | release APK 55 MB (Gradle, JDK 17, SDK 37, NDK 27): **PASS** (debug-signed) |
| Device tests | simulator only | emulator only |
| Tabs | native Liquid Glass (NativeTabs) | custom glass bar (`expo-router/ui` Tabs) |
| Platform limits | no background listening (Apple); SMS needs one tap | no sound / voice listening or dictation yet (Swift-only); SMS composer only (Play policy) |
| External dependencies | Apple Developer team, signing, TestFlight | upload key, Play declarations |

**What I deliberately did not do:** type passwords into the app's or the admin portal's sign-in screens. Those credentials
would go to `supabase.co`, which my rules for entering test credentials don't cover. The same code paths were run
against staging by the test harnesses instead. To check the UI yourself:
1. Create an account in the app: More → Your account → Create account.
2. Sign in to the admin portal with a staff account you create and enrol TOTP for.

## 7. Automated test report
| Suite | Executed | Passed | Failed | Skipped |
|---|---|---|---|---|
| Core (`npm run test:core`) | 205 | 205 | 0 | 0 |
| Web | 20 | 20 | 0 | 0 |
| Admin | 20 | 20 | 0 | 0 |
| Mobile (nav, icons, account rules) | 14 | 14 | 0 | 0 |
| Database, local pgTAP (PGlite) | 108 | 108 | 0 | 0 |
| Edge Function logic | 6 | 6 | 0 | 0 |
| **Live staging** (`npm run test:live`) | 34 | 34 | 0 | 0 |
| Navigation E2E, iOS simulator | 55 | 55 | 0 | 0 |
| Navigation E2E, Android emulator | 55 | 55 | 0 | 0 |

- **Typecheck:** clean (core and mobile).
- **The handbook's "166 core tests":** the count is now 205. All of the original tests are still present and passing.
- **Flake:** 1 of 5 live runs failed the Realtime test while an iOS build was saturating the Mac. The next runs passed 34/34 twice.
- **End-to-end journeys run by hand:** SOS, offline SOS, duress / normal PIN, and Android onboarding. Recorded as screenshots under `docs/screenshots/android/` and `docs/screenshots/ios/`.

## 8. The 18-point acceptance test
| # | Test | Result | Evidence |
|---:|---|---|---|
| 1 | Install on iPhone and Android | **PARTIAL** | simulator + emulator PASS; no physical device |
| 2 | First-time onboarding on both | **PARTIAL** | Android PASS (saved profile, readiness 60 %); iOS not re-run this pass |
| 3 | Register + log in with Supabase Auth | **PARTIAL** | live PASS (API + the app's `auth.ts` against staging); on-screen sign-in not typed by the agent |
| 4 | Navigate all five tabs | **PASS** | both platforms; nav 55/55 + 55/55 |
| 5 | Create and edit a trusted contact | **PASS** | app (persists across reinstall) + server (live create / edit, cross-user blocked) |
| 6 | Demo SOS: local, then Supabase | **PASS** | Android and iOS incidents on staging |
| 7 | Authorized live location | **PASS** | Realtime B ✓ / C ✗; tracking page |
| 8 | Offline SOS then sync | **PASS** | Android airplane-mode run, 1 copy |
| 9 | Normal vs duress PIN | **PASS** | Android: different outcomes on screen and server; R4 fixed and verified |
| 10 | Sakhi te / hi / en | **PASS** | scenario suite results (§4); runs the same on-device code |
| 11 | TV / speaker / comedy false positives | **PARTIAL** | simulated evaluation + confusion matrix; no real audio |
| 12 | Maternal reminder workflow | **PARTIAL** | server records live PASS; phone notification firing not re-tested |
| 13 | Demo scheme application | **PASS** | live: persisted and private |
| 14 | Admin log in + inspect incident | **PARTIAL** | API: super admin with TOTP inspects the incident, other-district responder blocked; portal UI sign-in not performed |
| 15 | RLS blocks cross-user access | **PASS** | live 34/34 + local 108/108 |
| 16 | Android APK built and installed | **PASS** (emulator) | `npm run android`; physical NOT TESTED |
| 17 | iOS build + run | **PASS** (simulator) | Release build, 55/55 |
| 18 | Automated suites | **PASS** | §7 |

## 9. Remaining work
1. **Physical-device testing.** Needed: an Android phone with USB debugging, and an iPhone with an Apple Team ID.
2. **Production Supabase in Mumbai.** Steps:
   - create the project
   - push migrations 0001–0010
   - deploy the functions
   - turn **email confirmation back on**
   - set up custom SMTP
   - enable PITR backups
3. **Live UI sign-in check by the owner** (app + admin TOTP).
4. **Contact-invitation UI in the app.** The backend is done and tested.
5. **Android sound / voice listening and dictation.** These need native Android code.
6. **Push notifications.** Needs APNs / FCM.
7. **Server SMS.** Needs a DLT-registered provider.
8. **Store builds.** iOS signing and TestFlight; Android upload key and Play declarations.
9. **Real-audio evaluation.** Needs a licensed dataset (owner approval).
10. **Quick-access entry points:** an iOS App Shortcut / widget and an Android quick-settings tile.
11. **Minor UI issues:**
    - screens opened by an outside deep link have no back arrow (the tab bar still works)
    - one stale header title was seen after 55 rapid deep links

## 10. Release readiness (evidence-based, out of 10)
| Area | Score | Why |
|---|---|---|
| Feature completeness | 7 | core safety flows verified end to end; invitations UI, push, SMS provider and Android listening missing |
| Database readiness | 8 | deployed and tested live with real sessions; production project, backups and confirmation-on not done |
| Security | 7 | RLS verified live, advisors clean, two privacy bugs fixed; no external pen test; staging-only auth relaxations |
| AI reliability | 5 | honest first-run 60–73 % on unseen text; sound evaluated only on simulated outputs |
| iOS readiness | 6 | Release build verified on simulator; no device, no signing |
| Android readiness | 5 | APK verified on emulator; listening features missing; debug-signed; no device |
| **Overall release readiness** | **6** | strong for a supervised demo on staging; not ready for real users until §9 items 1–3 and 7–8 |
