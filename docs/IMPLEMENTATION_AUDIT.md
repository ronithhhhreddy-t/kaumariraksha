# MOTHER:001 / Kaumari Raksha — Implementation audit

Started 25 Nov 2026 from the code (not the docs). Baseline before any change in this pass: core 166/166 tests,
web 1/1, admin 9/9, core and mobile typecheck clean. "Status" is what the **code** did before this pass;
"After this pass" is updated at the end of the pass and links the evidence.

Status legend: **Working** (real logic, exercised by tests or a verified run) · **Partial** (real logic, gaps) ·
**Demo** (UI or simulator with labelled fake data) · **Broken** (a real path fails) · **Missing** (no code).

## 0. Cross-cutting findings (read first)

| # | Finding | Where | Severity |
|---|---|---|---|
| F1 | The `sos` Edge Function upserts `incidents` by a client-chosen id with the service-role key and no caller check: anyone with the URL can overwrite or flip any incident (including `demo=false`). | `server/supabase/functions/sos/index.ts` | **Security, P0** |
| F2 | The live-tracking link the server returns (`#/track/<token>`) points to a web route that does not exist. | `functions/sos` ↔ `apps/web/src/routes.js` | **Broken, P0** |
| F3 | No Supabase client in the web app; the production CSP (`connect-src 'self' + n8n`) would block Supabase even if one were added. | `apps/web/vite.config.js` | Missing |
| F4 | Admin "staging/production" login renders email/password fields that are not wired to anything; only the demo user picker works. | `apps/admin/src/App.tsx`, `lib/db.ts` | Missing |
| F5 | iOS SMS step marks "Composer opened" as `done` when Messages returns an unknown result — that overstates delivery. | `apps/mobile/src/sos/engine.ts` | Honesty bug |
| F6 | `incidents` has no owner (`user_id`) and no event table; `loc_read`/`ack_read` policies depend only on the incident row being visible. | `migrations/0001`, `0002` | Schema gap |
| F7 | `audit_insert` lets any signed-in user write audit rows as themselves (fine), but `approvals` has no insert policy, so the two-person flow cannot be started from a client. | `migrations/0003` | Partial |
| F8 | Sound: a fusion `countdown` decision fires the countdown directly; there is no explicit confidence tier, no "media context" stage and no measured false-alarm rate. | `apps/mobile/src/sos/safemode.ts`, `core/fusion.ts` | Partial |
| F9 | No Android native project has ever been generated or built on this Mac (no Android SDK installed). | — | Missing (tooling) |
| F11 | The web SOS runs its own legacy engine (`apps/web/src/core/alerts.js`), not the shared coordinator, and never syncs to the backend — breaks "one coordinator" on the web. | `apps/web/src/core/alerts.js` | Architecture gap |
| F10 | Supabase project `ngovjdgkbuzsjxhkgdwr` is referenced in `.mcp.json` but the CLI is not logged in and the MCP server is not authorised from this session, so its region and state are **unverified**. | `.mcp.json` | Blocker (credentials) |

## 1. PROTECT

