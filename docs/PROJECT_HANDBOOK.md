# MOTHER:001 / Kaumari Raksha — Complete Project Handbook

**Version:** 4.0 (in progress) · **Date:** 25 November 2026 · **Repo:** `MOTHER001/` (private GitHub `<owner>/kaumariraksha`, branch `main`)

This handbook describes everything in the project: what it is, every app and screen, the shared logic, the AI,
the data, the backend, the tests, how to run it, what is finished, what is not, and the rules any developer or
AI agent must follow when continuing the work. Hand this file to an agent as its starting context.

---

## Table of contents
1. What the product is
2. Non-negotiable rules for anyone working on it
3. Repository map
4. Toolchain and how to run everything
5. Shared core (`packages/core`)
6. The SOS system (coordinator, planner, triggers, demo mode)
7. Sakhi — our own on-device AI (v4)
8. Other on-device AI (scam, danger signs, keyword spotting, sound fusion)
9. iPhone app (`apps/mobile`) — every screen
10. Apple Watch app
11. Web app (`apps/web`) — every page
12. Admin portal (`apps/admin`)
13. Backend (`server/supabase`) and environment files
14. Data packs and their verification status
15. Security and privacy
16. Design system
17. Tests and evaluation results
18. Known limitations
19. What is done vs. what is left (roadmap for the next agent)
20. Recent changes (25 Nov 2026)
21. Gotchas and troubleshooting
22. Document index and credits

---

## 1. What the product is

**MOTHER:001** (hackathon name **Kaumari Raksha**) is a women's-safety, maternal-care and welfare companion for
India. Pillars: **Protect · Locate · Nurture · Empower**. Pilot: Visakhapatnam and the Araku / Ananthagiri ghat
roads (Andhra Pradesh). Languages: **Telugu, Hindi, English** (plus romanised "Tenglish" / "Hinglish" in Sakhi).

It is built for the worst moment: no signal, low battery, a locked phone, an abuser in the room, Telugu as the
only language. So: SOS works offline (SMS), disguises hide the app, a duress PIN fakes a cancel, and the AI runs
entirely on the device.

**Hackathon:** Phase-2 hackathon, theme "AI for
Bharat". 48-hour on-site round 18–20 Dec 2026; P0 items must be demo-ready by **15 Dec 2026**.

**Team:** HWA26-LD9B (names withheld for blind evaluation).

**Key product decision (25 Nov 2026):** Sakhi, the AI helper, is **fully our own AI with no external API of any
kind** (no Sarvam, no OpenAI, no cloud LLM). This overrides the v4 master prompt's cloud-AI plan. Supabase remains
the optional backend for accounts, incidents and tracking.

---

## 2. Non-negotiable rules for anyone working on it

1. **Demo mode is ON by default.** 112, 108, 181, 1098, 1930, 14416, 15100 and real contacts are **never** dialled
   or messaged in demo mode or tests. `agent.routeNumber()` swaps them for the test number or simulates.
2. **Only the coordinator decides an SOS.** `packages/core/src/agent/coordinator.ts` is the single state machine
   that starts, escalates or ends an SOS. Sensors, models and Sakhi only produce signals/proposals. The reducer
   rejects every event from origin `llm` except `LLM_TEXT`. Sakhi reaches the coordinator only through
   `agent/assistant-gate.ts`. There is **no cancel tool** for the AI.
3. **No secrets in any client.** Only the Supabase URL and the publishable key may appear in app/web/admin code.
   Server secrets live in `server/supabase/.env.local` (gitignored) and Supabase secrets.
4. **Don't remove or break existing features.** Keep all 166 core tests green (`npm run test:core`).
5. **Sakhi never invents facts.** Laws, schemes, helplines and health lines come only from the on-device library
   with a citation; nothing found → "I'm not sure" + 181 / 15100. Any phone number that is not a verified
   helpline (or her own contact) is removed by the output check.
6. **Medical = MCP-card danger signs only, never a diagnosis.** Legal = summaries flagged "needs lawyer review".
7. **Everything she says stays on the phone.** No analytics SDKs, no ad SDKs, no server-side AI.
8. **Explainable code.** Every file starts with a comment explaining what it does and why.
9. **Honest numbers.** Report held-out evaluation scores from their first run, not after tuning.
10. **Keep the look** (§16): Apple-like motion, critically damped springs, gradient hero cards, tick bars, dials.

---

## 3. Repository map

```
MOTHER001/
├─ apps/
│  ├─ mobile/            iPhone app: Expo SDK 58, React Native 0.88, Expo Router (native tabs), TypeScript
│  │  ├─ app/            screens (file-based routes) — §9
│  │  ├─ src/            ui kit, theme, encrypted store, SOS engine, Safe Mode, platform, sakhi runtime
│  │  ├─ modules/mother-native/   local Expo module in Swift: WatchConnectivity, Safe Mode listener
│  │  │                  (SoundAnalysis + MotherKWS + Speech), Dictation (talk to Sakhi), PBKDF2
│  │  ├─ targets/watch/  SwiftUI Apple Watch app (+ WatchCore), targets/watch-widget (complications)
│  │  ├─ plugins/        config plugin: disables Xcode user-script sandbox (CocoaPods resources fix)
│  │  ├─ assets/         icon, splash, decoy icons, music for the Raaga disguise, pre-recorded voice prompts
│  │  ├─ app.config.ts   Expo config (permissions text, plugins, env → extra)
│  │  └─ .env.example    app env sample (§13)
│  ├─ web/               Vite PWA, 46 routes, vanilla JS + core (§11)
│  └─ admin/             React + TypeScript + Vite admin portal (§12)
├─ packages/
│  ├─ core/              pure TypeScript shared by all apps: SOS agent, fusion, PINs, crypto, SMS, Sakhi,
│  │                     models + weights, data packs, i18n, content packs. tests/ (166 tests)
│  └─ ui-tokens/         colours, gradients, type, radii, springs (CSS, RN, generated Swift)
├─ ml/
│  ├─ text/              trains scam / danger-sign / intent models into packages/core/src/models/weights
│  ├─ kws/               keyword-spotting (Create ML) dataset + training (Swift scripts)
│  ├─ sakhi-llm/         dataset builder + LoRA script for an optional rewording model (not run)
│  └─ eval/sakhi/        Sakhi scenario suite (170 + 40 + 32 held-out) and runner
├─ server/
│  ├─ supabase/          migrations 0001–0003, RLS pgTAP test, Edge Functions sos + publish-pack, .env.example
│  └─ routing/           notes for a self-hosted OSRM safe-routing server (not connected)
├─ docs/                 architecture, limits, test report, model/data cards, run guides, this handbook
├─ scripts/run-sim.sh    one-command build + run on the iPhone + Watch simulators (`npm run sim`)
├─ research/             ARRC kit + PDF (third-party, no licence, gitignored — ideas only)
├─ legacy/, film/        older v1/v2 material and demo-film assets
└─ package.json          npm workspaces: packages/*, apps/*
```

