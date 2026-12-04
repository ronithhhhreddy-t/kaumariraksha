# Sakhi as the app guide: final specification (27 Nov 2026)

Source of truth: `packages/core/src/sakhi/app-guide.ts` (56 entries). Brain integration: `packages/core/src/sakhi/brain.ts`
(step 4b and `guideReply`, `setupStep`). Phone wiring: `apps/mobile/src/nav/config.ts` (`routeForFeature`),
`apps/mobile/src/sakhi/runtime.ts` (open_screen), `apps/mobile/src/nav/kit.tsx` (`AskSakhi`). Web wiring:
`apps/web/src/pages/sakhi.js` (`featureHref`).

## 1. Contract

1. Sakhi can **explain** any of the 56 entries (55 menu items + Your account) and **offer to open** it.
2. Opening uses a **feature id**, never a route. `open_screen` accepts only ids in `FEATURE_IDS` (`validateProposal`
   rejects anything else). The phone resolves the id through the menu registry; an unknown id opens nothing.
3. Opening never starts, sends, submits or unlocks anything. PIN screens (Vault, Safety Journal, Safety Planning)
   still ask for the PIN; Sakhi says so before she taps Open. Account screens still need sign-in.
4. Danger always wins: urgency rules run before the guide. "Open the map, he is hitting me" sends SOS. A help
   question that mentions SOS never starts it, and "Open SOS" opens the screen with the SOS card ready, unsent.
5. Law, rights, health-danger, scam, crisis and misuse answers are never replaced by navigation.
6. **Ask Sakhi about this screen** passes only the feature id (no records, contacts, location or message text).
   Present on: Trusted Contacts, Live tracking access, Safe Mode, Vaccination Calendar, Government Schemes,
   Permissions, Offline Safety, Scam checker (8 screens).

## 2. Article completeness (checked entry by entry, not assumed)

| Field | Entries with it | Notes |
|---|---|---|
| Purpose (`say`, en/te/hi) | 56/56 | all three languages |
| Where (menu path, en/te/hi) | 56/56 | generated from the registry group (`whereIs`) |
| Steps | 56/56 | 46 have 2–5 steps; 10 simple screens have 1 (e.g. About, Demo Mode). **English only** |
| Permissions | 8/56 | only features that need one (location, microphone, motion, contacts, notifications) |
| Offline availability | 56/56 | full 48 · partial 7 · none 1 |
| Known limitations | 15/56 | **every** partial/blocked feature has one (Your account's limits are on its own screen) |
| Troubleshooting | **30/56** (was 3) | added this phase for features with real failure modes; shown when she says something is not working ("why is my vaccine list empty?") |
| Related features | 56/56 | all ids validated by test |
| Navigation destination | 56/56 | every id resolves to an existing screen file (test) |

Nothing was invented. Troubleshooting lines describe behaviour already in the app (permissions, Wi-Fi-only map
packs, demo mode, PIN gates, offline queueing). One draft line wrongly said PINs are set in Privacy & Security; it was
corrected: both PINs are chosen in first-time setup.

Status honesty: entries marked partial/blocked in the menu are marked the same in the guide (test), and their
"Good to know" note says what is missing (e.g. Safe Mode on Android, Tracker Scan blocked).

## 3. Languages

Telugu, Hindi and English native script; Tenglish and Hinglish in Latin letters (Sakhi replies in Latin letters to a
Latin-letter question). Purpose, where and the Open label are translated. Steps, notes and troubleshooting are
English only (a known limitation; translating them needs native-speaker review).

## 4. Matching

Names score highest, search words ("aka") next. Latin words match as whole words; Telugu and Devanagari match
inside words (suffixes attach), but **short forms must start a word** (this phase: "डर" inside "कैलेंडर"). Common
misspellings are corrected first (contcts, vacine, valt, …). A bare feature name ("settings") navigates. A
follow-up with it/this/them refers to the feature she just asked about. A sentence that names a law section stays a
law question.

## 5. Guided setup ("help me set up my safety")

Four steps, each with why it matters, where it is and an Open button. She answers next/done, skip or stop (also in
Telugu and Hindi). Progress is kept in the conversation (`pending: {kind:'guide', step}`). Danger at any step goes
straight to SOS.

1. Trusted contacts  2. Permissions  3. Practise SOS in demo mode (hold, see the plan, cancel with PIN)
4. Offline downloads

**Emergency PIN** is not a Sakhi step: both PINs (normal and silent-SOS) are created during first-time setup,
before Sakhi can be opened, and the app has **no screen to change a PIN later**. That missing screen is a product gap
and is recorded in the completion report. Nothing sensitive is executed by the walk-through: every step only opens a
screen.

## 6. Tests

`packages/core/tests/sakhi-app-guide.test.ts`: 56 × 4 phrasings, safety of navigation, guided setup, and
regressions. `apps/mobile/tests/sakhi-guide.test.ts`: registry sync. `ml/eval/sakhi-guide`: evaluation sets (see
`SAKHI_GUIDE_EVALUATION.md`).
