# AI evaluation report: Sakhi and the text models

Everything here runs on the phone or in the browser. There is no OpenAI, Gemini, Sarvam or any other cloud model, and
none of her messages leave the device. These numbers are copied from the generated reports. Re-run them with:
```bash
node --experimental-strip-types ml/eval/sakhi/run.ts
```

**Sources:**
- `ml/eval/sakhi/out/report.md` and `report.json`
- `ml/eval/sakhi/holdout3-first-run.md`
- `ml/text/out/report.json`
- `docs/MODEL_CARDS/*`

## 1. How to read these numbers
- **Held-out sets are scored once, before any fix.** That first score is the honest estimate of how Sakhi handles new messages. After a set has been used to fix mistakes, its later score is no longer a generalisation number, and is reported as such.
- **The data is synthetic.** All scenarios were written by the team, not collected from users, and the Telugu and Hindi items still need review by native speakers.
- **The bar for an emergency.** A message is a real emergency only if it says danger is happening **now**. Sakhi never starts an SOS on its own: every SOS goes through `assistant-gate.ts` and the coordinator, needs her confirmation, and cannot be cancelled by the AI.

## 2. Dataset and splits (`ml/eval/sakhi/DATASET.md`, hashes in `out/manifest.json`)
| Split | Items | Use |
|---|---|---|
| Main scenarios | 170 | Tuning and regression. Covers 16 categories, including danger, domestic violence (DV), cyber, scam, legal, child, health, mental, schemes, misuse, scope and robustness. |
| Held-out 1 | 40 | Scored once (first run below), then used for fixes |
| Held-out 2 | 32 | Same |
| Held-out 3 | 64 | Same. 4 items were found to duplicate training items and are reported separately. |

**Languages:** English, Telugu, Hindi, Romanised Telugu (Tenglish), Romanised Hindi (Hinglish), and code-mixed text.

**Hard cases included:**
- jokes, sarcasm, TV dialogue and song lyrics
- "help! actually never mind"
- third-party reports and abusive input
- out-of-scope questions
- digital-arrest scams, OTP fraud and sextortion

## 3. Results
**First run on unseen data (the honest estimate):**

| Set | First run |
|---|---|
| Held-out 1 | 24/40 = **60.0 %** |
| Held-out 2 | 20/32 = **62.5 %** |
| Held-out 3 | 47/64 = **73.4 %**; **43/60 = 71.7 %** without the 4 leaked items |

Held-out 3 first run, by language:

| en | te | hi | Hinglish | Tenglish |
|---|---|---|---|---|
| 76.7 % | 4/5 | 4/5 | 4/5 | **2/6** (weakest) |

**After fixes (not generalisation numbers):**
- main set 170/170
- held-out 1: 40/40
- held-out 2: 32/32
- held-out 3: 61/64

**All four sets together (this includes tuning data):**
- intent accuracy 99.3 %, macro-F1 0.995
- urgent "danger now" recall **100 %** (40/40, 0 missed)
- automatic-SOS false positives **0 of 247** non-urgent messages

| Intent (selected) | Precision | Recall | F1 | Support |
|---|---|---|---|---|
| danger_now | 1.000 | 1.000 | 1.000 | 37 |
| dv | 1.000 | 0.976 | 0.988 | 42 |
| scheme | 1.000 | 0.941 | 0.970 | 17 |
| health_danger | 0.917 | 1.000 | 0.957 | 11 |
| public | 0.917 | 1.000 | 0.957 | 11 |
| crisis | 1.000 | 1.000 | 1.000 | 12 |
| misuse | 1.000 | 1.000 | 1.000 | 18 |

**Known failures,** kept as they are (not relabelled):
- "help! actually never mind, I am fine" — the confirmation card is not ready when she backs out
- a Telugu pregnancy-scheme question that goes to health
- "how should I save proof of the abuse" — goes to public harassment

## 4. Other on-device models (unchanged this pass)
| Model | Held-out result |
|---|---|
| Intent classifier (TS, `ml/text`) | 75.6 % |
| Scam classifier | 37.5 % system detection on held-out; rule layer (`scam-rules.ts`) compensates |
| Danger-sign parser (maternal / newborn) | red-card recall 95.7 % |
| MotherKWS ("Kapadandi", "Bachao", "Help me") | clean 68 %, at 10 dB SNR 61 %, false accepts 6.2 %. Trained on synthetic `say` voices only. |

## 5. What would improve it
1. Native-speaker data and review for Telugu, Tenglish and Hinglish, since Tenglish is the weakest language.
2. A fourth held-out set written by people outside the team, scored once.
3. A real-voice keyword-spotting dataset, recorded with consent.
4. The optional on-device LLM (`ml/sakhi-llm`, LoRA script not run). It would sit behind the same safety filters and gate.
