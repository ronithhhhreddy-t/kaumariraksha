# Optional features: feasibility (27 Nov 2026)

Three areas were left optional. This is an engineering assessment, not an implementation. Nothing here adds a cloud
model, bypasses an OS permission or creates a second emergency state machine: every emergency entry point must call
the existing SOS coordinator (`apps/mobile/src/sos/engine.ts` → `@mother/core` agent).

## A. On-device language model for Sakhi: **DEFER**

**What exists:** `ml/sakhi-llm/build_dataset.ts` builds instruction data from the on-device law and scheme library
(each answer cites act + section or the scheme link). `train_lora.py` is a LoRA fine-tuning script. **It has never
been run** (it needs a GPU), so there is no model, no weights and no measurements. Sakhi today is a deterministic,
rule- and retrieval-based brain with three small linear text models (scam, danger, intent). Its median reply time is
1 ms on a Mac, it is fully offline, and its scores are listed in `docs/SAKHI_GUIDE_EVALUATION.md` and the eval
reports.

| Question | Assessment |
|---|---|
| Architecture | small decoder LLM (≈ 0.5–2 B parameters) + LoRA adapter, used only to **reword** an answer that the current brain has already grounded and checked |
| Size | 4-bit GGUF of a 1–2 B model is roughly 0.7–1.3 GB on disk. Delivered as a signed content pack, never in the app binary |
| RAM | roughly 1–2 GB while loaded; too much for 2–3 GB Android phones common in the target districts |
| Hardware | iPhone 12+ / recent mid-range Android with 6 GB+ RAM; older phones must keep the current brain |
| Quantisation | 4-bit (Q4_K_M) is the practical floor; quality in Telugu at that size is unproven |
| Cold start / latency | estimate several seconds to load and ~5–20 tokens/s on mid-range phones (**not measured**, no model exists) |
| Offline | yes, if shipped as a pack |
| Battery | heavy while generating; acceptable only for short rewordings |
| Safety integration | must sit behind the existing gate: urgency rules and SOS run first and cannot be overridden, the tool registry is unchanged, citation post-check, output number filter. The LLM may never choose an action |
| Licence | base model must allow on-device redistribution and Indic use. Record the licence in `docs/MODEL_CARDS/sakhi.md` before any download. **Owner approval needed** (external licence) |

**Why defer:** the current brain already meets the safety targets (100 % urgent recall, 0 false SOS on 247 safe
messages) at zero memory cost, and the guide's misses are vocabulary gaps that are cheaper to fix with data. Build only
after: (1) a 300-question te/hi/en test set with native-speaker review, (2) a licensed base model, (3) measured
latency on a 3 GB Android phone.

## B. Android sound and voice detection: **BUILD (limited scope), after device testing is possible**

**What exists:** on iOS, Safe Mode uses Apple's built-in sound classifier, a Core ML keyword model
(`MotherKWS.mlmodelc`) and on-device speech recognition (`SafeModeListener.swift`, `Dictation.swift`). The fusion
and decision logic is shared (`packages/core/src/sound.ts`, `fusion.ts`, with tests). On Android the native module
(`MotherNativeAndroidModule.kt`) implements **only PBKDF2**. Safe Mode on Android shows an explanation and does not
listen. Sakhi voice input on Android shows "Voice input is not available right now".

| Item | Requirement |
|---|---|
| Missing native parts | `AudioRecord` capture (16 kHz mono), a sound classifier (TFLite YAMNet, Apache-2.0) and the keyword model converted to TFLite, an `onFrame` event matching the iOS shape so `sound.ts` is reused unchanged |
| Kotlin work | an Expo module with the same JS API as iOS (`listener.start/stop/onFrame/onState`), plus `SpeechRecognizer` for dictation where on-device recognition exists (Android 13+ `createOnDeviceSpeechRecognizer`) |
| Permission | `RECORD_AUDIO`, requested at the moment she turns Safe Mode on, with the reason shown first |
| Foreground service | Android 14+: listening with the screen off needs a foreground service of type `microphone`, started while the app is visible, with a permanent notification. It cannot start from the background, and some OEMs kill it |
| Battery | continuous 16 kHz capture + a classifier every ~1 s is a few % per hour. It must stay opt-in and time-limited, as on iOS |
| Supported devices | Android 8+ (minSdk 26) for capture; on-device speech only on devices that ship it |
| Shared core | `sound.ts` (fusion, festival mode, explanation) is already platform-neutral; only frames must be produced |
| Test data | the iOS synthetic keyword set (`ml/kws/`) plus real recordings from Indian homes, streets and festivals; the false-positive set must include TV, crackers, drums and children playing |
| False-positive risk | high in loud households. Keep the existing two-stage rule: a sound alone only starts a check-in, never an SOS |

**Do not promise always-on listening.** Android limits background microphone use, and the screen will show that it
is listening. Build once a physical Android phone is available: this cannot be validated on an emulator's
microphone.

## C. Quick access

| Mechanism | Platform | Status in repo | Feasibility / restriction |
|---|---|---|---|
| App Intents / Siri / Shortcuts / Action Button | iOS + watchOS | **exists on the Watch** (`targets/watch/Intents.swift`: Start SOS, Start silent SOS, Start Walk With Me → `SosController`) | Phone-side App Intents are feasible (Swift target). They must call the JS coordinator via the existing native bridge, so they open the app (`openAppWhenRun`). Silent SOS from the lock screen needs the app to run, which iOS may not allow without opening it |
| Watch complications / Smart Stack | watchOS | exists (`watch-widget/Complications.swift`) | done |
| Home-screen widget | iOS | not built | feasible (WidgetKit). A widget cannot run code on tap, it opens a deep link (`mother001://protect/sos`), so SOS still needs the 3-second hold in the app |
| Android app shortcuts (long-press icon) | Android | not built | easy: static shortcuts with deep links to Emergency SOS, Fake Call, Walk With Me. They open screens and never start SOS directly |
| Android Quick Settings tile | Android | not built | feasible (`TileService`). It can open the app to the SOS screen. Starting SOS from the tile without the app on screen would need a foreground service and bypasses the hold-to-confirm safeguard, so it is not recommended |
| Power-button / volume-key triggers | both | not possible for third-party apps on iOS; on Android only through an accessibility service, which Play policy restricts | **reject** |

Recommendation: **BUILD** Android static shortcuts and an iOS widget (deep links only, low risk). **DEFER** the
Quick Settings tile and phone-side App Intents until the SOS coordinator can be started from native code with the
same cancel-with-PIN guarantees. **REJECT** hardware-key triggers.
