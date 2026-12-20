# Android test report (v7, 2026-12-16)

**Physical Android phone: not tested.** No device was attached. Everything below ran on the emulator (`Mother_Pixel`, `emulator-5554`, arm64).

## Build

- `scripts/android.sh`: release APK (JS bundled, Hermes, arm64-v8a), 77 MB, signed with the **debug key** (not for Play). Installed and launched.
- Deliberately a **normal (non-staging) build**:
  - the embedded config has no Quick Login values (`extra.quickLogin` is `{}`)
  - the APK contains the test password **0** times
  - the Account screen shows only the normal sign-in (screenshot)
- Restricted permissions are blocked in `app.config.ts` and removed in the merged manifest: `SEND_SMS`, `READ_SMS`, `RECEIVE_SMS`, `CALL_PHONE`. SMS opens the composer; calls open the dialer.

## Emulator checks

| Check | Result |
|---|---|
| App launches to Home in demo mode ("Demo mode · no real emergency calls") | pass (screenshot) |
| Navigation test: all 30 menu items open by deep link, the right screen mounts, the process stays alive (`scripts/nav-test.sh --android`) | **30/30 pass** → `docs/mobile-nav-test-results-android.md` |
| Account screen in a normal build: no Quick Login panel; email + phone sign-in present | pass |
| SMS composer note on Android names Android (fixed this pass) | code + type check; not triggered on the emulator |

## Not done

- Real SMS send, calls, background location, the foreground service and BLE: these need a physical phone.
- A staging APK with Quick Login on Android was not built. The iOS staging build proves the panel appears; this build proves it is absent.
- Onboarding walk-through on Android this pass.

## 8 categories

| Category | Items |
|---|---|
| Implemented and tested | release APK build; navigation to every menu screen; Quick Login absent from a normal build; restricted permissions blocked |
| Implemented, not fully verified | composer statuses on a real SIM; tracker scan (BLE) on hardware |
| Demo-only | simulated SOS calls, SMS and 112 |
| Requires credentials | Play signing key (release uses the debug key); server SMS provider |
| Requires external provider configuration | FCM push |
| Requires physical hardware | SIM send, calls, BLE relay and tracker scan, background location |
| Restricted by Android | SMS/call-log permissions (Play policy): no silent SMS; Android 12+ Bluetooth runtime permissions |
| Not implemented | BLE relay radio; offline Indic speech models (sherpa-onnx etc.) |