| Feature | Existing implementation | Status | Required changes | Dependencies | Test cases | After this pass |
|---|---|---|---|---|---|---|
| SOS coordinator (single state machine) | `core/agent/coordinator.ts`, `planner.ts`, 53 tests | Working | Add contact-response kinds; incident event export for sync | — | agent.test.ts | see §8 |
| Hold-to-SOS 3 s | mobile `ui/HoldToSOS`, web `shell.js` FAB | Working | — | — | manual + agent tests | |
| Silent SOS | mobile `shield/silent.tsx`, coordinator `silent` | Working (iOS cannot SMS silently without server) | Server-side SMS when DLT provider exists | SMS provider | agent tests | |
| Voice keyword / code word | `voice-match.ts`, `safemode.ts`, MotherKWS | Partial (KWS weak on unseen voices) | Real voice data | consented recordings | fusion-pins-sms tests | |
| Duress PIN | `pins.ts`, coordinator `CANCEL duress` | Working | Restart / background tests | — | agent + pins tests | |
| Shake / fall | `safemode.ts` accelerometer | Partial (heuristic, untested on device) | Device test | device | — | |
| Sound fusion | `fusion.ts`, `SafeModeListener.swift` | Partial (F8) | Staged pipeline + evaluation | licensed audio | fusion tests | |
| Missed check-in / arrival timer | `arrival.ts`, coordinator check-in | Working | — | — | logic tests | |
| Apple Watch trigger | `targets/watch`, `handleWatchMessage` (dedup by id) | Working (simulator) | Real device test | paired devices | WatchCoreTests, R1–R10 | |
| Shortcut / Siri | `Intents.swift` (watch); phone source exists | Partial | Phone App Intent | — | — | |
| Sakhi-confirmed SOS | `assistant-gate.ts` | Working | — | — | sakhi-brain tests | |
| Typed SOS | source `typed` | Working | — | — | agent tests | |
| SMS builder (160-char GSM-7 + te/hi) | `sms.ts` | Working | Track prepared/queued/composer/sent/delivered/failed | — | fusion-pins-sms tests | |
| SMS sending | iOS composer (`expo-sms`); Android none; server stub | Partial (F5) | Honest states; Android composer; server provider adapter | DLT registration | — | |
| Escalation ladder 2 min | `ladder.ts` | Working | Responses: on my way / contacting services / cannot help / need info | — | agent tests | |
| Trusted contacts | mobile + web local lists | Partial (local only) | Supabase `trusted_contacts`, invitations, acks | Supabase | — | |
| Fake call, Walk With Me | mobile + web | Working (local) | — | — | — | |
| Helplines | `data/helplines.js` verified 24 Nov | Working | — | — | logic tests | |
| SOS history / report | mobile `shield/history.tsx` | Working (mobile) / Missing (web route) | Web route | — | — | |
| Offline safety / zero-signal | planner offline branches; web `/shield/offline` demo | Partial | — | — | agent tests | |
| Night drop, safety triggers, accessibility | web pages | Demo / Partial | — | — | — | |
| Live-tracking page | none (F2) | Broken | `/track/:token` page + `track` function | Supabase | new | |

## 2. LOCATE

| Feature | Existing implementation | Status | Required changes | Dependencies | Test cases | After this pass |
|---|---|---|---|---|---|---|
| Safe Map (MapLibre / Leaflet) | mobile `(tabs)/map`, web `map.js` | Working with demo data | Label demo pins as approximate | — | — | |
| Help points | `data/help-points.js` (most unverified) | Demo | Verified flag shown; admin verification writes DB | Supabase | — | |
| Incident reports / heatmap | local reports + `demo-reports.js` | Demo (local) | `crowd_reports` insert via RLS | Supabase | — | |
| Safer routes | web `/map/route` | Demo | Explain signals, no guarantee; OSRM later | OSRM server | — | |
| Trips / cab watch | web `/map/trip` | Demo (local) | `trips`, `trip_locations` | Supabase | — | |
| Safe spaces | web `/map/safe-spaces` | Demo | DB read of approved rows | Supabase | — | |
| Disaster alerts | web `/map/disaster`, `bulletins` table | Demo | Live bulletins read | IMD/APSDMA feed | — | |
| Child QR / found page | web `/map/child-qr`, `/found/:token` | Partial | Server-side scan log | Supabase | — | |
| Offline maps | mobile offline packs | Partial | — | — | — | |
| Location accuracy / poor GPS | `platform/location.ts`, planner intervals | Partial | — | — | agent tests | |

## 3. NURTURE

| Feature | Existing implementation | Status | Required changes | Dependencies | Test cases | After this pass |
|---|---|---|---|---|---|---|
| Pregnancy week / due date | mobile + web `mother` | Working (local) | Optional sync `maternal_profiles` | consent | — | |
| Medical ID | mobile `shield/medical`, web settings | Working (local) | Web route | — | — | |
| Danger signs (MCP) | `data/health.js`, danger model | Working (needs clinical review) | — | clinician | logic tests | |
| Vaccines + reminders | `reminders.ts`, both apps | Working (local) | — | — | logic tests | |
| Poshan Thali | web `/mother/nutrition` | Working (static content) | — | — | — | |
| Manasu | both apps | Working (not a screening tool) | — | — | — | |
| ASHA connect | local share + `asha_links` table | Partial | Consent-scoped server link | Supabase | — | |
| Children profiles | mobile store `children` | Working (local) | Web route | — | — | |

