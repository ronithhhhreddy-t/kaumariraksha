# Scam detection: final evaluation (27 Nov 2026)

```bash
node --experimental-strip-types ml/eval/scam/run.ts
```

```bash
npx vitest run packages/core/tests/scam-explain.test.ts
```

## 1. Test set

`ml/eval/scam/set.ts`: **66 hand-written messages**, written for this evaluation and not taken from the training
templates (`ml/text/data.ts`). It was written before the first run, and `out/first-run.json` keeps that result. 46 are
fraud attempts across 12 categories (digital arrest 5, OTP theft 4, KYC/bank 4, UPI fraud 4, lottery 4, job 4,
loan 3, courier 4, investment 3, sextortion 3, impersonation 4, remote access 4). 20 are legitimate messages: real
bank OTP and debit alerts, delivery, school, family, and a helpline fact. Languages: English 36, Hindi 7, Telugu 6,
Hinglish 10, Tenglish 7.

**Positive = "the app warns".** Strict: verdict *scam* or *likely*. Any warning: also *careful* ("Be careful").

## 2. Results (first run = current run; the classifier and rules were not changed after it)

| System | TP | FP | TN | FN | Precision | Recall | F1 |
|---|---|---|---|---|---|---|---|
| Trained classifier alone (p ≥ 0.5, label ≠ safe) | 30 | 1 | 19 | 16 | 0.968 | 0.652 | 0.779 |
| Red-flag rules alone | 28 | 0 | 20 | 18 | 1.000 | 0.609 | 0.757 |
| **Full app pipeline, strict** | 39 | 1 | 19 | 7 | **0.975** | **0.848** | **0.907** |
| **Full app pipeline, any warning** | 46 | 8 | 12 | 0 | 0.852 | **1.000** | 0.920 |

Every fraud message in every category received at least a "Be careful" warning (recall 1.0 for any warning).

By language (correct warn/no-warn): English 30/36 · Hindi 7/7 · Telugu 6/6 · Hinglish 9/10 · Tenglish 6/7.

## 3. Explanations

- Every highlighted phrase sits exactly at its position in the pasted text (0 position errors in 66 messages).
- Every red-flag word is highlighted, and every flag has a reason in English, Telugu and Hindi (0 problems).
- Expected-phrase misses (4): "scan QR" (the rule lists "scan qr", but the message said "scan this QR"); "update"
  in a courier message; "leaked" (the rule lists "leak"); "urgent" (the rule lists "urgent", but the message said
  "urgently"). The verdict was still correct in all four.
- Since 27 Nov the verdict title and advice are also shown in Telugu and Hindi (`SCAM_TEXT_L`; a test fails if any
  title or advice line lacks a translation). Earlier only the flags were translated.
- The app shows **High / Medium / Low confidence** and "model + red-flag rules" or "red-flag rules". The raw model
  probability is not shown (it was shown before this phase).
- Whole-word matching (new): "shopping", "won't" and "linked" no longer raise flags (regression test).

## 4. Known weaknesses (reported, not tuned against this set)

1. **Over-warning on safe messages: 8 of 20 got "Be careful".** Causes: a real bank OTP message ("OTP"),
   "link", "Police helpline 112", "parcel … payment", "Pay the school fee", and two Hindi/Telugu family messages
   where the model guessed a scam type at 0.25–0.44 confidence. One "Congratulations on your new job!" was
   *likely* (model: lottery 0.55). This is the cost of the design rule "the rules can raise a verdict, never lower
   it". A fix (for example, low-confidence model labels with no rule flags → no warning) must be measured on a
   **new** validation set first. Changing it against this set would make these numbers meaningless.
2. Romanised Hindi and Telugu money words ("paise bhejo", "pampandi" in Latin letters) and "abhi" (now) are not in
   the rule lists; the model and other flags still caught those messages.
3. The classifier is a small linear model trained on template data. Real-world SMS distributions will differ.
   Re-evaluate on de-identified real messages before any public claim.
