# R1 — Offline Voice SOS

## Architecture
- **Shared Core (`packages/core/src/voice-sos.ts`)**: Configurable Telugu, Hindi, and English emergency phrases, Unicode/alias/fuzzy matching (`matchSosPhrase`), negation filter, cooldown gate (`VoiceSosGate`), 3-contact validator/deduplicator (`selectEmergencyContacts`), Google Maps SMS formatter (`buildPhase2SosSms`), honest delivery status labels (`queued`, `sent_to_carrier`, `delivered`, `failed`, `skipped`, `simulated`), and `SosTimingTracker`.
- **Android Native (`apps/mobile/modules/mother-native/android/`)**:
  - `SmsSender.kt` — `SmsManager` with opt-in runtime `SEND_SMS`, dual-SIM default subscription support, multipart splitting, `PendingIntent` `SENT` and `DELIVERED` broadcasts, airplane-mode/no-SIM checks, and duplicate-send guard.
  - `OfflineVoiceSos.kt` — `SpeechRecognizer` with `EXTRA_PREFER_OFFLINE = true` (`te-IN`, `hi-IN`, `en-IN`) behind a pluggable `OfflineKeywordEngine` interface (for Vosk / Sherpa-ONNX drop-in models).
  - `PowerButtonHelper.kt` — Compliant Android 5-power-button Emergency SOS settings helper (opens Android Safety Center / Emergency SOS settings; zero root, zero Accessibility abuse).
- **Manifest Fix**: Removed `microphonePermission: false` from `expo-image-picker` in `apps/mobile/app.config.ts`, restoring `android.permission.RECORD_AUDIO` in `AndroidManifest.xml`, and enabled opt-in `android.permission.SEND_SMS` + `FOREGROUND_SERVICE_MICROPHONE` + `RECEIVE_BOOT_COMPLETED`.
- **One-Tap Controls**: Added standalone `startSiren()` / `stopSiren()` on Home and Protect screens alongside one-tap Fake Call (`app/fake-call.tsx`).

## Platform Limitations
- **Android 5× power-button presses**: Blocked from direct interception by ordinary apps. Implemented via native Safety Center settings deep-link (`PowerButtonHelper.kt`).
- **iOS**: Uses Side Button Emergency SOS, Action Button / Shortcuts, and Apple Watch (`targets/watch/Intents.swift`). Silent SMS is disallowed by iOS; falls back to `expo-sms` composer.
- **Offline Telugu/Hindi ASR**: Device must have the `te-IN`/`hi-IN` offline speech recognition pack installed, or plug in a Vosk/Sherpa-ONNX model via `OfflineKeywordEngine`.

## Verification
- Automated: `packages/core/tests/voice-sos.test.ts` (9/9 PASS), `ml/eval/voice-sos/eval.ts` (**23/24 = 95.8%, 0 false triggers/hr** on transcript pipeline).
- Hardware: **Pending** on physical OnePlus Nord 5 with functioning SIM (airplane mode failure check + cellular-only SMS test to 3 controlled recipients).
