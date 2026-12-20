# Offline Telugu / Hindi voice test report

_16 Dec 2026 · uncommitted · **No offline speech model runs in the app today.** No model weights are in the repo or the
app bundle. Accuracy was not measured for any language._

## What exists

- `packages/core/src/voice-packs.ts`: the pack rules. Download only on Wi-Fi with room to spare (pack + 200 MB);
  resume offset; SHA-256 required; versioned; licence gate (non-commercial and GPL refused); switch (her choice if verified,
  else the newest verified); and the **language matrix**.
- `apps/mobile/src/platform/voice-packs.ts`: the phone downloader. Resumable download with pause/resume data, SHA-256
  checked in 1 MB slices, delete, choose. It is not offered in the UI because the catalogue is empty and `RUNTIME = false`.
- Offline Downloads → **"Voice in your language"**: per language, what works without internet on this phone, from what
  the OS reports (Apple on-device dictation, installed voices). The honesty rule is enforced in code and tested:

  > A language reads **"Works offline"** only when listening **and** speaking both work offline. Only one of them gives
  > "Listens offline · no voice to speak" or "Speaks offline · listening needs internet". Server speech recognition
  > is never offline.

## Language matrix (what the app can claim today)

| Language | Listening (speech-to-text) | Speaking (text-to-speech) | Label the app may show |
|---|---|---|---|
| English | iPhone: Apple, on-device **if the OS reports it**, else Apple's server. Android: none. Web: browser service (online). | Installed OS voices (on the phone) | "Works offline" only on an iPhone that reports on-device en-IN |
| Telugu | Same rule; many iPhones report **no** on-device te-IN. Android: none. | OS voice if installed; many phones have none | Usually "Speaks offline · listening needs internet" or "Typing only" |
| Hindi | Same rule | OS voice if installed | Depends on the phone; shown at runtime |

The 9 fixed SOS voice lines (bundled `.m4a`, en/te/hi) always play offline. Typing and every SOS button work offline.

## Models evaluated (checked 16 Dec 2026)

| Candidate | Kind | Licence | Size | Verdict |
|---|---|---|---|---|
| sherpa-onnx (k2-fsa) | runtime (ASR, TTS, VAD) | Apache-2.0 | runtime ~15–30 MB per platform (estimate, not measured) | **Primary choice; not built in.** Needs an iOS xcframework and an Android AAR |
| AI4Bharat IndicConformer, Telugu / Hindi (hybrid CTC-RNNT large) | ASR | MIT on the model card | ~120M parameters (Hindi card); ~138 MB for Telugu (third-party figure) | **Pending.** Gated download (log-in); NeMo checkpoint needs an ONNX export; needs word-error-rate testing on consented speech |
| whisper.cpp tiny / base / small | ASR | MIT | 75 / 142 / 466 MB | **Pending.** Small Whisper models are weak for Telugu; small is too heavy for low-end phones |
| Silero VAD | voice-activity detection | MIT upstream; one PyPI page shows CC-BY-NC | ~2.3 MB ONNX | **Pending.** Confirm the licence file of the exact release |
| AI4Bharat Indic-TTS (FastPitch + HiFi-GAN) | TTS | MIT per secondary sources; the IITM "HS" variant shows CC-BY-4.0 | not measured | **Pending.** Read the licence in the exact checkpoint release; needs an ONNX export |
| Meta MMS-TTS `mms-tts-tel` / `mms-tts-hin` (also sherpa-onnx `vits-mms-*`) | TTS | **CC-BY-NC-4.0** | ~30–40 MB each (not measured) | **Rejected:** non-commercial |
| Piper (piper1-gpl) and Hindi voices | TTS | GPL-3.0 engine | ~60 MB per voice (not measured) | **Rejected:** copyleft engine, no legal review |

