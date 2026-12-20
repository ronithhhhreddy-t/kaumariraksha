# Sakhi speech and Telugu help-word accuracy

**Every number here comes from synthetic speech: the macOS voice "Geeta" (te_IN), mixed with white noise. None of it
is real-world accuracy.** No real speakers were recorded. The decision rules were tuned on the same 20 emergency
phrases, so the emergency numbers are optimistic. Only the 20 held-out normal sentences (`normal_heldout`, written
after tuning) were not used for tuning.

Dataset: `ml/eval/telugu-kws/dataset.json`. It holds 20 emergency phrases, 30 normal sentences used for tuning and
20 held-out normal sentences. Each phrase was spoken three ways: clean at rate 175, SNR 15 dB at rate 150, and SNR
10 dB at rate 210. That is 60 emergency clips, 90 tuning clips and 60 held-out clips.

Run it with:
- `python ml/eval/telugu-kws/decode.py <model> <grammar.json> first-run`
- `ml/eval/telugu-kws/score.ts`

## Before the fix (first run)

| Recogniser | Emergency found | False SOS, tuning | False SOS, held-out |
|---|---|---|---|
| Free-form | 17/60 | 0/90 | 0/60 |
| Grammar | 29/60 | 2/90 | 2/60 |

## After the fix (rule changes + paired check, the app's setting)

| Recogniser | Emergency found | Clean | SNR 15 dB | SNR 10 dB | False SOS, tuning | False SOS, held-out | Speed (RTF, Mac) |
|---|---|---|---|---|---|---|---|
| Free-form | 21/60 | 15/20 | 3/20 | 3/20 | 0/90 | 0/60 | 0.043 |
| Grammar | 30/60 | 19/20 | — | — | 5/90 | 2/60 | 0.005 |
| **Paired (app)** | **25/60** | **18/20 (90 %)** | **4/20** | **3/20** | **0/90** | **1/60** | both |

## Against the targets

| Target | Result |
|---|---|
| At least 85 % on 20 attempts | PARTIAL: 18/20 on clean synthetic speech only; real voices NOT TESTED |
| At most 1 false trigger per hour | NOT TESTED: needs an hour of real background audio on the phone |
| Works in noise | FAIL: at 10–15 dB white noise the model mostly hears nothing (a real limitation of this small model) |
| Latency | PASS on the Mac (RTF 0.005–0.043); phone latency NOT TESTED |

## Remaining errors

- **Missed (clean):**
  - "హెల్ప్ హెల్ప్": free-form heard "ఖేల్".
  - "సఖి హెల్ప్": grammar heard "సఖీ".
- **False SOS:** "హోంవర్క్ లో సహాయం చేయి" at SNR 10 dB.

## Sakhi listening

States: IDLE → LISTENING → SPEECH_DETECTED → PROCESSING → RESPONDING → IDLE. Talking over Sakhi moves to INTERRUPTED;
any failure moves to ERROR. The reducer is `packages/core/src/listen-state.ts`.

| Check | Result |
|---|---|
| Unit tests for these states, including "never answers while she is still speaking" | PASS (6 tests) |
| The app waits longer before deciding Telugu / Hindi speech has ended | 1.8 s instead of 1.4 s. Effect NOT TESTED on real speakers |
