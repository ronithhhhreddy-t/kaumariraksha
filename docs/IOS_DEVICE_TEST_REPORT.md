# iOS test report (v7, 2026-12-16)

**Physical iPhone: not tested.** No device was connected. Everything below ran on the iOS Simulator (iPhone 18 Pro Max, Xcode 27 SDK) unless marked otherwise.

## Build

- Fresh Release build for the simulator, made as a **staging** build (`MOTHER_BUILD=staging`): `xcodebuild … -configuration Release` exited 0.
- The embedded `EXConstants.bundle/app.config` contains `extra.quickLogin` (ref and password set). A normal build leaves it `null`; `quick-login-gate.test.ts` proves this.
- Unit tests: mobile vitest 33/33 and `tsc` clean. The whole repo passes `npm test` (core 402, web 22, admin 20, mobile 33, DB 122, functions 6).

## Simulator checks this pass

| Check | Result |
|---|---|
| App launches with the demo profile; Home shows the demo banner, readiness and contacts | pass (screenshot) |
| More → Your account shows "Quick Login / Test Accounts · STAGING" above the normal sign-in | pass |
| Expanded panel lists the 6 app personas with name and scenario; Test Staff is absent; the button stays disabled until one is chosen | pass |
| Normal email / phone sign-in form still shown and unchanged | pass |
| Navigation test: every menu item (30) opened by deep link, the right screen mounted, no crash (`scripts/nav-test.sh`) | **30/30 pass** → `docs/mobile-nav-test-results.md` |
| Onboarding fixes from the previous pass: the SOS language follows the shown language; no overclaiming copy | pass (previous pass) |
| Intro "Protect" card reads its text with the on-device voice (false studio clip retired) | type-checked and unit-tested; **not listened to** in the simulator |

## Not done in the simulator, and why

- **Signing in as each persona.** By the project's rule, the agent does not authenticate with passwords in app UIs. The same sessions, profiles and RLS were verified by `npm run verify:demo-users` (38/38). A tester should tap each persona once on a staging build.
- **Live Realtime alerts in the phone UI.** These need a signed-in session (see above). The server side passed on staging.
- **SMS send, calls, haptics, background location, the real microphone and Face ID.** These need a physical iPhone.

## 8 categories

| Category | Items |
|---|---|
| Implemented and tested | Release build; navigation to every menu screen; Quick Login panel gating (build + unit); demo mode routing; onboarding |
| Implemented, not fully verified | Quick Login sign-in flow in the UI; Realtime alerts in the UI; on-device read-aloud of the Protect card |
| Demo-only | simulated SOS calls, SMS and 112; simulated location |
| Requires credentials | server SMS; Google/Apple maps keys for live routing (TomTom on staging) |
| Requires external provider configuration | APNs push for contacts; Sign in with Apple (provider not enabled) |
| Requires physical hardware | real SMS/call, background location, Action Button / Back Tap triggers, microphone scream detection |
| Restricted by iOS | no silent SMS or auto-call; no delivery receipts for composer SMS; limited background BLE |
| Not implemented | BLE relay radio (see `BLUETOOTH_RELAY_DEVICE_TEST_REPORT.md`) |
