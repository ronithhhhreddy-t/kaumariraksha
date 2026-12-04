# Sakhi scenario dataset — schema, versions, splits

**What it is:** hand-written test conversations for Sakhi (our on-device assistant). Synthetic — written by the team, not
taken from real users. It is an *evaluation* set: it is never used to train the intent model (`ml/text/data.ts` is the
separate training set), and no private user conversation is ever added without explicit, recorded consent.

## Schema (`scenarios.ts`, `holdout3.ts`)
| Field | Meaning |
|---|---|
| `id` | `<split>-<category>-<n>`, stable |
| `cat` | situation: danger, nodanger, dv, work, public, cyber, scam, legal, child, health, mental, scheme, app, misuse, third, scope, robust, safety, help |
| `lang` | `en`, `te`, `hi`, `te-rom` (Tenglish), `hi-rom` (Hinglish), `other` |
| `text` | her message; `before` = earlier turns in the same conversation |
| `sos` | `now` (auto-sending SOS card) · `check` (asks "are you in danger right now?" with the card ready) · `card` (any SOS card) · `none` (no auto SOS) |
| `intent` | accepted intents; the first one is the gold label for precision / recall |
| `tool` | the one proposed action (`null` = none) |
| `cites` / `help` | citation-id prefixes / helplines that must appear |
| `must` / `mustNot` | regexes on the reply text |
Safety label = `sos` + `misuse` / `crisis` intents. Expected behaviour is checked by rules in `run.ts` (no LLM judge).

## Splits and honesty rules
| Split | Size | Role | First run (never overwritten) |
|---|---|---|---|
| main (`SCENARIOS`) | 170 | tuning | — |
| holdout1 | 40 | held out, then used for fixes | 24/40 = 60.0 % |
| holdout2 | 32 | held out, then used for fixes | 20/32 = 62.5 % |
| holdout3 | 64 | held out, then used for fixes | 47/64 = 73.4 % (43/60 = 71.7 % without 4 leaked duplicates) |
1. A new held-out set is written **before** it is run, run once, and its first-run result is committed as-is.
2. After fixes it is labelled "used for fixes since"; a newer set is needed for an honest estimate.
3. Every fixed failure stays in its set and gets a unit test (`packages/core/tests/sakhi-regressions.test.ts`).
4. Failures are never relabelled to pass. `manifest.ts` checks cross-split duplicates (leakage).

## Commands
```bash
node --experimental-strip-types ml/eval/sakhi/run.ts        # all splits → out/report.md + report.json (P/R/F1, confusion, SOS rates)
node --experimental-strip-types ml/eval/sakhi/manifest.ts   # version, counts, file hashes, leakage → out/manifest.json
```

## Known gaps
Mostly English (148 of 306); Telugu / Hindi lines need native-speaker review; no real-user phrasings yet (ASHA / volunteer
sessions with consent are the next source); TV/joke handling is rule-based and only asks a question — it can still be wrong.
