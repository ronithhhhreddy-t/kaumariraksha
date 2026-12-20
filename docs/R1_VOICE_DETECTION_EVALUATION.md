# R1.2 — Voice Detection Evaluation Report

- **Script:** `ml/eval/voice-sos/eval.ts`
- **Output artifact:** `ml/eval/voice-sos/out/latest.json`
- **Engine evaluated:** Offline Unicode/alias/fuzzy phrase matcher (`packages/core/src/voice-sos.ts`, `phrase-matcher-v1`)
- **Host:** Node v22.23.5 (macOS arm64)

## Results (Transcript Pipeline — Separate from Live Mic Trials)

| Metric | Target | Measured | Result |
|---|---:|---:|---|
| Positive trials detected | ≥ 85% | **23 / 24 (95.8%)** | PASS |
| Telugu (`te`) | ≥ 85% | **10 / 10 (100%)** | PASS |
| Hindi (`hi`) | ≥ 85% | **9 / 10 (90%)** | PASS |
| English (`en`) | ≥ 85% | **4 / 4 (100%)** | PASS |
| False triggers (1 hr equiv.) | ≤ 1 / hr | **0 / 15 (0 / hr)** | PASS |
| Median match latency | < 50 ms | **0.02 ms** | PASS |
| P95 match latency | < 100 ms | **0.587 ms** | PASS |

## Bug Caught & Fixed During Evaluation
- Initial run returned **3 false triggers** on English sentences (`n09`, `n10`, `n12`) because `normaliseAscii('సఖి సహాయ')` produced `""`, causing `ascii.includes("")` to return `true`.
- Fixed by guarding `alAscii.length >= 4` in `packages/core/src/voice-sos.ts`. False triggers dropped from **3/15 → 0/15**.

## Hardware Limitation Notice
> Physical-microphone live-speaker trials (quiet room, background talk, TV, music, outdoor noise, whispered speech across Telugu/Hindi speakers on OnePlus Nord 5) are **PENDING** and are NOT fabricated in this report.
