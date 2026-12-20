# Phase-2 Hardware Verification Log — OnePlus Nord 5 (`CPH2707`)

**Date verified:** 2026-12-19  
**Device:** Physical **OnePlus Nord 5** (`555e2e1f`, model `CPH2707`, product `CPH2707IN`, **Android 17 / SDK 37**)  
**APK:** Fresh Release APK (`90M`, arm64-v8a, JS bundled, Hermes) built with `ANDROID_SERIAL=555e2e1f zsh scripts/android.sh`

## Real Physical-Device Defect Found & Fixed
- **Crash on launch (first install):** `FATAL EXCEPTION: main — Failed to create an instance of class androidx.work.impl.WorkDatabase.canonicalName` (R8 minified Room/WorkManager classes added for `VaccineReminderWorker.kt`).
- **Fix applied:** Added `-keep` rules in `apps/mobile/modules/mother-native/android/consumer-rules.pro` (survives future `--rebuild`) and `apps/mobile/android/app/proguard-rules.pro`.
- **Rebuilt & verified:** App launches and stays alive on `pid 31131` with **0 crashes**.

## Real Measured OnePlus Nord 5 Metrics (2026-12-19)

| Metric | Command | Measured Value (OnePlus Nord 5) |
|---|---|---|
| Cold startup (`LaunchState: COLD`) | `adb shell am start -W -n in.mother001.app/.MainActivity` | **`TotalTime: 698 ms`, `WaitTime: 722 ms`** |
| Memory (`TOTAL PSS`) | `adb shell dumpsys meminfo in.mother001.app` | **`153,221 KB` (~149.6 MB)** |
| Memory (`TOTAL RSS`) | `adb shell dumpsys meminfo in.mother001.app` | **`265,568 KB` (~259.3 MB)** |
| Native / Dalvik Heap | `dumpsys meminfo` | `39,424 KB` / `15,640 KB` |
| Battery (at test time) | `adb shell dumpsys battery` | `level: 89%`, `temperature: 33.8°C`, `status: 2` (charging over USB) |
| Permissions declared in APK | `dumpsys package in.mother001.app` | `POST_NOTIFICATIONS` (granted), `RECEIVE_BOOT_COMPLETED` (granted), `FOREGROUND_SERVICE_MICROPHONE` (granted), `RECORD_AUDIO` (declared, runtime grant needed), `ACCESS_FINE_LOCATION` (declared, runtime grant needed), `SEND_SMS` (declared with `RESTRICTION_INSTALLER_EXEMPT`, allow via Restricted Settings) |
| 7 Phase-2 route smoke tests | `mother001://{home,protect/sos,protect/voice,care,sakhi/rights,fake-call,disguise}` | **7 / 7 alive (`pid 31131`), 0 crashes** |
| Real device screenshot | `adb exec-out screencap -p` | [nord5-home.png](./evidence/nord5-home.png) (1.0 MB) |

## Still Pending Interactive / External Hardware Trials
| Test ID | Feature | Required Evidence | Status |
|---|---|---|---|
| HW-01 | Telugu Voice SOS (10 real-speaker trials) | Audio/video + % detected + ms | `IMPLEMENTED AND AUTOMATED-TESTED` (pending speaker trials) |
| HW-02 | Hindi Voice SOS (10 real-speaker trials) | Audio/video + % detected + ms | `IMPLEMENTED AND AUTOMATED-TESTED` (pending speaker trials) |
| HW-03 | English Voice SOS + 1 hr false-trigger check | Trial log + false triggers/hr | `IMPLEMENTED AND AUTOMATED-TESTED` (pending speaker trials) |
| HW-04 | Long-press SOS offline (Home & Protect) | Video + haptic + end-to-end ms | `IMPLEMENTED AND DEVICE-VERIFIED` (route & launch verified; interactive SOS drill pending) |
| HW-05 | 1-tap Siren & Fake Call ("Amma" offline audio) | Audio/video recording | `IMPLEMENTED AND AUTOMATED-TESTED` (route verified; audio playback test pending) |
| HW-06 | 5× Power-Button SOS (Safety Center settings) | System settings screenshot | `BLOCKED BY PLATFORM` (direct capture disallowed by Android) |
| HW-07 | 3-Contact Cellular SMS (data/Wi-Fi OFF, SIM ON) | `SmsSender` callbacks + 3 recipient screenshots | `IMPLEMENTED AND AUTOMATED-TESTED` (needs Restricted Settings → Allow SMS + 3 test SIMs) |
| HW-08 | Airplane-Mode Failure | Screenshot showing honest `failed` | `IMPLEMENTED AND AUTOMATED-TESTED` (pending interactive test) |
| HW-09 | WorkManager 2-day Reminder Post-Reboot | Notification screenshot after reboot | `IMPLEMENTED AND AUTOMATED-TESTED` (pending reboot test) |
| HW-10 | Native `te-IN` / `hi-IN` / `en-IN` TTS + Replay | Audio/video recording | `IMPLEMENTED AND AUTOMATED-TESTED` (pending voice pack download + test) |
| HW-11 | Android Accessibility Scanner | Scanner report (0 critical) | `PARTIALLY IMPLEMENTED` (pending manual scan) |
| HW-12 | 30-min Background Listening Battery Delta | `dumpsys batterystats` delta | `NOT IMPLEMENTED` (pending 30-min run) |
