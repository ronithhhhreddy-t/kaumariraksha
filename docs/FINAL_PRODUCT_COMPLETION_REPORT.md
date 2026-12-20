# Final product completion report

_The newest pass is first. Earlier passes follow unchanged below._

## v8 pass: gap closure, integration and validation (16 Dec 2026)

Branch `v5-simpler-menu-theme`, **uncommitted, not pushed**. **No physical phone or watch was used.** Staging only.
Migrations **0013, 0014, 0015 and 0016 were applied to staging** with the approved `db push` command. With your approval, **four Edge Functions
were deployed to staging** (`sos` changed; `sms-status`, `whatsapp-webhook` and `relay-inbox` are new) and `RELAY_INBOX_SECRET` was set.

### Checks run at the end of this pass

| Check | Result |
|---|---|
| `npm test`: core · web · admin · mobile · DB/RLS · functions | **433 · 22 · 20 · 33 · 178 · 40**, all pass (re-run after deploying) |
| Live staging `npm run test:live` (auth, RLS, invitations, SOS sync, Realtime, evidence, maps) | **70/70** against the deployed functions (includes the new end-to-end relay inbox test) |
| Demo users `verify --environment staging` | **40 ok, 0 failed** |
| Playwright web (Quick Login ×6, isolation, Realtime toast) | **8/8** |
| Maestro iOS Quick Login (6 personas, restart, sign-out) | **6/6** (earlier in this pass) |
| Type-check: core, mobile, Edge Functions (tsc with a Deno shim) | clean |
| Web and admin production builds; bundles scanned for secret **values** | build OK; none found |
| Native builds | see `FINAL_PLATFORM_BUILD_MATRIX.md` |

### Part by part

| Part | Result | Category | Report |
|---|---|---|---|
| 2 Quick Login E2E + multi-user | iOS 6/6 via the real UI, web 8/8; web bug (wrong persona) fixed | Implemented and tested (Android: not run) | `QUICK_LOGIN_E2E_TEST_REPORT.md` |
| 3 SMS provider | server adapter, 9 states, callbacks, idempotency; fake-provider tests | Sandbox tested only; requires credentials | `SMS_PROVIDER_TEST_REPORT.md` |
| 4 WhatsApp Cloud API | server-only template adapter, webhook, opt-in | Sandbox tested only; requires credentials | `WHATSAPP_CLOUD_API_TEST_REPORT.md` |
| 5 Bluetooth relay | **native radios built** (iOS Core Bluetooth, Android GATT + foreground service), shared node logic, server inbox. On the Android emulator: permission, GATT server, advertising, foreground service, key registration on staging, clean stop | Implemented but not fully verified; **two-phone exchange requires physical hardware** | `BLUETOOTH_RELAY_HARDWARE_TEST_REPORT.md` |
| 6 Watch | builds; simulator results kept; physical checklist written | Requires physical hardware | `WATCHOS_HARDWARE_TEST_REPORT.md` |
| 7 Offline Telugu/Hindi voice | pack rules + downloader + honest matrix; licences checked; MMS rejected | Not implemented (no offline engine yet) | `OFFLINE_INDIC_VOICE_TEST_REPORT.md` |
| 8 Encrypted evidence | phone-side encryption, private bucket, shares with expiry, audit; live 7/7 | Implemented and tested (server); phone UI not fully verified | `SUPABASE_EVIDENCE_STORAGE_REPORT.md` |
| 9 Realtime | 9 live tests + iOS banners + web toasts | Implemented and tested | `REALTIME_SUBSCRIPTION_TEST_REPORT.md` |
| 10 Nearby alerts | real sources only, labelled; 7 rule tests; staging has 0 records | Implemented but not fully verified | `NEARBY_SAFETY_ALERT_TEST_REPORT.md` |
| 12 End-to-end SOS | chain proven link by link on staging; SIM / provider / hardware links open | see report | `SOS_END_TO_END_REPORT.md` |
| 14 Builds | | | `FINAL_PLATFORM_BUILD_MATRIX.md` |

### Deployment (16 Dec 2026, approved)

- `RELAY_INBOX_SECRET` set on staging from a private temporary file (value never shown), then the file was deleted.
- `sos` v8, `sms-status` v1 and `whatsapp-webhook` v1 deployed (JWT check off, as configured: phones and providers
  call them without a Supabase login).
