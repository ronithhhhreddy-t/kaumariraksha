# Offline AI models

_16 Dec 2026. Everything below runs on the device. No cloud LLM, no API key, no AI provider receives her text or
audio. Detailed cards: `docs/MODEL_CARDS/`. Data cards: `docs/DATA_CARDS/`._

## In the app today

| Model | Where | Size | Platforms | Quality (measured) | Decides alone? |
|---|---|---|---|---|---|
| Sakhi retrieval brain (BM25 + concepts + n-grams, rule urgency) | `packages/core/src/sakhi/` | Part of core JS | iPhone, Android, web | p50 2.5 ms / p95 6.2 ms on a laptop (Apple M5, Node 22), 163 chunks. See SAKHI_AGENT_ARCHITECTURE.md | No; SOS only through the coordinator |
| Sakhi intent (linear, int8) | `packages/core/src/models/` | 132 KB | all | 65 % with rules (beta, below target) | No |
| Scam classifier (linear, int8) | same | 88 KB | all | 38 % detected, 20 % safe flagged (beta) | Can only raise a warning |
| Danger-sign parser (linear, int8) | same | 230 KB | all | red-card recall 95.7 %; over-warns by design | No; never a diagnosis |
| MotherKWS keyword spotter (Create ML) | `modules/mother-native/ios/MotherKWS.mlmodelc` | 17 KB head | iPhone | recall 68 % clean / 61 % at 10 dB; 6.2 % false accepts (below target) | No; feeds fusion + 10 s countdown |
| Apple SoundAnalysis (303 classes, built into iOS) | OS | 0 (OS) | iPhone | Not separately evaluated | No |
| Apple speech recognition | OS | 0 (OS) | iPhone | Not measured | — |

Fusion (`packages/core/src/fusion.ts`) combines the signals; a cancellable countdown always comes first.

## Evaluated, not integrated

See VOICE_AI_LANGUAGE_MATRIX.md (sherpa-onnx, IndicConformer, Indic-TTS, whisper.cpp, Silero VAD) and
DEPENDENCY_AND_LICENSE_REGISTER.md. A small local LLM (llama.cpp, MIT) was considered for free-form answers and
**not adopted**: the retrieval brain answers only from verified, cited text, says "I couldn't find a verified
answer" otherwise, and runs on low-end phones. A generative model would add hallucination risk to legal and
medical answers and hundreds of MB to the download.

## Rules for adding a model

1. Licence on the register first (no GPL / Polyform / branding-restricted code without legal review).
2. A model card with held-out numbers before it ships. No accuracy claim without a measurement.
3. Large models are downloads (Wi-Fi, size shown, deletable), never in the base app.
4. No face recognition, gender classification, emotion detection or covert surveillance.
