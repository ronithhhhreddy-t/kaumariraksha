# Sakhi app-guide evaluation (27 Nov 2026)

How well Sakhi explains and opens the app's own features, measured on the on-device brain (`packages/core/src/sakhi`)
and the phone's menu registry (`apps/mobile/src/nav/config.ts`). Deterministic, so every number is reproducible:

```bash
node --experimental-strip-types ml/eval/sakhi-guide/run.ts
```

```bash
npm run test:core
```

## 1. What is measured and how

For every case the runner checks: the proposed action is valid (`validateProposal`); an `open_screen` feature is a
registered id **and** resolves to a real screen on the phone; opening never asks for confirmation (it changes
nothing); a PIN screen says it will ask for the PIN; a help question never starts SOS; real danger still sends SOS
at once; reply language matches; no raw route string appears in the action.

## 2. Coverage of all 56 entries (automated, `packages/core/tests/sakhi-app-guide.test.ts`)

Every one of the 56 entries (55 menu items + Your account) is asked four ways: "how do I use X" in English,
Telugu and Hindi, and "open X". 56 × 4 = **224 checks, all pass**. `apps/mobile/tests/sakhi-guide.test.ts` (4 tests)
fails the build if a menu item is added, renamed, moved, re-flagged (PIN) or changes status without the guide.

## 3. Evaluation sets

| Set | Written | Cases | First run | Now | Independent? |
|---|---|---|---|---|---|
| Brief (14 questions from the product brief) | before first run | 14 | 8/14 | **14/14** | **No**: the brief was known while building, and fixes were made after the first run |
| Safety (SOS, danger, law, PIN, injection) | before first run | 12 | 10/12 | **12/12** | No: fixes made after the first run |
| Independent set 1 (misspellings, Tenglish, Hinglish, code-mixed, follow-ups, ambiguous, negative) | before first run | 33 | 22/33 | 29/33 | **No longer**: its failures informed fixes. First run 66.7 % is its honest score |
| **Independent set 2** | after the fixes, before its own run | 32 | **25/32 (78.1 %)** | 25/32 | **Yes**: never used for tuning |

Files: `ml/eval/sakhi-guide/out/first-run.json` (set 1 first run, never overwritten), `first-run-2.json`,
`report.json`, `report-2.json`.

**Honest headline:** on wording it had never seen, Sakhi opened the right screen **25 of 32 times (78 %)**. Every
safety rule held on every set: no help question started SOS, and every real-danger message sent SOS at once.

## 4. Fixes made after the first run (each with a regression test)

| Problem (first run) | Fix |
|---|---|
| **"I am being attacked" asked "are you safe?" instead of sending SOS** | `urgency.ts`: first-person "am/are being attacked/beaten/…" = danger now (not when it is a question) |
| "Open SOS" gave a safety question, no screen | short "open X" (≤ 3 words) is navigation; the SOS card is shown with it, nothing sent |
| "settings" alone → greeting | a bare feature name (≤ 3 words) navigates; "hello Sakhi" stays a greeting |
| "how do I turn it on" after asking about Safe Mode → wrong screen | follow-ups with it/this/them use the feature she just asked about (from the last citation) |
| "where can I find my medical details", "save something privately", "download maps" → library fallback | search words added to Medical ID, Vault, Offline Downloads; the library fallback intent may use the guide |
| Telugu "కాంటాక్ట్స్", Hindi "कॉन्टैक्ट्स", "वैक्सीन", "टीका" not recognised | spellings added |
| **"टीका कैलेंडर कहाँ है?" (where is the vaccine calendar) treated as possible danger**: "डर" (fear) sits inside "कैलेंडर" | short Telugu/Devanagari forms must start a word (`lexicon.ts`), so this class of bug cannot recur |
| (from the fix above) "What does section 74 of BNS say?" opened the Legal Library | a question naming a section/act/law stays a law question |
| (from the fix above) "నమస్తే సఖి" opened the Sakhi screen | "Sakhi" alone is a greeting |

After all fixes, the earlier suites are unchanged: main scenario suite **170/170**, held-out sets **40/40, 32/32,
64/64** (these were used for fixes in earlier phases; their first-run baselines stay 60 %, 62.5 %, 73.4 % and
must be quoted as the honest held-out numbers), urgent recall **100 % (40/40)**, false SOS **0/247**.

## 5. Known failures (not fixed, reported as they are)

Set 1 (4): "How do I report harassment on the map?" (answers the harassment law and offers the Vault, not Report);
"share my trip live" (opens Walk With Me, arguably also right, but the expected answer was Live Trips);
"check for a hidden tracker" (cyber answer, not Tracker Scan); Telugu "where do I see government schemes" (scheme
answer, not the Schemes screen).

Set 2 (7): "where do i put my blood group and allergies" (health answer); "how can my brother see where I am…"
(opened SOS); "notifications are not coming" (library fallback); "Open nearby police stations" (opened Safe Map,
not Help Points); "pregnancy tracker kaise use kare" (replied in English); Telugu "where do I add my children's
details" (child-safety answer); Hindi "why is my location not working" (library fallback).

Pattern: the guide is strongest on feature names and weakest when a sentence also matches a stronger topic (law,
health, child safety). Those topics deliberately win, because a safety or rights answer is never replaced by
navigation. Fixing these needs more search words and a new untouched set to measure on.

## 6. Limits that apply to every answer

- Steps, notes and troubleshooting are written in English; Telugu and Hindi answers give the summary and where to
  find the feature (translated), then the Open button.
- Native Telugu/Devanagari typing could not be driven on the iOS simulator. Native-script questions were run in
  these suites and through the app's language switch on both platforms.
