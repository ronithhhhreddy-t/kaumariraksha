# Final platform build matrix

_16 Dec 2026 · branch `v5-simpler-menu-theme`, **uncommitted** · Mac, Xcode 27.3 (27C47), JDK 17, Android SDK + NDK 27.1 ·
`MOTHER_BUILD=staging`, so Quick Login and the staging backend are in these builds. **None of these builds is for store
release.** No physical device was used._

| Target | Config | Command | Result | Time | Artefact | Ran on | Checked in the running app |
|---|---|---|---|---|---|---|---|
| iPhone app + embedded watch app | Release (staging), iOS Simulator | `expo prebuild -p ios` → `pod install` → `xcodebuild -configuration Release` | **Pass** (exit 0) | 1365 s fresh; 46 s incremental | `MOTHER001.app` 144 MB, with `Watch/MotherWatch.app`; `UIBackgroundModes` includes `bluetooth-central` and `bluetooth-peripheral` | iPhone 18 Pro Max simulator | Home "Near you now" (Telugu, empty); relay switch (bug found, fixed, see relay report) |
| Apple Watch app | Release, watchOS Simulator | built as part of the iPhone scheme | **Pass** | — | `Release-watchsimulator/MotherWatch.app` | not launched in this pass | earlier simulator results in `WATCHOS_HARDWARE_TEST_REPORT.md` |
| iPhone app | Debug, iOS Simulator | `xcodebuild -configuration Debug` | **Pass** (exit 0) | 283 s | `Debug-iphonesimulator/MOTHER001.app` + `Debug-watchsimulator/MotherWatch.app` | — | compile only |
| Android app | Release (staging), arm64-v8a | `scripts/android.sh --rebuild` (prebuild → `assembleRelease` → install) | **Pass** (exit 0) | 244 s with prebuild; 40–68 s incremental | `app-release.apk` 77 MB | Pixel emulator (`Mother_Pixel`, Android 16) | relay switch: permission denied / allowed, GATT server, advertiser, foreground service, key registration, clean stop; Home "Near you now"; voice matrix (bug found and fixed) |
| Android app | Debug, arm64-v8a | `./gradlew assembleDebug` | **Pass** (exit 0) | 288 s | `app-debug.apk` 143 MB | — | compile only |
| Android merged manifest | Release | inspected | **Pass** | — | `BLUETOOTH_SCAN/ADVERTISE/CONNECT`, `FOREGROUND_SERVICE_CONNECTED_DEVICE`, `RelayService` (`connectedDevice`, not exported); **no `SEND_SMS`** | — | — |
| Web PWA | production | `npm run build` in `apps/web` | **Pass** | — | `dist/` 2.6 MB | — | Playwright **8/8** (Quick Login ×6, isolation, Realtime toast) |
| Admin portal | production | `npm run build` in `apps/admin` | **Pass** | — | `dist/` 2.8 MB | — | admin unit tests 20/20 |
| Bundle secret scan | web + admin `dist/` | searched for the actual values of the service-role key, secret key and relay inbox secret | **Pass**: none found (an `sb_secret_` *prefix* check inside supabase-js is library code) | — | — | — | — |
| Edge Functions | Deno | `tsc` with a Deno shim; function unit tests | **Pass** (40 tests) | — | — | **deployed to staging** 16 Dec 2026: `sos` v8, `sms-status` v1, `whatsapp-webhook` v1, `relay-inbox` | probes + live relay test |
| Database | PGlite | `npm run test:db` | **Pass** (178 checks) | — | migrations 0001–0016 | staging: **0013–0016 applied** in this pass | live suite 70/70 |

## Not built

- **Store builds** (signed `.ipa` and Play `.aab`): need the Apple team ID, signing and a production backend. The
  production Supabase project does not exist yet (the plan is a new Mumbai project).
- **Physical-device builds**: no device attached.

## Warnings seen

- `pod install`: CocoaPods warns about targets that override `$(inherited)` build settings. This is an existing
  warning and the build is unaffected.
- `xcodebuild -quiet` prints 17 lines of "the following command failed with exit code 0 but produced no further
  output". These are script phases reporting success, and the build exit code is 0.
- `[bacons/apple-targets] Expo config is missing required ios.appleTeamId`: `APPLE_TEAM_ID` is not set. Simulator
  builds work; device and store builds need it.
- `npm audit --omit=dev`: 14 findings (1 high, 1 critical). Both are in build-time tooling (`@xmldom/xmldom`,
  `cross-spawn`) and not auto-fixed, to avoid a blind Expo upgrade. See `FINAL_PRODUCT_COMPLETION_REPORT.md`.
