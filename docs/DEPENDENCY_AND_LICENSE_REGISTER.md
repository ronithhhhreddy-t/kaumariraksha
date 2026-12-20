# Dependency and licence register (AI / voice / RAG candidates)

_16 Dec 2026. Licences read from each repository's GitHub metadata (`gh repo view`) on this date. A repo licence
does not cover model weights or datasets: each checkpoint's own card must be checked before use.
"Integrated" means code or weights ship in the app. **Nothing on this list is integrated.**_

## Voice, vision and runtime

| Project | Licence (GitHub) | Activity | Decision |
|---|---|---|---|
| k2-fsa/sherpa-onnx | Apache-2.0 | Pushed 16 Dec 2026 | **Candidate** for offline Android ASR/TTS/VAD |
| AI4Bharat/IndicConformerASR | MIT | Pushed 20 Jun 2025 | **Candidate** (check checkpoint licence) |
| AI4Bharat/Indic-TTS | MIT | Pushed 8 Nov 2024 | **Candidate** (check checkpoint licence) |
| ggml-org/whisper.cpp | MIT | v1.9.6, 23 Nov 2026 | Possible; weak for Telugu in small sizes |
| snakers4/silero-vad | MIT | Active | **Candidate** VAD |
| ggml-org/llama.cpp | MIT | v1.1.1, 4 Dec 2026 | Not adopted (see OFFLINE_AI_MODELS.md) |
| google-ai-edge/mediapipe | Apache-2.0 | Active | Possible for a lens-glint prototype |
| OHF-Voice/piper1-gpl | **GPL-3.0** | Active | **Rejected** without legal review |
| jtkim-kaist/VAD | **None detected** (brief says GPL-3.0) | Last push 9 Jun 2021 | **Rejected** (licence unclear, unmaintained) |

## RAG and agent frameworks

| Project | Licence | Decision |
|---|---|---|
| langchain-ai/langchain | MIT | Not needed. Server-side Python/JS; Sakhi is a small on-device TS retriever |
| run-llama/llama_index | MIT | Not needed (same reason) |
| infiniflow/ragflow | Apache-2.0 | Not needed; a server product |
| Mintplex-Labs/anything-llm | MIT | Not needed; a desktop/server app |
| deepset-ai/haystack | Apache-2.0 | Not needed |
| langflow-ai/langflow | MIT | Not needed |
| langchain-ai/langgraph | MIT | Not needed; the coordinator in `packages/core/src/agent/` is a tested state machine |
| Significant-Gravitas/AutoGPT | NOASSERTION (platform under **Polyform Shield**) | **Rejected** |
| rapidaai/voice-ai | NOASSERTION (brief: GPL-2.0 + branding terms) | **Rejected** |
| Rescue (brief reference) | MIT | Reference only |

## Already in the app (unchanged this pass)

`@noble/curves`, `@noble/hashes`, `@noble/ciphers` (MIT) for the relay packet and encryption. Full
dependency credits: `docs/CREDITS.md`.

## Rules

1. Permissive licences only (MIT, Apache-2.0, BSD) without legal review.
2. GPL, AGPL, Polyform, or branding-restricted code: legal review before any use, even server-side.
3. Model weights and datasets: their own licence and data card, checked separately.
4. No cloud AI provider receives user text or audio.
