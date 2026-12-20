# Voice and language matrix

_16 Dec 2026. Source: `apps/mobile/src/sakhi/voice.ts`, `apps/mobile/modules/mother-native/ios/Dictation.swift`,
`apps/web/src/core/voice.js`, bundled clips in `apps/mobile/assets/voice/`.
"Reported at runtime" means the app asks the OS and shows the answer; we have **not** measured accuracy for any language._

## What the app supports today

| Language | UI + SOS text | Sakhi answers (on-device RAG) | Voice input (iPhone) | Voice input (Android) | Voice input (web) | Read-aloud (all) | Fixed spoken lines |
|---|---|---|---|---|---|---|---|
| English (en-IN) | Yes | Yes | Apple Speech; on-device if the OS reports `supportsOnDeviceRecognition`, otherwise Apple's server | **None** (not built) | Browser Web Speech API (Chrome sends audio to Google) | Installed OS voices | 9 bundled clips |
| Telugu (te-IN) | Yes | Yes | Same rule; app shows which | None | Same | Installed OS voices; many phones have none | 9 bundled clips |
| Hindi (hi-IN) | Yes | Yes | Same rule; app shows which | None | Same | Installed OS voices | 9 bundled clips |
| Other Indian languages | No | No | — | — | — | — | — |

Bundled clips (`assets/voice/*.m4a`): language prompt, three intro lines, "are you OK", "sending location",
"help called", fake caller, siren. Generated once with ElevenLabs from **stock** voices (no real person's voice was
cloned); played offline from the app bundle. No ElevenLabs call happens at runtime.

## Privacy, honestly

- **iPhone**: `Dictation.swift` sets `requiresOnDeviceRecognition` only when the OS says the locale supports it.
  When it doesn't, Apple's speech service processes the audio. Onboarding (Meet Sakhi) and the Sakhi screen show
  "on this phone" vs "needs internet" from `dictation.onDevice(locale)`. Text only goes to JavaScript; no audio is
  recorded or stored by the app.
- **Web**: `SpeechRecognition` in Chrome/Edge is server-based (Google/Microsoft). This is the browser's service, not
  an AI provider we call, but it does mean speech leaves the device. Typing works everywhere. **Gap:** the web
  Sakhi page does not yet say this next to the mic button.
- **Sakhi's answers** are always produced on the device (`packages/core/src/sakhi/brain.ts`). No LLM, local or cloud.

> **Update (16 Dec 2026, later pass):** pack rules, a phone downloader and an in-app "Voice in your language" matrix now
> exist; Meta MMS-TTS is **rejected** (CC-BY-NC-4.0). Still no offline engine in the app. Details, sizes and sources:
> `OFFLINE_INDIC_VOICE_TEST_REPORT.md`.

## Models evaluated (none integrated)

| Candidate | Would give | Licence (checked via GitHub, 16 Dec 2026) | Status |
|---|---|---|---|
| sherpa-onnx (k2-fsa) | Offline ASR/TTS/VAD runtime for Android + iOS, incl. Indic models | Apache-2.0 | Best fit for offline Telugu/Hindi ASR on Android. **Not tested.** Model size and accuracy per language unknown until measured on a phone. |
| AI4Bharat IndicConformer | Telugu/Hindi ASR models | MIT (repo); check each checkpoint's card | **Not tested.** Needs ONNX export + sherpa-onnx or similar runtime. |
| AI4Bharat Indic-TTS | Telugu/Hindi TTS | MIT (repo); check each checkpoint | **Not tested.** Would fix "no Telugu voice installed". |
| whisper.cpp | Multilingual ASR | MIT | **Not tested.** Telugu quality from small Whisper models is known to be weak; large models too heavy for low-end phones. |
| Silero VAD | Voice-activity detection | MIT | **Not tested.** Current end-of-speech is a silence timer in `Dictation.swift`. |
| Piper | Fast offline TTS | GPL-3.0 (piper1-gpl) | **Rejected without legal review** (copyleft in a closed app). |
| KAIST VAD (jtkim-kaist/VAD) | VAD | Brief says GPL-3.0; GitHub detects no licence; last push 2021 | **Rejected** (unclear licence, unmaintained). |

## Next steps (not done)

1. Android voice input: sherpa-onnx + an IndicConformer checkpoint, behind a model download (Wi-Fi, size shown first).
2. Measure word error rate on a small, consented Telugu/Hindi test set recorded for this purpose; publish the
   numbers here. Until then, claim no accuracy.
3. Telugu/Hindi TTS fallback when the OS has no voice (Indic-TTS → ONNX), after checking each model's licence.
4. Web: add the "speech goes to your browser's service" note beside the mic.