- `relay-inbox` failed at first: Supabase uploads only files inside `functions/`, and it imported core's relay code.
  It now runs a generated bundle of that same code (`npm run functions:relay`). A test fails if the bundle is out of
  date, and checks that it opens what core seals. Redeployed.
- Live probes: the webhooks refuse until provider secrets exist (403 / 503), and the relay inbox rejects junk. The new
  live test passes a sealed demo SOS through the deployed inbox and leaves no rows behind.

### Bugs found by running the apps, all fixed in this pass

1. **Relay false "on" (iOS):** in the simulator, which has no Bluetooth, the switch turned green and read "key registered".
   The relay now counts only when Bluetooth is on. Without Bluetooth, or without permission, it turns itself off and says why (en/te/hi).
2. **Voice matrix overclaimed (Android):** it said "listening needs internet" on a phone with no voice input at all,
   and counted online-only voices as offline. Both are fixed, and Android now notes that it may download a voice first.
3. **Relay key registration marked real phones as demo** (my own 0015): fixed forward with migration 0016, applied to staging.

### Security review (Part 13), what was checked

- No service-role or secret key, provider token or relay inbox secret in any app source or bundle. Web and admin
  `dist/` were scanned for the actual values. The mobile app reads only public values, plus the staging test password
  when `MOTHER_BUILD=staging`.
- New tables are under RLS: apps cannot write delivery rows, audit rows or relay packets. Evidence has no admin read path.
  The relay inbox is service-role only. `register_relay_key` checks the device credential, is rate limited per IP and
  per device, and refuses malformed input (checked live).
- A bug in my own 0015 was found in review and fixed forward with 0016: a real phone that registered its relay key first would
  have been marked as a demo device.
- **Disclosure:** local test scripts used the service-role key for cleanup of synthetic rows (two leftover demo
  incidents, the evidence test file). Never in an app.
- `npm audit --omit=dev` (16 Dec 2026): 14 findings (12 moderate, 1 high, 1 critical). The high one (`@xmldom/xmldom`, via the
  Xcode/plist tooling) and the critical one (`cross-spawn`, Windows-only command-injection cases) are **build-time tools**
  that are not shipped in the apps. They were **not auto-fixed**: `npm audit fix` would change Expo tooling versions, and
  the prompt forbids blind Expo upgrades. Review them with the next planned Expo SDK update.
- Not done: penetration test, store-binary inspection.

### What needs you

1. ~~Approve deploying the four functions~~ (done 16 Dec 2026).
2. Credentials: Twilio (+ India DLT) and the Meta WhatsApp Business account, number and templates
   (`MESSAGING_PROVIDER_SETUP.md`).
3. Hardware: two Android phones (relay), an iPhone (relay, evidence UI), a paired Apple Watch. Checklists are in the reports.
4. Decide on committing. Nothing has been committed or pushed.

---

## v7 pass (real-world verification)

_16 Dec 2026, branch `v5-simpler-menu-theme`, **uncommitted**. Builds on v6; nothing removed. **No physical
device was used.** iOS Simulator (iPhone 18 Pro Max, Apple Watch Series 12) and the Android emulator only._

## v7 checks run

| Check | Result |
|---|---|
| `npm test` (repo root) | core **402** · web 22 · admin 20 · mobile **33** · DB/RLS **122** · functions 6 — all pass |
| Live staging suite `npm run test:live` | **52/52** (auth, RLS, invitations, SOS sync, Realtime, maps) |
| Demo users `seed` / `verify` on staging | 24/24 · **38/38** (sessions, profiles, RLS, live Realtime, circle Presence) after migration 0012 |
| iOS Release staging build (phone + watch) | OK; Quick Login config embedded |
| iOS navigation test (every menu item) | **30/30** |
| Android release APK on the emulator (normal build) | built + installed; navigation **30/30**; no Quick Login, password 0× in APK |
| Web + admin production builds | OK; test password and service key appear **0** times in `dist/` |

## v7 by category

