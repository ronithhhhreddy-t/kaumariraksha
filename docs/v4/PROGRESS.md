# v4 progress (25 Nov 2026)

Decision from the team: **Sakhi is our own AI, fully on the device — no Sarvam or any other AI API.** This replaces
§5 / §7 of the v4 prompt (cloud Sakhi, Sarvam phone line). Supabase stays the optional backend.

## Done
- **Sakhi brain v4** (`packages/core/src/sakhi/`): language + script detection and transliteration, multilingual
  concept lexicon with fuzzy matching, urgency rules, safety filters, hybrid cited search over an expanded library
  (laws + process + cyber + mental health + child safety + app help, te / hi lines), 17-tool registry, dialogue
  (danger check, crisis, scheme questions, safety plan, confirmations), phrasebook in en / te / hi.
- **Coordinator gate** `agent/assistant-gate.ts` + new trigger sources `assistant` (countdown) and
  `assistant-confirmed`; tests prove Sakhi can't start an SOS without her or the rules, and can't cancel one.
- **Intent model retrained** with 6 new classes and lexicon features (held-out 48.8 % → 75.6 %).
- **Scenario suite** 170 + 2 held-out sets (40 + 32), honest first-run scores recorded.
- **iPhone**: new Sakhi tab (talk with on-device dictation, replies read aloud in te / hi / en, SOS card, one
  action with confirm, citations, helplines, quick replies, quick exit, voice picker, privacy settings);
  native `Dictation.swift`; vault / complaint / map accept hand-offs from Sakhi.
- **Web**: Sakhi page runs the same brain in the browser (Web Speech for voice).
- **Fixes**: MapLibre glyph 404s (label font), MapLibre log noise, repeated SOS sheet presentation, SOS sheet buttons moving under the finger as the timeline grew (controls now sit above it).
- **Env samples** for mobile, web, admin and server; backend config module for the app.

## Not done yet (next)
- Supabase project link, new migrations (§8.2), RLS tests, realtime — needs the project and its region confirmed.
- Auth / onboarding v4, permissions centre, help centre, coach marks (§3.1, §3.3).
- Android build; admin AI-operations pages (§9); design v4 palette (§10) — waits for the palette pick.
- Human review of te / hi lines and legal / clinical summaries; real voice recordings for critical prompts.