---

## 4. Toolchain and how to run everything

**This Mac:** Node 22 at `~/.local/node/bin` (not on PATH by default), CocoaPods 1.16.2 as a user gem on Ruby 2.6
(`~/.gem/ruby/2.6.0/bin`), no Homebrew, Xcode 27.2. Always export first:

```bash
export PATH="$HOME/.local/node/bin:$HOME/.gem/ruby/2.6.0/bin:$PATH" LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
cd <repo> && npm install
```

| Task | Command |
|---|---|
| Core tests (166) | `npm run test:core` |
| All tests | `npm test` |
| Core typecheck | `npm run typecheck` |
| Mobile typecheck | `cd apps/mobile && npx tsc --noEmit -p .` |
| Web dev server | `npm run web` → http://127.0.0.1:5173 |
| Web build | `npm run web:build` |
| Admin dev server | `npm run admin` → http://127.0.0.1:5174 |
| iPhone + Watch simulators (one command) | `npm run sim` (`-- --rebuild` after native changes, `-- --onboarding` for a fresh start) |
| iPhone debug build with Metro | `cd apps/mobile && npx expo run:ios --device 5DC9F695-E0E1-4633-8B14-649E13AB9521` |
| Regenerate native project | `cd apps/mobile && npx expo prebuild -p ios --clean` (ios/ is generated and gitignored) |
| Retrain text models | `npm run train:text` (≈ 2 s) |
| Sakhi scenario suite | `node --experimental-strip-types ml/eval/sakhi/run.ts` → `ml/eval/sakhi/out/report.md` |
| Watch Swift tests | `npm run test:watch` |
| Content-pack signing key | `node --experimental-strip-types packages/core/scripts/make-pack-key.ts` |

**Simulators:** iPhone 18 Pro Max `5DC9F695-E0E1-4633-8B14-649E13AB9521` paired with Apple Watch Series 12 (46mm)
`ECA4CD6E-5A29-4224-8B43-F90D0A236873`. `open -a Simulator` fails on this Xcode; use the Xcode simulator panel.

**Demo data and launch arguments** (iPhone, demo mode only):
`xcrun simctl launch booted in.mother001.app -motherDemoSeed YES -motherOpen "/(tabs)/map" -motherTrigger hold`
— seeds a demo profile ("Sravani", contacts Amma / Ravi / Lakshmi), opens a route, or starts a demo SOS.
**Demo PINs:** `1234` = normal PIN, `9999` = SOS (duress) PIN.
Watch test hooks: `-motherWatchTest sos|silent|medical`, `-motherWatchCancelPin <pin> -motherWatchCancelAfter <s>`.

---

## 5. Shared core (`packages/core/src`)

Pure TypeScript, no platform APIs; the same code runs on the iPhone, the web and the admin portal. Swift ports on
the watch are checked against shared test vectors (`npm run vectors`).

| Module | What it does |
|---|---|
| `agent/types.ts` | Incident, events, effects, plan, trigger sources (manual vs automatic), environment |
| `agent/planner.ts` | Deterministic plan from the situation (network, signal, battery, platform): location interval, audio recording, backend, SMS / composer, call, BLE relay, compass, watch, voice — each with a reason; `routeNumber()` demo routing |
| `agent/coordinator.ts` | The SOS state machine: `createIncident`, `createCheckin`, `reduce(incident, event)` → `{incident, effects}`; countdown, check-ins, duress fake-cancel, ladder, retries, re-planning, resume after app kill |
| `agent/assistant-gate.ts` | **v4.** The only door from Sakhi to an SOS (§7.6) |
| `agent/tools.ts` | v3 assistant tool schemas (kept for compatibility) |
| `fusion.ts` | False-alarm filter: combines sound, keyword, motion, time of day, location → ignore / check-in / countdown |
| `pins.ts` | PIN rules, throttling, dual PIN (normal / SOS) |
| `crypto.ts` | AES-256-GCM, PBKDF2-SHA-256 (250k), PIN records, Ed25519 — byte-identical with WebCrypto and Swift |
| `sms.ts` | SOS SMS builder: first message fits one 160-char GSM-7 SMS; local-language follow-up |
| `ladder.ts` | Escalation ladder contact 1 → 2 → 3 → 112, every 2 min (20 s in fast demo), stopped by "I'm on it" |
| `arrival.ts` | Arrival timer / dead-man's switch |
| `reminders.ts` | Vaccine reminders (2 days before, on the day, overdue up to 15 days) |
| `safety-score.ts` | "Am I safe here?" score from reports, time, help points (mirrored in Swift) |
| `scam-rules.ts` | Explainable scam / digital-arrest red flags |
| `voice-match.ts` | Transliteration-tolerant fuzzy keyword matching (voice SOS, code word) |
| `geo.ts`, `spring.ts`, `text.ts` | geometry; Apple spring math; plate validation and sentiment cues |
| `content-pack.ts` | Signed content packs: manifest, hashes, Ed25519 signatures, downgrade protection |
| `models/` | Linear model runtime + int8 weights for scam, danger signs, intent; shared featurizer |
| `sakhi/` | **v4 Sakhi brain** (§7) |
| `data/` | Helplines, help points, schemes (+ extra state schemes), legal library, MCP danger signs, vaccines, demo reports |
| `i18n/` | Shared strings in en / te / hi (tested for completeness) |