## 4. EMPOWER

| Feature | Existing implementation | Status | Required changes | Dependencies | Test cases | After this pass |
|---|---|---|---|---|---|---|
| Sakhi brain (on-device) | `core/sakhi/*`, 40 tests, 242 scenarios | Working (~60–65 % on unseen phrasings) | New held-out set, per-intent metrics, regressions | native reviewers | sakhi-brain tests | |
| Sakhi tools (17) | `sakhi/tools.ts` | Working (schemas + proposals); app executors on iPhone | — | — | sakhi-brain tests | |
| Sakhi voice | iPhone Dictation + iOS TTS; web Web Speech | Working on iPhone simulator | — | device language packs | — | |
| Scam checker | `scam-rules.ts` + model | Partial (held-out 37.5 %) | Real data | data | logic tests | |
| Legal library | `legal-kb.js`, `knowledge.ts` | Working (needs lawyer review) | Web route for library | lawyer | — | |
| Complaint generator | mobile + web | Working (local drafts) | — | — | — | |
| Schemes finder + eligibility | `schemes.js` rule engine | Working (some state schemes unverified) | — | — | — | |
| Scheme applications | web `/yojana/applications` (local) | Partial | `scheme_applications` sync | Supabase | — | |
| Vault | AES-GCM vault, both apps | Working | — | — | crypto tests | |
| Missing child, online harm, safety plan | web pages | Working (guidance) | — | — | — | |
| Tracker scan | web page marked "android" | Missing (needs native BLE) | Android module | Android build | — | |

## 5. Platform, auth, backend, admin

| Feature | Existing implementation | Status | Required changes | Dependencies | Test cases | After this pass |
|---|---|---|---|---|---|---|
| Supabase schema 0001–0003 | 15 tables, RLS, audit chain, approvals | Partial (F6, F7), never run | 0004 v4 schema, RLS, realtime, seed, tests | — | `rls_test.sql` (never run) | |
| Edge Functions | `sos` (F1), `publish-pack` | Broken / Partial | Fix `sos`; add `track`, `contact-ack` | deploy creds | — | |
| Supabase Auth (app users) | none | Missing | Phone OTP, email magic link, Apple, guest | Supabase Auth config, SMS for OTP | — | |
| Web onboarding | none (seeded settings) | Missing | Guided onboarding | — | — | |
| Mobile onboarding | `app/onboarding.tsx` quick/full | Working (local) | Permission primers, readiness checklist | — | — | |
| Launch animation | splash only | Missing | Short logo reveal, once, reduced-motion aware | — | — | |
| Web navigation | rail + tree sidebar + drawer + tab bar | Working | Pillar groups, search, collapse, breadcrumbs, account menu | — | — | |
| Web routes (47 incl. hidden) | `routes.js` | Working (several demo) | Map required menu items; add missing routes | — | web test | |
| PWA | manifest + `sw.js` | Partial | Update handling check | — | — | |
| Admin portal pages | 15 pages on demo data | Demo | Real auth + MFA, Supabase reads | Supabase | admin tests (9) | |
| Admin AI operations | none | Missing | Sakhi overview, flags, tool audit, corpus, evaluation, models | — | — | |
| Offline-first sync queue | SMS queue only (mobile) | Partial | Generic outbox with retry/backoff/dedup | — | — | |
| Android build | built: `scripts/android.sh`, adaptive icon, permissions, glass tab bar, Kotlin PBKDF2 | Done on emulator (F9) | Android SDK on a machine; capability matrix | Android Studio | — | |
| Apple Watch | SwiftUI app + WatchCore | Working (simulator) | Real-device test | devices | `npm run test:watch` | |
| Security docs | `SECURITY.md` short | Partial | `SECURITY_REVIEW.md` | — | — | |

