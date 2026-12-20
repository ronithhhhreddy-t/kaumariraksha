# GitHub open-source research (Phase 2)

Date: 20 December 2026. Every repository below was checked through the GitHub API in this session (exists, licence,
last push, archived flag). "Used" means code or data from it is in MOTHER:001 now. Nothing was copied wholesale; no
third-party application replaced a MOTHER:001 component.

| Repository | Purpose | Licence | Last push | Android fit | Decision |
|---|---|---|---|---|---|
| [seemoo-lab/AirGuard](https://github.com/seemoo-lab/AirGuard) | Android tracker detection (TU Darmstadt) | Apache-2.0 | 2026-12-17 | Native Kotlin | **Used as a reference.** Its Find My status-byte reading (bits 4–5: 0 Apple device, 1 AirTag, 2 Find My accessory, 3 AirPods) and the Pebblebee service UUID 0xFA25 were checked in its source (`DeviceManager.kt`, `types/*.kt`) and re-implemented in `packages/core/src/tracker.ts`. Attribution is in the code comment |
| [alphacep/vosk-api](https://github.com/alphacep/vosk-api) | Offline speech recognition | Apache-2.0 | 2026-12-15 | AAR, used | **Used** (Telugu small model, since Phase 2 part 1) |
| [k2-fsa/sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) | Offline ASR, keyword spotting, TTS, audio tagging | Apache-2.0 | 2026-12-20 | AAR + ONNX models | **Recommended next** for one in-app recorder doing en / hi / te keyword spotting **and** audio tagging (scream / glass). Not integrated: needs model downloads (owner approval) |
| [google-ai-edge/mediapipe](https://github.com/google-ai-edge/mediapipe) | Audio classifier (YAMNet, 521 AudioSet classes incl. Screaming, Glass) | Apache-2.0 | 2026-12-18 | `tasks-audio` AAR | **Recommended** for scream / glass detection on Android. Not integrated: the model file has to be downloaded, and Google's recogniser holds the microphone while English / Hindi listening runs |
| [tensorflow/models](https://github.com/tensorflow/models) (research/audioset/yamnet) | YAMNet model source | Apache-2.0 (repo reports NOASSERTION at the root) | 2026-12-15 | via MediaPipe | Model source for the above |
| [dscripka/openWakeWord](https://github.com/dscripka/openWakeWord) | Custom wake words | Apache-2.0 | 2025-12-30 | Python/ONNX; Android needs porting | Not used: English-centred training; the app's "Sakhi" wake word already works through the recogniser |
| [Picovoice/porcupine](https://github.com/Picovoice/porcupine) | Wake word engine | Apache-2.0 (needs a Picovoice access key) | 2026-12-18 | Android SDK | Not used: requires an account key and sends usage to Picovoice |
| [ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp) | Offline Whisper ASR | MIT | 2026-12-11 | NDK build | Not used: too slow for always-on listening on a phone; possible for Sakhi dictation later |
| [rhasspy/piper](https://github.com/rhasspy/piper) | Offline neural TTS | MIT | archived 2025 | — | Not used: archived |
| [openalpr/openalpr](https://github.com/openalpr/openalpr) | Number-plate recognition | AGPL-3.0 | 2024-01-11 | C++ | **Rejected**: AGPL would force the whole app open; stale |
| [ankandrew/fast-plate-ocr](https://github.com/ankandrew/fast-plate-ocr) | Plate OCR models (ONNX) | MIT | 2026-11-17 | ONNX Runtime | Candidate if ML Kit plate reading proves weak on Indian plates; not needed yet (ML Kit + `plateCandidates` rules) |
| [graphhopper/graphhopper](https://github.com/graphhopper/graphhopper) | Routing engine | Apache-2.0 | 2026-12-18 | Server / offline Java | Candidate for safety-weighted routing on the server; the app uses map-provider alternatives + `assessRoute` today |
| [Project-OSRM/osrm-backend](https://github.com/Project-OSRM/osrm-backend) | Routing engine | BSD-2-Clause | 2026-12-19 | Server | Already the OSM fallback provider (staging) |
| [valhalla/valhalla](https://github.com/valhalla/valhalla) | Routing with costing options | MIT (repo reports NOASSERTION) | 2026-12-18 | Server | Candidate for "prefer lit main roads" costing |
| [osmdroid/osmdroid](https://github.com/osmdroid/osmdroid) | Offline OSM map view | Apache-2.0 | archived 2024 | — | Not used: archived |

## Areas with no suitable repository

- **Women's-safety SOS apps on GitHub**: the ones found are student projects without licences or maintenance. Nothing reusable.
- **Vehicle make / model recognition**: open models are trained on US / European cars and need a large download. MOTHER:001 reads the model **badge text** with the existing on-device OCR and does not guess from the car's shape.
- **Crime / incident datasets for Andhra Pradesh / Telangana**: no open, recent, verified dataset was found. The zones screen therefore says "Insufficient verified safety data" where there are no moderated reports.