| Category | v7 items |
|---|---|
| Implemented and tested | staging demo users (idempotent seed, verify, guarded removal); Quick Login on phone and web (4 production gates, tests); phone and web Realtime (Postgres Changes live on staging); circle Presence policy (14 DB tests); BLE framing (MTU, sequence numbers, CRC, reassembly, timeouts, resends: 13 tests); honest SMS/WhatsApp statuses |
| Implemented, not fully verified | Quick Login sign-in tapped in the UI; Realtime alerts in the phone UI |
| Demo-only | simulated SMS / calls / 112; demo personas |
| Requires credentials | server SMS provider (none on staging); WhatsApp Cloud API; Twilio test credentials |
| Requires external provider configuration | DLT registration; APNs / FCM push; Sign in with Apple provider; SMS for phone OTP |
| Requires physical hardware | real SMS/calls; BLE radio between phones; watch haptics and pairing; background location |
| Restricted by iOS / Android | no silent SMS or auto-call; no composer delivery receipts; Android restricted SMS permissions blocked by design |
| Not implemented | native BLE radio and relay ingest; WhatsApp Cloud API; provider delivery receipts; Indic offline TTS/STT models (sherpa-onnx, ~100 MB+ per language, not bundled) |

## v7 honesty fixes

| Where | Was | Now |
|---|---|---|
| Phone onboarding "Protect" card voice | studio clip said SOS "works even with no signal" | clip retired (not bundled); the phone reads the card text aloud |
| Android SMS step note | "iOS did not report…" on Android | names the right OS |
| Web welcome | "no signal … SOS works offline" | "no internet … SOS texts your people without internet" (en/te/hi) |
| Web SOS ladder note | "runs on the server (n8n), continues if your phone is off" | "runs on your phone: keep the app open; messages already sent stay sent" |

## v7 docs

`DEMO_USER_PROVISIONING.md` · `QUICK_LOGIN_IMPLEMENTATION.md` · `SUPABASE_REALTIME_FINAL_VERIFICATION.md` ·
`SOS_END_TO_END_TEST_REPORT.md` · `SMS_WHATSAPP_DELIVERY_TEST_REPORT.md` · `BLUETOOTH_RELAY_DEVICE_TEST_REPORT.md` ·
`IOS_DEVICE_TEST_REPORT.md` · `WATCHOS_DEVICE_TEST_REPORT.md` · `ANDROID_DEVICE_TEST_REPORT.md` ·
`REAL_WORLD_SCENARIO_TEST_REPORT.md`

## Waiting on the owner

1. Migration 0012 was applied to staging with the owner's approval (16 Dec 2026); `verify:demo-users` 38/38.
2. Commit / push: not done. No authorisation was given.

---

# Earlier: v6 pass

_16 Dec 2026, branch `v5-simpler-menu-theme`, **uncommitted**. Builds on v5 without removing working modules.
Simulator = iPhone 18 Pro Max (iOS Simulator). **No physical device was used in this pass.**_

## Checks run

| Check | Result |
|---|---|
| `npm test` (repo root, after the core changes) | core 383 · web 22 · admin 20 · mobile 29 · DB/RLS 108 · functions 6 — all pass |
| After the last edits | mobile `tsc` clean · mobile 31 pass (incl. 2 parity) · web 22 pass · `vite build` OK |
| `packages/core` typecheck | clean |
| iOS Release build for the simulator | OK |
| Simulator walkthrough of the new onboarding | see Evidence |

## 1. Implemented and tested

- **Bluetooth relay packet protocol** (`packages/core/src/relay.ts`): signed (Ed25519), encrypted to the server
  (X25519 + AES-GCM), TTL ≤ 6 h, ≤ 3 hops, replay memory, rate limit, ≤ 512 bytes. 9 tests.
- **Sakhi tool policy** (`sakhi/tools.ts`): effect class, permissions, timeout, retry (read-only only),
  confirmation, offline gating, coordinator-only SOS, sanitized log lines. 6 tests. Wired into the phone runtime.
- **RAG provenance**: every cited chunk carries `verifiedOn`; "checked <date>" / "review due" (180 days) on
  phone and web citations; ingestion checks (official hosts, injection patterns in en/hi/te, chunking). 9 tests.
- **OTP rules**: 6-digit validation, 60 s resend, honest error text. 3 tests.
- **Web ↔ phone menu parity** test (30 items).
- **SOS message language bug fixed**: it stayed Telugu when she kept the default English; now it follows the
  chosen language (seen on the simulator).