## 6. Order of work in this pass
1. Supabase foundation (fix F1, F6, F7; 0004 schema; RLS; realtime; seed guard; runnable RLS tests).
2. Tracking page + `track` / `contact-ack` functions (F2), contact responses in the ladder.
3. Auth + onboarding on the web (Supabase Auth, guest mode), launch animation, pillar sidebar.
4. SMS honesty (F5) and an outbox for offline sync.
5. Sound pipeline stages + media false-alarm evaluation (F8).
6. Sakhi: fresh held-out set (first run recorded), per-intent metrics, regressions.
7. Admin AI operations pages.
8. Docs and full test run.

## 7. Items that cannot be completed from this Mac in this pass
- Deploying to Supabase / confirming the region (F10): needs `supabase login` or the Supabase MCP authorised via `/mcp`.
- Android build (F9): needs the Android SDK / Android Studio.
- Real SMS delivery: needs a DLT-registered provider and templates.
- Licensed audio datasets: downloading them needs your go-ahead (licence and size per dataset).
- Native-speaker, legal and clinical review.

## 8. Completion after this pass (26 Nov 2026)
| Finding / item | Result | Evidence |
|---|---|---|
| F1 sos overwrite | **Fixed** — device credential + ownership in `sos_ingest`, rate limits | rls_02 (37 assertions) |
| F2 tracking route | **Fixed** — `#/track/:token` page + `track` function, hashed expiring links | browser check against local API |
| F3 web Supabase / CSP | **Fixed** — lazy supabase-js, CSP allows only the configured project | web build |
| F4 admin real login | **Fixed in code** — Supabase Auth email + password, TOTP enrolment, aal2 gate, roles from `user_roles`, reads under RLS; not yet exercised against a live project | apps/admin/src/lib/session.test.ts · ENVIRONMENT_SETUP.md |
| F5 SMS honesty | **Fixed** — composer_opened ≠ sent ≠ delivered end to end | sync-ack tests, rls_02 |
| F6 incident ownership/events | **Fixed** — 0005 | DATABASE_SCHEMA.md |
| F7 approvals | **Fixed** (also anon approval hole) | rls_01 |
| F8 sound tiers | **Done** — 7-stage pipeline in core, iPhone Safe Mode uses it; simulated evaluation | ml/sound/out/report.md |
| F9 Android | **Closed (emulator)**: release APK built and verified on the Android 16 emulator (55/55 navigation, SOS, onboarding); physical phone not tested; sound/voice listening not built for Android | IOS_ANDROID_PARITY.md, ANDROID_BUILD_GUIDE.md |
| F10 Supabase project/region | **Open** — needs `supabase login` or the MCP authorised | — |
| F11 web SOS engine | **Done** — web SOS runs on the shared coordinator (`core/sos-engine.js`); `alerts.js` is a facade with no state machine; server mirror via `core/sos-sync.js` (outbox, device credential in IndexedDB, contact answers polled through the tracking link) | apps/web/tests/sos-engine.test.js, browser check against `npm run dev:api` |
| Web sidebar, launch, login, onboarding, notifications, help, legal library | **Done** | tests/nav.test.js, browser |
| Sakhi held-out 3 + metrics + regressions | **Done** — first run 47/64 (43/60 w/o leakage) recorded; 61/64 after fixes | holdout3-first-run.md |
| Admin AI operations | **Done** (demo rows + real reports) | admin build |
| Docs | DATABASE_SCHEMA, DATABASE_MIGRATIONS, RLS_SECURITY_TESTS, ENVIRONMENT_SETUP, DEPLOYMENT_GUIDE, SECURITY_REVIEW, AI_MODEL_CARDS, FINAL_TEST_REPORT, HACKATHON_DEMO_SCRIPT | docs/ |
Full feature classification and the acceptance checklist: `docs/FINAL_TEST_REPORT.md`.
