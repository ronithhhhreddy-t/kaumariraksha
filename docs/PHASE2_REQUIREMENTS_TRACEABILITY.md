# Phase-2 Requirements Traceability — Kaumari Raksha (MOTHER:001)

**Phase-2 hackathon · HWA26-LD9B (HWA26-LD9B · HWA26-LD9B)**  
**Status vocabulary:** `IMPLEMENTED AND AUTOMATED-TESTED` · `IMPLEMENTED AND DEVICE-VERIFIED` · `PARTIALLY IMPLEMENTED` · `BLOCKED BY PLATFORM` · `BLOCKED BY EXTERNAL APPROVAL` · `NOT IMPLEMENTED`

| ID | Pts | Requirement | Implementation | Automated Verification | Physical / External Gate | Status |
|---|---:|---|---|---|---|---|
| R1.1 | — | Long-press SOS, TE/HI/EN voice keyword | `voice-sos.ts`, `OfflineVoiceSos.kt`, `protect/sos.tsx`, `home/index.tsx` | `voice-sos.test.ts` (9/9) | OnePlus Nord 5 live-mic check | `IMPLEMENTED AND AUTOMATED-TESTED` |
| R1.2 | — | ≥85% detection on 20 tries; ≤1 false trigger/hr | `voice-sos.ts`, `ml/eval/voice-sos/eval.ts` | `23/24 (95.8%)`, `0/hr` (transcript pipeline ONLY) | 20+ real-speaker mic trials pending | `IMPLEMENTED AND AUTOMATED-TESTED` |
| R1.3 | — | SMS with GPS to 3 contacts offline (cellular ON) | `SmsSender.kt`, `engine.ts`, `app.config.ts`, `AndroidManifest.xml` | `voice-sos.test.ts`, `phase2-e2e.test.ts` | 3-SIM cellular test + airplane-mode test pending | `IMPLEMENTED AND AUTOMATED-TESTED` |
| R1.4 | — | One-tap siren & fake call offline | `engine.ts` (`startSiren`/`stopSiren`), `home/index.tsx`, `app/fake-call.tsx` | Mobile typecheck + unit tests | Physical audio/lockscreen test pending | `IMPLEMENTED AND AUTOMATED-TESTED` |
| R1.5 | — | Direct 5× power-button interception | `PowerButtonHelper.kt` (Safety Center settings deep-link) | Module wired & typechecked | Android reserves 5× power press for OS | `BLOCKED BY PLATFORM` |
| R1.6 | 10 | Complete SOS initiation < 5 s | `SosTimingTracker`, `scripts/perf-sos.ts` | `0.008 ms` median / `0.461 ms` max (logic only) | Cold GPS fix + modem SMS timing pending | `IMPLEMENTED AND AUTOMATED-TESTED` |
| R2.1 | — | Pregnancy timeline, ANC & TT/Td (MCP Card) | `maternal.ts`, `care/index.tsx`, `phase2.js`, `0018_phase2_care_security.sql` | `maternal.test.ts` (**90.21% line cov**) | Provider/faculty review pending | `IMPLEMENTED AND AUTOMATED-TESTED` |
| R2.2 | — | Child immunisation + 2-day local reminders | `buildTwoDayVaccineReminders()`, `VaccineReminderWorker.kt` | `maternal.test.ts` | Device reboot & closed-app delivery pending | `IMPLEMENTED AND AUTOMATED-TESTED` |
| R2.3 | — | Danger-sign check → PHC / 108 referral | `assessDangerSigns()`, `care/index.tsx`, `phase2.js` | `maternal.test.ts` | Voice mic check & local PHC verification pending | `IMPLEMENTED AND AUTOMATED-TESTED` |
| R2.4 | 9 | ≥18/20 medically reviewed scenarios | `ml/eval/maternal-danger/run.ts` | **20/20** deterministic engine pass | Written faculty medical approval missing | `BLOCKED BY EXTERNAL APPROVAL` |
| R3.1 | — | ≥40 curated Q&A pairs with sources | `rights-qa.ts` (**50 pairs**, `sourceVersion`, `publishedOn`, `verifiedOn`) | `rights-qa.test.ts` (**100% line cov**) | Lawyer verification of root-portal links pending | `IMPLEMENTED AND AUTOMATED-TESTED` |
| R3.2 | — | Offline matching ≥85% on 20 questions | `rights-matcher.ts`, `ml/eval/rights-qa/run.ts` | **17/20 (85.0%)**, **2/2** abstention (**88.61% line cov**) | Device voice input check pending | `IMPLEMENTED AND AUTOMATED-TESTED` |
| R3.3 | 7 | One-tap calls to 181, 112, 1098 offline | `helplines.js`, `rights.tsx`, `scam.tsx` (`useDial()`), `phase2.js` | `rights-qa.test.ts` | Manual dialer check pending | `IMPLEMENTED AND AUTOMATED-TESTED` |
| R4.1 | — | 3 roles (`woman_user`, `trusted_contact`, `admin`), HTTP 403 | `dev-api.ts`, `0002_rbac.sql`, `0018_phase2_care_security.sql`, `admin/App.tsx` | `phase2-rbac.test.ts` (PASS), `rls_01..08` (**204/204**), **`test:live` (75/75 STAGING)** | Migration `0018` pending push to hosted staging | `IMPLEMENTED AND AUTOMATED-TESTED` |
| R4.2 | — | Input validation (400) & rate limiting (429) | `security.ts`, `dev-api.ts`, `publish-pack/index.ts` | `security.test.ts` (3/3, **93.65% line cov**), `phase2-rbac.test.ts` | N/A | `IMPLEMENTED AND AUTOMATED-TESTED` |
| R4.3 | — | Password hashing, `.env` secrets, safe logs | `scryptSync`+`timingSafeEqual`, `SecureStore` (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`) | `scan-secrets.ts`: **0 findings / 59 files** | Keystore device check pending | `IMPLEMENTED AND AUTOMATED-TESTED` |
| R4.4 | 7 | Audit log (actor, role, action, target, result, reqId) | `0018_phase2_care_security.sql` (`private.write_audit`, forgery policy dropped) | `phase2-rbac.test.ts` + `rls_01..08` | N/A | `IMPLEMENTED AND AUTOMATED-TESTED` |
| R5.1 | — | English / Telugu / Hindi translations | `i18n/index.ts`, `care/index.tsx`, `rights.tsx` | `pack-sakhi.test.ts` (`missingTranslations() === []`) | Native-speaker TE/HI review pending | `PARTIALLY IMPLEMENTED` |
| R5.2 | — | TTS read-aloud with replay | `SpeakButton` (`expo-speech`), Web `speechSynthesis` | Typecheck + build verified | Real Android `te-IN`/`hi-IN` TTS check pending | `IMPLEMENTED AND AUTOMATED-TESTED` |
| R5.3 | — | 360px layout, ≥48dp targets, a11y | `base.css` (`@media max-width: 360px`, `textScale`), `shell.js` localized `aria-label`s, `v5.css` (`--muted: #6b5a6e`), `ui/index.tsx` (`minHeight: 48`) | **Lighthouse 12.8.2 Accessibility: 100/100 (`0` failed)** | Android Accessibility Scanner pending device | `PARTIALLY IMPLEMENTED` |
| R5.4 | 5 | Onboarding ≤5 steps, replayable | `onboarding.tsx` (5-step `QUICK`), `account.js` (5-step + Replay) | Typecheck + nav tests pass | Device walkthrough pending | `IMPLEMENTED AND AUTOMATED-TESTED` |
| NFR.1 | — | SOS < 5 s; offline-first except SMS | `scripts/perf-sos.ts`, `docs/evidence/perf-sos.json` | Logic init `max 0.461 ms`; API boot `3,158 ms` | Cold GPS fix + battery/RAM profiling pending | `IMPLEMENTED AND AUTOMATED-TESTED` |
| NFR.2 | — | Automated tests ≥60% coverage | `@vitest/coverage-v8@3.2.7`, `npm run test:coverage` | **870/870 PASS**, **96.51% line coverage** | N/A | `IMPLEMENTED AND AUTOMATED-TESTED` |
| NFR.3 | — | End-to-end integration test | `phase2-e2e.test.ts`, `phase2-rbac.test.ts` | PASS | Physical device E2E pending | `IMPLEMENTED AND AUTOMATED-TESTED` |
| NFR.4 | 4 | One-command setup, Docker, README | `setup.sh`, `start.sh`, `Dockerfile`, `docker-compose.yml`, `README.md` | `bash -n` OK; `/health` smoke OK (`3,158 ms`) | Docker daemon not installed on host | `PARTIALLY IMPLEMENTED` |

## Checked against the official PDF on the real phone, 20 Dec 2026 (OnePlus CPH2707, Android 17)

Source: HWA26-LD9B_Phase2_Requirements.pdf (4 pages). Automated: `npm run test:phase2` exit 0 (voice keyword 23/24 = 95.8 %,
0 false triggers / 15 negatives; danger signs 20/20; rights 17/20 = 85 %; SOS init p95 0.023 ms; core 680, web 22, admin 21,
mobile 54, vectors 236, db 60 tests — all pass).

| PDF check | On the phone | Status |
|---|---|---|
| R1.1 SOS by long-press | Hold 3 s on Home → SOS active (09:30, 09:39) | PASS |
| R1.1 spoken keyword, offline | Keyword engine tested (automated, 95.8 %); live voice-triggered SOS with data off not yet run on the phone (starts a real SOS, owner must be present) | PARTIAL |
| R1.1 5 power-button presses | Android reserves 5× power for its own Emergency SOS (which calls 112); the app offers tap-SOS-5× on its button and links to the phone's Emergency SOS settings | BLOCKED BY PLATFORM |
| R1.2 SMS with GPS to 3 contacts, no internet | Airplane mode: texts are queued, never claimed sent; the 112 dialler opens by itself. Only 2 trusted contacts are saved on this phone (3 needed); a live send with data OFF + SIM ON is not yet run | PARTIAL |
| R1.3 siren and fake call in one tap | Buttons present (automated); siren not sounded (volume rule) | PARTIAL |
| R1.4 ≥ 85 % on 20 tries, ≤ 1 false/hr (te + hi) | Transcript pipeline 95.8 %, 0/hr; 20 live spoken tries per language not yet recorded | PARTIAL |
| R2.1 pregnancy timeline, ANC, TT/Td (MCP) | Synthetic profile: 19w 1d, EDD 2027-05-15, ANC visits from the NHM schedule | PASS |
| R2.2 immunisation reminders 2 days before | Automated (`buildTwoDayVaccineReminders`, WorkManager); closed-app delivery on the phone not observed | PARTIAL |
| R2.3 danger check → "go to PHC now" + nearest PHC | "bleeding and swelling" → CRITICAL EMERGENCY "Call 108 & go to PHC / hospital now", Call 108 button, nearest PHC 4.8 km (marked not verified). Telugu: same result in Telugu, read aloud with te-in-x-tee-local | PASS |
| R2.4 ≥ 18/20 reviewed scenarios | Engine 20/20; faculty sign-off not on file | BLOCKED BY EXTERNAL APPROVAL |
| R3.1 ≥ 40 Q&A with sources | 50 pairs (automated) | PASS |
| R3.2/R3.4 answered offline | Airplane mode ON: DV protection order → PWDVA s.18 / s.12; maternity leave → 26 weeks, Maternity Benefit Act s.5; POSH committee → POSH Act s.4. Typed; voice input from a person not recorded | PASS (typed) / PARTIAL (voice) |
| R3.3 one-tap 181 / 112 / 1098 | Offline Rights Q&A screen shows the three buttons (not pressed, to avoid real calls) | PASS |
| R4.1–R4.4 roles, 403, 429, hashing, audit | Automated (rbac, security, rls tests); admin audit row for a moderation action seen in the portal | PASS (automated + demo portal) |
| R5.1 en / te / hi, no hard-coded English | Home and Care in Telugu. Fixed today: danger badge was English ("CRITICAL EMERGENCY") → now localised | PASS |
| R5.2 key alert read aloud | Danger alert spoken in Telugu (te-in-x-tee-local) | PASS |
| R5.3 360 px, no horizontal scroll | Display set to 945 px (= 360 dp at 420 dpi): Home, Protect, Safe Map, Sakhi, More, Care: 0 elements past the edge; restored to 1080×2378 | PASS |
| R5.4 onboarding ≤ 5 steps, replayable | Was 7 steps on Android → now 5 (language, contacts, PINs, permissions, summary); replayed from Settings → "Run onboarding again", 5 dots seen. Known issue: Google Password Manager sheet appears on the PIN step (dismissed, nothing used) | PASS (with known issue) |
| NFR.1 SOS < 5 s, offline except SMS | SOS screen up within the 3 s hold; app worked in airplane mode for zones, Sakhi, rights, care, cab photo | PASS |
| NFR.2/3 tests + coverage, e2e | `npm run test:phase2`; coverage report in PHASE2_COVERAGE_REPORT.md | PASS |
| NFR.4 one-command setup + README | `setup.sh` / `start.sh` / docker-compose; Docker not installed on this Mac | PARTIAL |

### Follow-up, 20 Dec 2026 (late morning)

| PDF check | What was done | Status |
|---|---|---|
| NFR.4 one-command setup | Fresh copy of the project (tracked + new files only, no `node_modules`, no `.env.local`): `./scripts/setup.sh` first FAILED on a type error in `packages/core/tests/everyday-talk.test.ts` → fixed → rerun exit 0 (env templates created, deps installed, typecheck, voice 23/24, maternal 20/20, rights 17/20, SOS perf). `./scripts/start.sh` brought up the local API (:54321) and web app (:5173, HTTP 200). Docker itself is still not installed on this Mac, so `docker compose up` remains unrun | PASS (script) / NOT TESTED (Docker) |
| R4 live demo on that API | Synthetic accounts: woman_user GET /api/me/pregnancy 200; trusted_contact same route 403; woman_user GET /api/admin/audit 403; unknown fields → 400; 25 rapid API calls → 20× 200 then 429 with `Retry-After: 60`; admin audit list 45 rows with action/target, no password or hash in the response; no password in the server log | PASS |
| R2.4 faculty review | Printable sign-off sheet with all 20 scenarios and the app's result: `docs/R2_FACULTY_REVIEW_SHEET.html` (print to PDF). Still needs a faculty member's signature | BLOCKED BY EXTERNAL APPROVAL |
| R1.1 five power presses | Unchanged: Android reserves 5× power for its own Emergency SOS (calls 112). Not intercepted by the app | BLOCKED BY PLATFORM |
| Onboarding Password Manager sheet | Left as is at the owner's request | KNOWN ISSUE |

### R1 live voice keyword SOS, 20 Dec 2026 (phone fully offline: airplane mode, Wi-Fi off, no active network)

| Try | Spoken by | Result | Status |
|---|---|---|---|
| Telugu "కాపాడండి" ×2 from the Mac speaker (macOS Geeta voice, 80 %) | synthetic | No countdown | FAIL (speaker playback) |
| Telugu "కాపాడండి" | the owner, live | SOS started by voice at 10:52:44 (history: "SOS via voice", location ±47 m), cancelled with the owner's PIN | PASS |
| Hindi "बचाओ" | the owner, live | SOS started by voice at 10:54:02 (history: "SOS via voice", ±53 m), cancelled with the owner's PIN | PASS |

One live try per language; the PDF's 20-try accuracy run (≥ 85 %) and the false-trigger-per-hour check still rely on the transcript evaluation (23/24, 0/hr). Volume: Mac 5 %, phone media 8/160 after the owner asked.

### NFR.4 Docker, 20 Dec 2026

Docker Desktop 29.10.2 (Compose v5.8.1) installed from desktop.docker.com (Docker Inc signature, Apple-notarized); the owner accepted the licence.
`docker compose up --build -d` on a clean copy of the project (tracked + new files only, no `.env.local`, no `node_modules`): image built, container `phase2-api` **healthy**.
Inside the container: woman_user 200, trusted_contact 403, woman_user on admin audit 403, unknown field 400, 22 rapid requests → 17× 200 then 429,
admin audit 200 with 50 rows (incl. `rate_limit.exceeded 429`), no password in the response, no password in the container log. Stopped with `docker compose down`. **PASS.**
Note: the repo has no `.dockerignore`, so building from a working folder copies its local `.env.local` and `node_modules` into the image (not changed, at the owner's request).

### iPhone and Apple Watch simulators, 20 Dec 2026

Release build (`xcodebuild … -scheme MOTHER001 -configuration Release`, same as `scripts/run-sim.sh`) exit 0, with `Watch/MotherWatch.app` inside.
iPhone 18 Pro Max (iOS 27.2): Home, Protect (readiness 80, PINs set, location/notifications/mic allowed, "SOS by SMS works without data"), Sakhi (answers on the phone in 15–43 ms with sources) — PASS.
Apple Watch Series 12 46 mm (watchOS 27.2), paired with that iPhone: "Protected · iPhone connected", Hold for SOS; page 2 Silent SOS, Medical SOS, Fake call, Walk With Me — PASS (no SOS pressed).