Sources (searched 16 Dec 2026; secondary sources must be confirmed upstream before shipping):
[IndicConformer te model card](https://huggingface.co/ai4bharat/indicconformer_stt_te_hybrid_ctc_rnnt_large/commits/main/.gitattributes),
[IndicConformer hi (gated)](https://huggingface.co/ai4bharat/indicconformer_stt_hi_hybrid_ctc_rnnt_large),
[AI4Bharat IndicConformerASR](https://github.com/AI4Bharat/IndicConformerASR),
[Shruti Telugu size comparison](https://huggingface.co/udgamlabs/shruti-telugu),
[MMS-TTS Telugu licence](https://huggingface.co/facebook/mms-tts-tel/tree/6c7aa3492bac3d6f179a8b2bd5b5341c1ab4c892),
[MMS-TTS collection](https://huggingface.co/facebook/mms-tts),
[Fastspeech2_HS licence](https://github.com/smtiitm/Fastspeech2_HS),
[EchoBharat (Indic-TTS MIT claim)](https://huggingface.co/RaunakSaha/echobharat-models),
[whisper.cpp models](https://huggingface.co/ggerganov/whisper.cpp/blob/main/README.md?code=true),
[Silero VAD mirror](https://huggingface.co/onemira/silero-vad-onnx), [silero-vad PyPI](https://pypi.org/project/silero-vad/),
[sherpa-onnx VITS models](https://k2-fsa.github.io/sherpa/onnx/tts/pretrained_models/vits.html),
[Piper Hindi voices](https://huggingface.co/pronoobie/piper-voices-hindi).

## Status

| Feature | Category |
|---|---|
| Pack rules, licence gate, switch, honest matrix | **Implemented and tested** (8 unit tests) |
| Phone downloader (Wi-Fi only, pause/resume, checksum, delete, switch) | **Implemented but not fully verified**: compiles; no pack exists to download |
| "Voice in your language" screen | **Implemented and tested** on the Android emulator (bug found and fixed, see below) |
| Offline Telugu / Hindi speech recognition | **Not implemented** (needs the sherpa-onnx runtime and an IndicConformer ONNX export) |
| Offline Telugu / Hindi voice where the OS has none | **Not implemented** (needs a licence-clear Indic-TTS checkpoint) |
| Android voice input | **Not implemented** |

## Test entries

| Date | Platform | Device | Case | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| 16 Dec 2026 | Node / vitest | Mac | listening + speaking offline vs only one vs server ASR | only both = "offline voice" | as expected | Pass | `packages/core/tests/voice-packs.test.ts` |
| 16 Dec 2026 | same | Mac | packs ignored without a runtime; unverified pack ignored | as named | as expected | Pass | same |
| 16 Dec 2026 | same | Mac | catalogue empty; MMS rejected; NC/GPL/http/bad hash/oversize refused | as named | as expected | Pass | same |
| 16 Dec 2026 | same | Mac | Wi-Fi only; no space; resume offset; corrupt partial restarts | as named | as expected | Pass | same |
| 16 Dec 2026 | same | Mac | switch: chosen verified > newest verified; unverified never chosen | as named | as expected | Pass | same |

### Bug found on the Android emulator and fixed

The screen first showed **"Speaks offline · listening needs internet"** for en/te/hi on Android. Both halves overclaimed:

- The Android app has no voice input at all, so "listening needs internet" implied a feature that does not exist. The
  label now reads **"Speaks offline · no voice input on this phone"** when the phone has no speech recognition.
- Android's voice list includes online-only `-network` voices and voices not yet downloaded. Network voices no longer
  count toward "speaks offline". Android cannot tell an app whether a local voice is downloaded, so the screen adds
  a note: "Android may need to download a voice the first time it speaks".

## Next steps (in order)

1. Build sherpa-onnx for iOS (xcframework) and Android (AAR) into `modules/mother-native`. Measure app size.
2. Export IndicConformer te/hi to ONNX and host it with a SHA-256 manifest. Measure word error rate on a consented test
   set. Add it to `VOICE_PACKS` only after that.
3. Confirm the Indic-TTS checkpoint licence upstream, export to ONNX, test on a phone, then add it.
4. Set `RUNTIME = true` and show the packs on the Downloads screen.

## V9 model check (16 Dec 2026)

Searched for Telugu and Hindi speech recognition that runs on sherpa-onnx, and for TTS voices.

| Candidate | What it is | Licence | Verdict |
|---|---|---|---|
| Official k2-fsa sherpa-onnx model releases | no Telugu or Hindi ASR model found | Apache-2.0 (runtime) | runtime is fine; **no official Indic model** to download |
| AI4Bharat IndicConformer (per-language, ~120M params, and the 600M multilingual) | NeMo hybrid CTC/RNNT; Telugu and Hindi supported | MIT (weights) | **best candidate**. Needs our own NeMo → ONNX (CTC head, int8) export; per-language CTC ≈ 130–140 MB int8 |
| Community sherpa-onnx exports of IndicConformer on Hugging Face (several accounts, Telugu and Hindi int8) | re-exports by individuals | upstream MIT, exports unverified | **not used**: unknown provenance in a safety app; WER figures are self-reported |
| Whisper fine-tunes for Hindi (small) and Telugu (tiny) as sherpa-onnx packs | community packs | Apache-2.0 | Telugu tiny is weak; Hindi small is 358 MB. Fallback only |
| Small streaming Zipformer for Hindi/Tamil/Telugu/Urdu (community, ~26M params) | icefall | unclear | worth a licence check; not used |
| Piper voices `hi_IN`, `te_IN` | VITS TTS for sherpa-onnx | repo MIT, **each voice carries its dataset's licence** (some non-commercial) | must check each MODEL_CARD before shipping |

**Decision: still not implemented on the phone.** Nothing was downloaded into the app. What it takes, in order:

1. Export AI4Bharat IndicConformer Telugu and Hindi ourselves (NeMo → ONNX CTC, int8), from the official AI4Bharat
   release, on a machine with the NeMo toolkit. Record the SHA-256 and the exact source revision.
2. Measure word error rate on a held-out Telugu and Hindi set (including noise and code-mixed speech), plus latency and
   RAM on a mid-range Android phone and an iPhone, before any pack is listed.
3. Add the sherpa-onnx native library (Android AAR, iOS xcframework from the official k2-fsa releases) behind the
   existing `RUNTIME` switch in `apps/mobile/src/platform/voice-packs.ts`, plus Silero VAD.
4. Host the packs (private bucket or CDN), add them to `VOICE_PACKS` with size and SHA-256. The download manager
   (Wi-Fi only, size shown first, pause/resume, SHA-256 check, delete, switch) already exists and is unit-tested.
5. TTS: pick a Telugu and a Hindi voice whose dataset licence allows redistribution; until then the phone's system
   voice (where installed) and the bundled studio lines stay.

Until then the matrix in the app stays honest: speech output offline where the phone has a voice, **no offline
Telugu/Hindi speech input**.
