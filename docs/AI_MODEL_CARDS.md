# AI model cards — index and v4 results

All AI runs on the device (iPhone) or in the browser. No external AI API of any kind; nothing she says is uploaded.
Detailed cards: `docs/MODEL_CARDS/{sakhi,text-models,kws,sound}.md`; data cards: `docs/DATA_CARDS/`.

## Sakhi brain v4.1 (rules + concept lexicon + retrieval + intent model + safety filters)
| Set | First run (honest estimate) | After fixes (not an estimate) |
|---|---|---|
| Held-out 1 (40) | 60.0 % | 40/40 |
| Held-out 2 (32) | 62.5 % | 32/32 |
| Held-out 3 (64, new) | 73.4 % — **71.7 % (43/60) without 4 leaked duplicates** | 61/64 |
| Main (170, tuning) | — | 170/170 |
All four sets together (includes tuning data): urgent "danger now" recall 100 % (40/40), automatic-SOS false
positives 0/247, intent accuracy 99.3 %, macro-F1 0.995 — these are **not** generalisation numbers.
Held-out 3 first run by language: en 76.7 %, te 4/5, hi 4/5, Hinglish 4/5, **Tenglish 2/6** (weakest).
Remaining known failures (kept, not relabelled): "help! actually never mind, I am fine" (asks without the card ready),
a Telugu scheme question routed to health, "how should I save proof of the abuse" routed to public harassment.
Dataset: `ml/eval/sakhi/DATASET.md` (schema, splits, honesty rules), `out/manifest.json` (hashes, leakage).
Limits: synthetic scenarios written by the team; Telugu/Hindi need native review; legal = needs lawyer review;
health = MCP-card danger signs only, never a diagnosis.

## Sound pipeline v1.0 (new) — `packages/core/src/sound.ts`
Seven stages: detection → honest category ("possible scream", "gunshot-like acoustic event"…) → media context (OS flag
that another app is playing audio, speaker-like spectrum, repeating pattern, laughter, transcript words) → fusion →
confidence → tier (ignore / "Are you okay?" / countdown) → coordinator. Media context caps the result at a check-in;
a high score alone never skips the countdown; an unanswered check-in becomes the countdown.
**Evaluation is on simulated classifier outputs (logic check, not audio)** — `ml/sound/out/report.md`, held-out seeds:
| | v4 pipeline | v3 fusion only |
|---|---|---|
| distress → any alert | 97.4 % | 74.9 % |
| distress → countdown | 62.5 % | 62.4 % |
| countdown precision | 95.2 % | 72.0 % |
| non-distress → false countdown | 2.1 % | 16.2 % |
| simulated noisy evening (98 events) | 2 countdowns + 14 check-ins | 9 countdowns |
First run before the one tuning change: `ml/sound/first-run.md` (countdown sensitivity was 12.5 %).
Real-audio evaluation needs licensed data — `ml/sound/DATASET_PLAN.md` (not downloaded).

## Unchanged in this pass
Scam classifier (held-out system detection 37.5 % — rules compensate), danger-sign parser (red-card recall 95.7 %),
intent model (held-out 75.6 %), MotherKWS (clean 68 %, 10 dB 61 %, false accepts 6.2 %; synthetic voices only).