---

## 6. The SOS system

### 6.1 Triggers
Manual (start immediately): hold the SOS button 3 s, silent button, Apple Watch, duress PIN, typed, drill,
danger sign, shortcut/Siri, widget, **assistant-confirmed** (she tapped "Send SOS now" in Sakhi).
Automatic (10-second cancellable countdown, PIN needed to cancel): voice keyword, code word, sound fusion,
shake, fall, arrival timer, missed check-in, **assistant** (Sakhi's urgency rules said "danger now").

### 6.2 Flow
```
trigger → createIncident → countdown (automatic) or active (manual)
        → buildPlan(env) → effects run by apps/mobile/src/sos/engine.ts (SMS composer, call, location,
          audio evidence, backend, watch, voice prompt) → TOOL_RESULT events → state saved after every step
        → escalation ladder until a contact says "I'm on it" → resolved / cancelled
```
**Duress:** entering the SOS PIN (9999) "cancels" on screen but the SOS continues silently.
**iOS limits:** no silent SMS or calls; the SMS composer needs one tap unless the optional server sends it.

### 6.3 Status sheet (`app/sos.tsx`)
Form sheet with the plan (each step's state and reason), escalation avatars, nearest staffed help (offline
compass), live timeline, "Can't speak? Yes/OK · No/need help", Cancel SOS (PIN), Medical SOS. Since 25 Nov the
controls are placed **above** the growing plan/timeline so they never move under her finger.

---

## 7. Sakhi — our own on-device AI (v4)

Code: `packages/core/src/sakhi/`. Used by the iPhone Sakhi tab and the web Sakhi page. No network, no API,
works in airplane mode; a turn takes ~1–10 ms.

### 7.1 Pipeline per message
| Step | File | Description |
|---|---|---|
| Language + script | `lang.ts` | Telugu / Devanagari / Latin by Unicode range; Tenglish / Hinglish by marker words; code-mix flag; other Indian scripts detected. Replies come back in the same script (Indic→Latin transliteration with Hindi schwa deletion and nukta letters); speech stays native script |
| Concepts | `lexicon.ts` | 85 concepts × ~1,400 surface forms (en, te, hi, romanised, misspellings) + fuzzy matching (edit distance 1 for 5+ letters, 2 for 9+). Fuzzy matches can route but **never** trigger danger-now |
| Urgency | `urgency.ts` | Runs first. `now` → SOS card at once; `possible` → "Are you in danger right now?" with the SOS card ready; code word → silent |
| Safety filters | `safety.ts` | self-harm → crisis flow (14416); misuse (tracking a woman, reading her phone, finding an address, fake cases, revenge, hacking) → refusal; child abuse / child marriage → 1098; prompt injection ignored; output check removes unverified numbers and "don't call for help"; voice ≤ 3 sentences; PII masking |
| Dialogue | `brain.ts` | pending danger check, crisis steps, scheme eligibility one question at a time (→ `data/schemes.js` rule engine), safety plan, "yes" confirms an action; session memory (pregnant, children) with consent |
| Intent | `brain.ts` + `models/` | high-precision concept rules, then the trained intent model (18 classes, char/word n-grams + concept tokens) |
| Knowledge (RAG) | `knowledge.ts`, `search.ts` | 105 cited chunks: 32 law, 4 process, 10 guides, 8 helplines, 12 app-help, 19 schemes, 20 MCP danger signs — each with en/te/hi plain-language lines. Hybrid search: BM25 (her words ×1, expansions ×0.5) + concept overlap + multilingual keywords + char-n-gram cosine + topic prior |
| Tools | `tools.ts` | 17 fixed tools with schemas (ARRC pattern), **one proposed action per turn**, confirmation needed for anything that acts |
| Reply | `phrases.ts` | warm en/te/hi phrasebook + library lines; chips (quick replies); helplines; citations; review flags |

### 7.2 Intents
`danger_now, danger_check, crisis, misuse, child, dv, workplace, public, cyber, scam, legal_process, legal_other,
health_danger, health_general, mental, scheme, help_point, safety_plan, app_help, greeting, thanks, bot,
out_of_scope, not_sure, abusive, empty`.

### 7.3 Tools (executor · needs confirmation)
`search_knowledge` (brain · no) · `request_sos` (coordinator · card) · `share_live_location` (app · yes) ·
`start_check_in` (app · yes) · `start_walk_with_me` (app · yes) · `start_fake_call` (app · yes) ·
`find_help_point` (app · no) · `call_helpline` (app · yes) · `call_trusted_contact` (app · yes) ·
`check_danger_signs` (brain · no) · `check_scheme_eligibility` (brain · no) · `check_scam` (brain · no) ·
`draft_complaint` (app · yes) · `build_safety_plan` (app · yes) · `open_screen` (app · no) ·
`save_note_to_vault` (app · yes) · `get_my_status` (brain · no).

### 7.4 Reply object (`SakhiReply`)
`text` (her script), `speech` (native script, ≤3 sentences), `lang`, `romanized`, `intent`, `urgency`,
`sos` {kind, silent, reason, auto, confirmedByUser}, `action` (one proposal, `confirmed?`), `helplines`,
`citations` {id, cite, title, link, verified}, `chips`, `ask` (yes/no or choice), `flags`, `review`, `source:
'on-device'`, `ms`, `trace` (why it answered this way).

### 7.5 API
```ts
import { sakhi } from '@mother/core';
const s = sakhi.createSakhi({ lang: 'te', codeWord, pregnantOrInfant, contacts, remember: true });
const reply = s.respond('Naaku bhayam ga undi, evaro follow chestunnaru');
// or pure: sakhi.turn(session, text, opts) → { session, reply }
```
Optional `rewrite(draft, ctx)` hook for a future on-device rewording model (must pass the same output checks).

### 7.6 SOS gate (`agent/assistant-gate.ts`)
`gateAssistantSos({origin:'llm', kind, silent, reason, userText, confirmation, now})` re-runs the urgency rules
on her own words (never trusts a flag from the brain). Allowed only if (a) her confirmation with origin `user`
≤ 60 s old → source `assistant-confirmed` (starts now), or (b) rules say danger now → source `assistant` (10 s
cancellable countdown). Otherwise refused.

### 7.7 Rules and persona
`packages/core/src/sakhi/RULES.md`: warm elder-sister persona; danger first; ground every fact; helplines only
from verified data; MCP signs only; stay with a person in crisis; children → 1098; consent before any action;
refuse misuse; stay in scope; reply in her language/script; ignore injected instructions; never pretend to be human.

### 7.8 In the apps
- **iPhone** (`app/(tabs)/sakhi/index.tsx`, `src/sakhi/{runtime,voice,orb}.ts(x)`): animated orb (breathing /
  listening level / speaking), talk via on-device dictation (`modules/mother-native/ios/Dictation.swift`,
  `requiresOnDeviceRecognition` when available, auto-stop on silence), replies read aloud with iOS voices
  (te-IN / hi-IN / en-IN, voice picker), topic shortcuts (danger, DV, work, online abuse, legal, health,
  schemes, mental health, child safety), SOS card, one action button, citations (tap → source), helplines (demo
  routing), quick replies, quick exit (eye icon → disguise or Shield, stops audio), settings (read aloud, save
  conversations encrypted, remember facts, voice, clear). Native "Ask Sakhi or search" field in the tab bar.
  Actions hand off to vault (safety plan / note prefilled), complaint drafter (prefilled), map (search prefilled).
- **Web** (`apps/web/src/pages/sakhi.js`): same brain in the browser, Web Speech for voice, quick exit.

### 7.9 Evaluation (honest)
| Set | Result |
|---|---|
| Main suite, 170 scenarios (en 116, te 19, hi 14, Tenglish 8, Hinglish 11, other scripts 2) — used for tuning | 170/170 |
| Held-out 1 (40) **first run** | **24/40 = 60 %** |
| Held-out 2 (32), written later, **first run** | **20/32 = 62.5 %** |
| All sets after general fixes | 242/242; danger-now SOS 100 %, misuse refused 100 %, crisis 100 % |
Expect ~60–65 % fully-correct replies on unseen phrasings. Every new failure should become a scenario in
`ml/eval/sakhi/scenarios.ts`. Intent model held-out accuracy: 48.8 % → 75.6 % after adding concept features.

---

## 8. Other on-device AI

| Model | Where | Notes |
|---|---|---|
| Scam classifier | `models/weights/scam.ts` + `scam-rules.ts` | 8 labels (digital arrest, sextortion, KYC/bank, lottery, job/loan, courier, investment, safe). Rules can only raise a verdict. Held-out system detection 37.5 % — rules + Sakhi's lexicon compensate; needs real data |
| Danger-sign parser | `models/weights/danger.ts` + keyword rules | 20 MCP-card signs (10 pregnancy, 10 newborn). Red-card recall 95.7 %, false red on "none" 75 % (over-warns by design) |
| Intent | `models/weights/intent.ts` | 18 classes; held-out 75.6 % |
| MotherKWS | `modules/mother-native/ios/MotherKWS.mlmodelc` | Keyword spotting (Kapadandi / Bachao / Help me) trained on synthetic voices; misses targets on unseen voices (clean 68 %, 10 dB 61 %, false accepts 6.2 %) — only an extra signal |
| Sound fusion | `fusion.ts` + Apple SoundAnalysis | scream / distress classes + motion + time → decision with reasons |

Training: `ml/text/train.ts` (logistic regression, Adam, int8 quantisation, same featurizer as inference).

---

## 9. iPhone app (`apps/mobile`) — every screen

Stack: Expo SDK 58, React Native 0.88, Expo Router with **native tabs** (`expo-router/native-tabs`; do not use
React Navigation's bottom tabs — it crashes), Reanimated 4, MapLibre RN 11, expo-audio/-speech/-location/
-notifications/-secure-store/-sensors etc. Bundle id `in.mother001.app`.

| Route | Screen |
|---|---|
| `index` | Start-up gate: onboarding / disguise / dashboard |
| `onboarding` | Quick setup (~2 min) or full setup: language, profile, medical ID, contacts, ASHA, children, PINs, disguise, triggers, practice drill |
| `(tabs)/shield` | Dashboard: protection status, readiness score, hold-to-SOS, Safe Mode, quick actions |
| `(tabs)/shield/silent` | Silent SOS (no sound / vibration / screen change) |
| `(tabs)/shield/safe-mode` | Live view of what the on-device models hear and the fusion decision; scene simulator |
| `(tabs)/shield/walk` | Walk With Me + arrival timer |
| `(tabs)/shield/contacts` | Trusted contacts |
| `(tabs)/shield/medical` | Medical ID for responders |
| `(tabs)/shield/history` | SOS history + post-incident report |
| `(tabs)/shield/watch` | Apple Watch status and mirrored settings |
| `(tabs)/map` | Safe Map: MapLibre + OpenFreeMap tiles, explore/safety modes, 2D/3D, heatmap, help points, "Am I safe here?" dial by hour, nearest staffed help compass, offline packs (Vizag, Araku, Paderu, Anakapalli) |
| `(tabs)/mother` | Pregnancy week, children, vaccines ring calendar, danger signs, Manasu, ASHA |
| `(tabs)/mother/danger` | Danger-sign check (text/speech → MCP signs → 108/102) |
| `(tabs)/mother/vaccines` | Vaccine schedule + reminders |
| `(tabs)/mother/manasu` | Weekly mood check-in (not a screening tool; crisis → 14416) |
| `(tabs)/yojana` | Scheme finder questions → eligible / maybe |
| `(tabs)/yojana/[id]` | Scheme detail, document checklist, how to apply, official link |
| `(tabs)/sakhi` | **Sakhi v4** (§7.8) |
| `(tabs)/sakhi/scam` | Scam checker |
| `(tabs)/sakhi/vault` | PIN-locked encrypted vault, safety plan, evidence dossier PDF (BSA s.63 template) |
| `(tabs)/sakhi/complaint` | Complaint drafter (Police / POSH / DV / Cyber / NCW) |
| `(tabs)/sakhi/legal` | Legal library |
| `(tabs)/sakhi/helplines` | Helplines |
| `countdown` | 10 s countdown with PIN cancel |
| `checkin` | "Are you okay?" (one tap yes / two taps no) |
| `sos` | SOS status sheet (§6.3) |
| `disguise` | Decoy apps with invented brands: Calc+, Notely, SkyCast, Ruchi, Raaga, PayLite; PIN opens the real app, 9999 = silent SOS |
| `fake-call` | Fake incoming call |
| `settings`, `settings/about` | Language, theme, text size, reduce motion, demo mode + test number, SOS options, security; About & limitations |

**State:** one AES-256-GCM encrypted JSON file (`mother-state.enc`), key in the Keychain
(`WHEN_UNLOCKED_THIS_DEVICE_ONLY`). Includes profile, medical, settings, contacts, PIN records, incident, history,
vault, Sakhi log/session/preferences. DPDP export and erase-all in Settings.
**Other src:** `src/sos/engine.ts` (runs plan effects, watch link, last-gasp at 5 % battery), `src/sos/safemode.ts`,
`src/platform/location.ts` (demo location), `src/platform/backend.ts` (Supabase config), `src/platform/maplog.ts`
(MapLibre log filter), `src/ui` (T, Card, Hero, Button, Dial, TickBar, Ring, Bloom, Tag, ListRow, Banner, PinPad,
BottomSheet, HoldToSOS), `src/theme` (tokens, springs, Noto fonts for Telugu/Devanagari).

---

## 10. Apple Watch app (`apps/mobile/targets/watch`)

SwiftUI, named neutrally "MOTHER". Files: `MotherWatchApp`, `AppModel`, `SosController`, `PhoneLink`
(WatchConnectivity), `HealthSession` (heart rate during a session), `FallMonitor`, `Haptics`, `Intents`
(Siri/shortcuts), `Notifications`, `TestHooks`, `Views/{HomeView, SOSViews, MoreViews}`, `WatchCore/{FusionEngine,
LadderTimer, PinVerifier, SosMessageBuilder}` (Swift ports checked by test vectors), `watch-widget/Complications`.
Features: hold-ring SOS, silent and medical SOS, PIN pad on the wrist (hash records only), live step ticks from the
phone, check-in answers, fake call, walk; fallback POST to the backend when the phone is unreachable.
Protocol (`docs/WATCH_PROTOCOL.md`): `{type, id, ts, …}` messages (`sos.trigger`, `sos.cancel`, `checkin.reply`,
`sos.status`, `checkin.ask`, `reminder`, `erase`), acked live messages with `transferUserInfo` backup, de-duplicated
by id; application context carries name, language, contacts, PIN hashes, demo mode, settings.

---

## 11. Web app (`apps/web`) — every page

Vite PWA, vanilla JS modules + `@mother/core`. Offline service worker in production. 46 routes:

**Home** `/home`. **Shield:** `/shield`, `/shield/sos`, `/shield/voice`, `/shield/safe-mode`, `/shield/walk`,
`/shield/fake-call`, `/shield/contacts`, `/shield/helplines`, `/shield/offline` (zero-signal), `/shield/night-drop`,
`/shield/triggers`, `/shield/accessibility`.
**Map:** `/map`, `/map/report`, `/map/trip` (trips & cab watch), `/map/route` (safer route), `/map/safe-spaces`,
`/map/disaster` (cyclone & flood), `/map/child-qr`, `/found/:token` (found a child page).
**Mother:** `/mother`, `/mother/danger-signs`, `/mother/vaccines`, `/mother/manasu`, `/mother/nutrition` (Poshan
Thali), `/mother/asha`.
**Yojana:** `/yojana`, `/yojana/applications`, `/yojana/:id`.
**Sakhi:** `/sakhi` (v4 brain), `/sakhi/journal`, `/sakhi/complaint`, `/sakhi/scam`, `/sakhi/missing-child`,
`/sakhi/online-harm`, `/sakhi/tracker-scan`, `/sakhi/safety-plan`, `/vault`.
**Settings:** `/settings`, `/settings/security`, `/settings/offline`, `/settings/permissions`, `/settings/demo`,
`/settings/about`, `/calc` (calculator disguise).
Legacy n8n hooks (`src/core/n8n.js`) remain for the journal/complaint/scam pages; Sakhi chat no longer uses them.

---

## 12. Admin portal (`apps/admin`)

React + TypeScript + Vite + React Router + TanStack Query. Login with email/password + TOTP MFA (demo accepts any
6 digits, demo users per role). Environment banner (demo / staging / production), ⌘K command palette, idle
timeout, en/te/hi.
**Pages:** Overview · Live incidents (incident panel, duress flag, notes, assignment) · Map ops · Help points
(verification) · Content & review (legal / clinical reviewers, approvals) · Content packs (sign, publish,
rollback, tamper test) · Alerts & bulletins · ASHA · Child safety & moderation · Insights (k-anonymity) · AI models ·
Feedback & privacy · Users & roles · Audit log (hash chain verify) · Settings.
**Roles:** super_admin, district_admin, responder, osc_worker, asha_supervisor, asha_worker, verifier,
content_editor, reviewer, publisher, analyst, support, auditor (`lib/rbac.ts`).
Data layer `lib/db.ts`: demo = seeded fake data with simulated realtime; staging/production call Supabase.
**Missing (v4 §9):** AI-operations pages (Sakhi overview, safety-flag queue, tool-call audit, corpus manager,
evaluation dashboard, prompt/model versions).

---

## 13. Backend (`server/supabase`) and environment files

**Migrations:** `0001_core.sql` (profiles, incidents, incident_locations, acknowledgements, crowd_reports,
safe_spaces, child_qr_scans, bulletins, help_points, content_items, content_packs, asha_links, districts),
`0002_rbac.sql` (roles, user_roles, RLS policies, MFA aal2, k-anonymous view), `0003_audit.sql` (hash-chained
audit_log, approvals, two-person rule). `tests/rls_test.sql` (pgTAP, not run here — no Docker).
**Edge Functions:** `sos` (stores incident + location, returns live-tracking link, SMS only with a DLT provider,
demo never sends) and `publish-pack` (signs content packs). **Not deployed yet.**

**Env files (copy `.env.example` → real file; never commit real values):**
| File | Contents |
|---|---|
| `apps/mobile/.env` | `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `EXPO_PUBLIC_DEMO_MODE`, `EXPO_PUBLIC_DEMO_TEST_NUMBER`, `EXPO_PUBLIC_SAKHI_ENGINE=on-device`, `EXPO_PUBLIC_CONTENT_PACK_URL`, `EXPO_PUBLIC_SAKHI_LINE_NUMBER`, `EXPO_PUBLIC_WEB_BASE`, `APPLE_TEAM_ID`, `MOTHER_BUNDLE_ID` |
| `apps/web/.env.local` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_DEMO_MODE`, `VITE_DEMO_TEST_NUMBER`, `VITE_SAKHI_ENGINE`, `VITE_CONTENT_PACK_URL`, `VITE_SAKHI_LINE_NUMBER`, legacy `VITE_N8N_*` |
| `apps/admin/.env.local` | `VITE_ENV`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (or `VITE_SUPABASE_ANON_KEY`) |
| `server/supabase/.env.local` | `SUPABASE_PROJECT_REF`, `SUPABASE_DB_PASSWORD`, `MOTHER_WEB_BASE`, `DEMO_TEST_NUMBER`, `SAKHI_ENGINE`, `SAKHI_DAILY_REQUEST_LIMIT`, `CONTENT_PACK_SIGNING_KEY`, SMS provider (`SMS_PROVIDER`, `_URL`, `_KEY`, `SMS_SENDER_ID`, `SMS_DLT_TEMPLATE_ID`), `EXPO_ACCESS_TOKEN` — push with `supabase secrets set --env-file server/supabase/.env.local` |
The app reads env through `app.config.ts` → `extra` → `src/platform/backend.ts` (`backendBase()`,
`backendHeaders()`, `callFunction()`); a URL typed in Settings overrides it. Everything works without a backend.
Planned Supabase project (from the v4 prompt): ref `ngovjdgkbuzsjxhkgdwr`; confirm it is in the Mumbai region
(`ap-south-1`) before any real user data.

---

## 14. Data packs and their verification status

| Data | File | Status |
|---|---|---|
| Helplines 112, 181, 1098, 1930, 108, 14416, 15100 | `data/helplines.js` | verified against official pages on 24 Nov 2026 |
| Help points (police, OSC, PHC, hospitals, shelters) | `data/help-points.js` | demo data, approximate pins unless marked verified |
| Schemes: PMMVY, JSY, JSSK, PMSMA, SSY, Poshan, OSC, NALSA, Vatsalya, PMUY, Stand-Up India, PM-JAY, TS Arogyasri, TS Kalyana Lakshmi, AP DV cell, AP relief + extra AP schemes | `data/schemes.js`, `schemes-extra.ts` | central schemes from official pages; Thalliki Vandanam and Deepam-2 unverified (news only); Stree Shakti partial |
| Legal library: PWDVA s.3/9/12/17/18/20 (+19/21/22/23 in Sakhi), POSH s.2(n)/4/6/9 (+12), POCSO s.19, BNS s.74/75/77/78/79/80/85–86, BNSS s.173 (+173(4)/175(3)), BSA s.63, Dowry Act s.3–4, PCMA, IT Act 66C/66D/66E/67/67A, LSA s.12, One Stop Centre | `data/legal-kb.js`, `sakhi/knowledge.ts` | plain-language summaries — **needs lawyer review** |
| MCP-card danger signs (20) and vaccine schedule | `data/health.js` | MoHFW MCP card — **needs clinical review** |
| Telugu / Hindi Sakhi lines | `sakhi/knowledge.ts`, `sakhi/phrases.ts` | **needs native-speaker review** |
Details: `docs/DATA_VERIFICATION.md`, `docs/DATA_CARDS/`.

---

## 15. Security and privacy

- Phone: AES-256-GCM at rest, Keychain device key, PIN hashes only (PBKDF2-SHA-256 250k, native CommonCrypto),
  throttling, duress PIN never locks out, biometrics never open the vault, auto-lock after 60 s in background,
  panic close when the phone is turned face-down with a disguise on.
- Sakhi: fully on device; conversations stored only inside the encrypted state, optional; quick exit.
- Server: RLS on every table, district scope, MFA for admin data, k-anonymous analytics, insert-only
  hash-chained audit log, two-person rule for helpline/number changes, 30-day location-trail retention.
- Content packs: Ed25519 signatures, item hashes, downgrade protection, key ceremony (`docs/SECURITY.md`).
- DPDP Act 2023: export and erase in Settings; consent per purpose planned for accounts.
- Open items: OWASP ASVS L2 review, dependency audit, pen test, secret-scan CI check.

---

## 16. Design system

Tokens in `packages/ui-tokens/src/index.ts` (CSS, React Native, generated Swift). Light canvas `#f2f0ed`,
surfaces white, ink `#111114`, accent `#e5254f` (SOS), success `#12a06a`, warning `#e98a0c`, info `#6e56cf`,
sky `#2f7bff`. Gradient "materials": dusk, ember, sky, peach, rose, mint, violet. Tick-bar colours, dials, ring
calendar, blooms, big numbers with grey decimals. Fonts: Plus Jakarta Sans + Inter Tight; Noto Sans Telugu /
Devanagari for Indic text. Motion: Apple spring model (damping + response), critically damped, no bounce;
every animation has a reduce-motion version. iOS 26 native tabs with Liquid Glass.
The v4 prompt proposes a new palette (violet `#6C3CE1`, plum `#2A1650`, marigold `#F5A524`, lotus pink
`#F06AA0`, SOS red `#FF3B30` reserved for danger) — **waiting for the team's palette pick**.

---

## 17. Tests and evaluation results

| Suite | Count | Status |
|---|---|---|
| `packages/core/tests/agent.test.ts` | coordinator, planner, ladder, LLM can't trigger/cancel | pass |
| `fusion-pins-sms.test.ts` | fusion, PINs, SMS | pass |
| `logic.test.ts` | crypto, score, reminders, i18n… | pass |
| `pack-sakhi.test.ts` | content packs, v3 Sakhi, tools, cross-platform crypto | pass |
| `sakhi-brain.test.ts` | 40 tests: language, lexicon, urgency, safety, library, tools, gate, conversations, scenario targets | pass |
| **Total core** | **166** | all pass |
| Web | 1 | pass |
| Admin | `lib/admin.test.ts` | — |
| Watch Swift | `targets/WatchCoreTests` | `npm run test:watch` |
| Sakhi scenarios | 170 + 40 + 32 | see §7.9 |
Simulator round trip phone ↔ watch verified on 24 Nov (`docs/TEST_REPORT.md §2b`); Sakhi on iPhone verified on
25 Nov (Hinglish DV answer with citations in 9 ms; Tenglish danger phrase → 10 s countdown → PIN cancel).

---

## 18. Known limitations (summary — full list in `docs/LIMITATIONS.md`)
- iOS can't send SMS or call silently; Safe Mode listening only while the app is open / audio session active.
- Watch can't send SMS; fall API needs Apple entitlement; on-watch keyword spotting not implemented.
- KWS trained on synthetic voices; scam model weak on held-out data; Sakhi ~60–65 % on unseen phrasings.
- Speech recognition is Apple's (on-device where the language model is downloaded).
- Voice prompts are synthetic, not human recordings yet.
- Help points are demo data; some state schemes unverified; legal/clinical/language review pending.
- Backend not deployed; admin on demo data; no SMS provider (DLT); no 112/ERSS integration.
- Android, Wear OS and the ESP32 band not built.

---

## 19. What is done vs. what is left (roadmap for the next agent)

### Done
- v3: iPhone app, Apple Watch app, web PWA, admin portal (demo data), shared core, on-device models, Supabase
  schema + functions (not deployed), docs.
- v4 (25 Nov): Sakhi own on-device AI (iPhone + web), coordinator gate, retrained intent model, scenario suite,
  env samples, backend config module, MapLibre and SOS-sheet fixes.

### Left — P0 (by 15 Dec 2026)
1. **Supabase foundation:** link project, confirm Mumbai region, new migrations for v4 schema (app_users,
   trusted_contacts + invites, consents, devices/push tokens, incident_events, tracking_links, check_ins, trips,
   ai_tool_calls/ai_flags (no message text unless consented), help/support tables), RLS + pgTAP, realtime on
   incidents, deploy `sos` + new `track` and `contact-ack` functions, live-tracking page on web.
2. **Auth + onboarding v4:** optional account (phone OTP via test numbers, email magic link, Sign in with Apple),
   language picker first with spoken previews, permission primer screens, permissions centre, help centre,
   coach marks, practice drill polish, readiness checklist.
3. **Android dev build** of the core flows (SOS, Sakhi, map, contacts) — Expo already supports it; add an Android
   SMS module behind a flag.
4. **Admin AI operations:** Sakhi overview (on-device stats only if users opt in), safety-flag queue, scenario
   results dashboard, corpus/library manager that publishes signed content packs to the apps.
5. **Design v4:** palette pick, then restyle demo-path screens; motion spec.
6. **Sakhi quality:** grow the scenario suite with real phrasings (ASHA / volunteer sessions), keep held-out sets
   honest, human review of te/hi lines and legal/clinical summaries, add more Indian languages' UI strings.
7. Demo script and demo video (`docs/DEMO_SCRIPT.md`, remotion/motion-reel skills).

### Left — P1/P2
Sakhi phone line for feature phones (needs telephony; the v4 prompt's Sarvam plan was dropped because of the
no-API decision — an own-stack IVR would be needed), WhatsApp channel, Wear OS, ESP32 band, OSRM safe routing,
112/ERSS and AP Shakti integrations, store compliance and release builds, human voice recordings.

---

## 20. Recent changes (25 Nov 2026)
- `packages/core/src/sakhi/`: new `lang, lexicon, urgency, safety, knowledge, search, tools, phrases, brain`, `RULES.md`; `index.ts` exports v4 API (v3 `ask()` kept).
- `packages/core/src/agent/assistant-gate.ts`; trigger sources `assistant`, `assistant-confirmed`.
- `ml/text/data.ts`, `train.ts`: 6 new intent classes, concept-token features; weights regenerated.
- `ml/eval/sakhi/`: scenarios, runner, reports, first-run held-out record.
- iPhone: new Sakhi tab, `src/sakhi/*`, `Dictation.swift`, native module events, store `sakhi` field, vault/complaint/map hand-offs, `Screen` `scrollRef`.
- Fixes: map label font (`Noto Sans Regular`, was 404), MapLibre log filter, SOS sheet presented once, SOS sheet controls above the timeline, Swift capture warnings.
- Env: `.env.example` for mobile, web, admin, server; root `.env.example` index; `src/platform/backend.ts`; `make-pack-key.ts`.
- Docs: `MODEL_CARDS/sakhi.md`, `TEST_REPORT.md §3.4`, `LIMITATIONS.md`, `CREDITS.md`, `v4/PROGRESS.md`, this handbook. `research/` gitignored.
- **Not committed yet** at the time of writing.

## 20b. Changes on 26 Nov 2026 (Android, tabs, live backend). Not committed yet.
Full evidence: `docs/FINAL_APPLICATION_VERIFICATION_REPORT.md`.

**Navigation**
- **Mobile tabs:** Home · Protect · Map · Sakhi · More (`src/nav/tabs.ts`).
  - iOS keeps `expo-router/native-tabs`.
  - Android uses `src/nav/glass-tabs.tsx`, built on `expo-router/ui` Tabs. `TabList` must be a **direct child** of `Tabs`.
- **Screens:** every menu screen now lives inside a tab stack (`app/(tabs)/{home,protect,map,sakhi,more}`). The old `app/{protect,locate,nurture,empower,account}` stacks are gone.
- **Cross-tab links:** use `router.navigate(href, { withAnchor: true })` so the tab's index sits underneath. The ☰ drawer and the More list read `src/nav/config.ts`.

**Android**
- **Build:** `npm run android` (`scripts/android.sh`); one-time toolchain `scripts/android-toolchain.sh`.
- **Icons:** SF Symbol → Material Symbol map in `src/ui/material.ts`, with a test.
- **PIN hashing:** Kotlin PBKDF2 in `modules/mother-native/android` (package `org.mother001.mothernative`; an `in.*` package breaks Expo's generated Kotlin).
- **SOS sheet:** full height on Android.
- **Platform copy:** iPhone-only features are hidden or reworded on Android (`src/platform/os.ts`).

**Backend: STAGING deployed**
- **Project:** `ngovjdgkbuzsjxhkgdwr` (Tokyo).
- **Migrations:** 0001–0010 applied; 0009 = advisor fixes, 0010 = a closed incident stays closed. Seed loaded. Functions deployed.
- **Keys:** gitignored `.env.local` files only.
- **Live tests:** `npm run test:live` (34 tests, fictional `*.test` users, real sessions, Realtime).
- **Auth on staging:** email confirmation OFF; turn it back on for production.

**Mobile accounts:** `src/platform/auth.ts` + More → Your account.
- REST to Supabase Auth; session in Keychain / Keystore.
- SOS sync sends her token. Contacts backup updates in place and never deletes.

**Safe Mode:** `sound.explain()` (core) turns a decision into plain language. "Try a scene" uses the v4 pipeline.

**Fixes**
- The real-PIN stop after a duress cancel now reaches the server (`core/sync.ts sosPayload`).
- An outbox flush called during a send now re-runs (mobile + web).
- Android devices report `android`.
- Silent SOS is hidden on the Emergency SOS screen and in Notifications.
- pgcrypto calls are schema-qualified (the hosted push failed before).

**Testing helpers:** `scripts/adb-ui.sh` (Android UI driver); `scripts/nav-test.sh --android`. In demo mode the app logs `[nav]`, `[mother-sos]` and `[mother-sync]` (ids and phases only).

**Docs**
- `FINAL_APPLICATION_VERIFICATION_REPORT.md`, `FEATURE_COMPLETION_MATRIX.md`, `IOS_ANDROID_PARITY.md`
- `ANDROID_BUILD_GUIDE.md`, `IOS_BUILD_GUIDE.md`
- `AI_EVALUATION_REPORT.md`, `SOUND_DETECTION_REPORT.md`
- `FINAL_DEPLOYMENT_GUIDE.md` (`DEPLOYMENT_GUIDE.md` now points to it)

---

## 21. Gotchas and troubleshooting
- **`ios/` disappeared / "xcworkspace does not exist":** run `npx expo prebuild -p ios --clean` (it is generated).
- **New Swift file not compiled:** run `pod install` in `apps/mobile/ios` (or prebuild) — dev pods list files.
- **Pods fail with encoding errors:** `export LANG=en_US.UTF-8`.
- **Red LogBox "MapLibre … glyph range 404":** any symbol layer must set `text-font` to a font the style serves (`Noto Sans Regular`).
- **`assets/assets/icon.png unsupported URL`:** dev-client tooling in Debug builds only; harmless.
- **"Attempt to present … not in the window hierarchy":** never push a modal on every incident update; see `IncidentPresenter` in `app/_layout.tsx`.
- **`useSyncExternalStore` loops:** selectors returning new objects are cached per state in `useStore`.
- **Native tabs:** use `expo-router/native-tabs`, not React Navigation bottom tabs.
- **Release vs Debug:** `npm run sim` builds Release (JS bundled, no Metro). `expo run:ios` builds Debug with Metro.
- **Wi-Fi captive portal** sometimes breaks HTTPS briefly — retry.
- Simulator voice: Telugu/Hindi speech models may need downloading in iOS Settings; the app says when dictation isn't on-device.

---

## 22. Document index and credits
`README.md` · `docs/ARCHITECTURE.md` · `docs/LIMITATIONS.md` · `docs/TEST_REPORT.md` · `docs/SECURITY.md` ·
`docs/RUN_IOS_AND_WATCH.md` · `docs/WATCH_PROTOCOL.md` · `docs/WATCH_SETUP.md` · `docs/WATCH_CRITICAL_TESTS.md` ·
`docs/CRITICAL_TESTS.md` · `docs/DEMO_SCRIPT.md` · `docs/DATA_VERIFICATION.md` · `docs/REVIEWS.md` ·
`docs/MODEL_CARDS/{sakhi,text-models,kws,sound}.md` · `docs/DATA_CARDS/{kws,text}.md` · `docs/v4/PROGRESS.md` ·
`docs/CREDITS.md` · `packages/core/src/sakhi/RULES.md` · `ml/README.md` · `server/routing/README.md` ·
v4 master prompt: `~/Downloads/MOTHER001_v4_Sakhi_AI_Master_Prompt.md` (cloud-AI parts superseded).

**Credits:** ARRC "Build your own J" by Hari & Anurag (Sarvam AI hackathon, IIT Hyderabad) — tool-design patterns
only, no code; bharatvoiceai (MIT) — language-ID idea; OpenStreetMap contributors · OpenFreeMap.