## 2. Implemented, not fully verified

- **New onboarding** (Welcome, Meet Sakhi, Account, Offline, Preferences, honest Summary; contacts can be
  skipped with a warning). Walked through on the iOS simulator; **not run on Android or a physical phone**.
- **Profile save** on finish (name, language → `profiles`, `user_preferences` via RLS). Not exercised against
  staging in this pass.

## 3. Demo only

- Practice drill and Demo Mode (never dial real numbers).
- Web "Bluetooth relay" card: now labelled **"Planned, not built yet"**; its button is an animation.

## 4. Requires credentials / configuration

- **Phone OTP sign-in** (phone app and web): needs an SMS provider on the Supabase project
  (`[auth.sms] enabled = false` today). The app says so instead of pretending a code was sent.

## 5. Requires an external service

- Live tracking, contact acknowledgements, place search, routes, traffic (Edge Functions + map providers).
- Voice input on locales without on-device support (Apple), and all web voice input (browser speech service).

## 6. Requires a model download

- Offline Telugu/Hindi voice input on Android and an offline Telugu/Hindi voice where the phone has none
  (sherpa-onnx + IndicConformer / Indic-TTS candidates). **Not built.**

## 7. OS-restricted

- Safe Mode listening and Tracker Scan run while the app is open (iOS background limits).
- iOS cannot send SMS without her pressing Send; status stays `composer_opened`.

## 8. Requires hardware

- **BLE relay radio** (advertise/scan/forward). Packet format done; radio code not written. Needs two or more
  physical Android phones to test.
- Phone performance (cold start, memory, battery), Watch behaviour on a real wrist.

## 9. Not implemented

- Realtime subscriptions in the phone/web apps (admin only); Presence.
- Storage buckets / evidence upload (evidence stays in the on-device vault by design).
- Computer vision (none in the app; see COMPUTER_VISION_EVALUATION.md).
- Web onboarding parity with the new phone steps.

## Honesty fixes made during the walkthrough

| Where | Before | After |
|---|---|---|
| Welcome | "One tap tells the people you trust… even with no internet" | "Hold SOS to text the people you trust where you are — no internet needed" |
| Quick setup | "Protected right away" | "Ready for an SOS right away" |
| Protect card | "works with no signal" | "SMS works without internet" |
| Watch step | "Bluetooth heart-rate bands come with the Android build" | removed (no such code) |
| Web Offline page | "the Android app passes your SOS phone-to-phone over Bluetooth" | "Planned, not built yet…" |

**Still open:** the bundled audio clip `intro-protect-{en,te,hi}.m4a` still *says* "works even with no signal".
Re-recording needs ElevenLabs credits.

## Evidence (simulator, 16 Dec 2026)

Seen on a fresh install (no demo seed): Welcome; Language; Path; intro cards; Meet Sakhi (installed voices
listed with quality, speed, read-aloud toggle, "needs the internet for this language" mic notice); Account (email
and phone tabs, empty-number validation; no OTP request sent); About (SOS language follows the choice);
Contacts ("Continue without contacts" + warning); PINs (demo 1234/9999) + one-time recovery code; Emergency setup;
Apple Watch; Practice drill; Location permission; Offline (voices for en/te/hi read from the phone); Preferences
(siren and vibration-only are mutually exclusive); Summary ("Almost ready · 3 of 7", consequence per gap,
no percentage). The Summary's location tick came from a grant the simulator kept from an earlier session.

## Docs written this pass

ONBOARDING_IMPLEMENTATION · SAKHI_AGENT_ARCHITECTURE · RAG_KNOWLEDGE_ARCHITECTURE · VOICE_AI_LANGUAGE_MATRIX ·
OFFLINE_AI_MODELS · COMPUTER_VISION_EVALUATION · OFFLINE_FIRST_ARCHITECTURE · BLUETOOTH_SOS_ARCHITECTURE ·
SUPABASE_REALTIME_IMPLEMENTATION · WEB_MOBILE_FEATURE_PARITY · PERFORMANCE_AUDIT ·
DEPENDENCY_AND_LICENSE_REGISTER · this report.

## Not touched

Supabase staging and production (no migration, no data change), git history (nothing committed or pushed),
real emergency numbers.
