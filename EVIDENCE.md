# EVIDENCE — HWA26-LD9B · Kaumari Raksha (Project MOTHER:001)

Offline Telugu / Hindi voice safety and care companion for women. This file maps every Phase-2 "Done when" check (R1–R5, NFR)
to its **code**, **automated test**, **screenshot** and **demo-video segment**.

- Repository tag: `phase2-final`. One command runs every test: `npm run test:phase2` (exit 0).
- Full logs: [`docs/evidence/test-phase2.log`](docs/evidence/test-phase2.log), [`docs/evidence/test-coverage.log`](docs/evidence/test-coverage.log), [`docs/evidence/test-summary.txt`](docs/evidence/test-summary.txt), [`docs/evidence/r4-live-api-demo.txt`](docs/evidence/r4-live-api-demo.txt).
- Screenshots: `screenshots/`, submitted separately as **screenshots.zip** (kept out of git to keep the repo small; the paths below are inside that zip): `android/` (real phone, Android 17), `ios/` (iPhone 18 Pro Max simulator, iOS 27.2), `watchos/` (Apple Watch Series 12 simulator, watchOS 27.2), `admin-portal/`, `android-telugu-hindi/`, `android-extra/`, `tests/`.
- Personal data on the real-phone screenshots (owner name, contact names, location) is blacked out for blind evaluation. Every account in the tests is synthetic.

## Results at a glance (run on 20 Dec 2026)

| Measure | Target | Result |
|---|---|---|
| Voice SOS keyword detection, te / hi / en (R1.4) | ≥ 85 % on 20 tries | **23/24 = 95.8 %** (te 10/10, hi 9/10, en 4/4) |
| False triggers on normal talk (R1.4) | ≤ 1 per hour | **0 / 15 negative phrases (0 per hour)** |
| Danger-sign advice correct (R2.4) | ≥ 18 / 20 | **20 / 20** |
| Rights questions answered offline (R3.2) | ≥ 85 % on 20 | **17 / 20 = 85 %**, plus 2/2 out-of-scope questions correctly refused |
| Curated rights Q&A pairs with sources (R3.1) | ≥ 40 | **50** |
| SOS start time (NFR.1) | < 5 s | logic p95 **0.031 ms**; on the phone the SOS screen is up within the 3 s hold |
| Automated tests (NFR.2) | one command | **1 073 tests, 0 failed** (core 680 · web 22 · admin 21 · mobile 54 · Swift/TS vectors 236 · DB/RLS 60) |
| Line coverage, main logic `packages/core` (NFR.2) | ≥ 60 % | **96.97 %** lines, 85.05 % branches |
| Lighthouse accessibility, 360 px (R5.3) | ≥ 90 | **100 / 100**, 0 failed audits |
| Docker one-command start (NFR.4) | works | `docker compose up --build`: container **healthy** |

---

## R1 — Offline voice SOS (10 pts)

| # | Done when | Implementation | Automated test | Device / screenshot | Video |
|---|---|---|---|---|---|
| R1.1a | SOS by **long-press** | `apps/mobile/app/(tabs)/home/index.tsx`, `apps/mobile/app/(tabs)/protect/sos.tsx` (hold 3 s), `packages/core/src/agent/coordinator.ts` SOS coordinator | `packages/core/tests/voice-sos.test.ts`, `packages/core/tests/phase2-e2e.test.ts` | Real phone: hold 3 s on Home → SOS active. `screenshots/android/03-R1-sos-setup.png`, `screenshots/ios/03-R1-sos-setup.png` | R1 segment |
| R1.1b | SOS by **spoken keyword, recognised offline** | `packages/core/src/voice-sos.ts` (te "కాపాడండి", hi "बचाओ", en "help me"), Android `OfflineVoiceSos.kt` + `VoskTelugu.kt` (bundled Vosk offline Telugu model), iOS on-device speech | `voice-sos.test.ts` (10 tests), `ml/eval/voice-sos/eval.ts` | **Real phone in airplane mode, Wi-Fi off:** Telugu keyword started SOS (history "SOS via voice", ±47 m); Hindi keyword started SOS (±53 m); both cancelled with PIN. `screenshots/android/05-R1-voice-keyword-offline.png`, `07-R1-sos-history.png` | R1 segment (data off) |
| R1.1c | **5 power-button presses** | The app can't intercept the power button: Android reserves 5 presses for its own Emergency SOS (calls 112, shares location). `PowerButtonHelper.kt` opens that system setting and the guard notification tells her "Press the power button 5 times for SOS". Inside the app, **5 taps on the SOS button** also starts SOS | `apps/mobile/tests/*`, typecheck | `screenshots/android/04-R1-sos-triggers.png` ("Hold SOS for 3 s, or tap it 5 times") | R1 segment |
| R1.2 | **SMS with GPS to 3 contacts with no internet** | `SmsSender.kt` (Android `SmsManager`, sent/delivered intents), `selectEmergencyContacts()` (up to 3, de-duplicated) and SMS text with GPS link in `voice-sos.ts`, offline queue `engine.ts` | `voice-sos.test.ts`, `phase2-e2e.test.ts`, `server/supabase/tests/messaging.test.ts` | Real phone: SMS goes over the cellular radio with **mobile data off** (no internet used); in **airplane mode** texts are queued (never claimed sent) and the 112 dialler opens. `screenshots/android/06-R1-offline-sms-airplane.png` | R1 segment |
| R1.3 | **Siren and fake call in one tap** | `engine.ts` `startSiren/stopSiren`, `apps/mobile/app/fake-call.tsx`, Home/More one-tap entries | mobile unit tests | `screenshots/android/21-more.png` (Fake Call · Scream & Voice Alert), `screenshots/ios/22-more.png` | R1 segment |
| R1.4 | Keyword in **Telugu and Hindi ≥ 85 % on 20 tries, ≤ 1 false trigger / hour** | `voice-sos.ts` phrase matcher + sensitivity levels | `npm run eval:voice-sos` → **te 10/10, hi 9/10 (19/20 = 95 %)**, en 4/4; **0/15 false triggers** | Live phone: Telugu and Hindi keywords each triggered SOS offline. `screenshots/tests/NFR-test-suite-evals-coverage.png` | R1 segment |

Docs: [`docs/R1_OFFLINE_VOICE_SOS.md`](docs/R1_OFFLINE_VOICE_SOS.md), [`docs/R1_VOICE_DETECTION_EVALUATION.md`](docs/R1_VOICE_DETECTION_EVALUATION.md), [`docs/R1_SMS_HARDWARE_TEST.md`](docs/R1_SMS_HARDWARE_TEST.md).

## R2 — Maternal and child care tracker (9 pts)

| # | Done when | Implementation | Automated test | Device / screenshot | Video |
|---|---|---|---|---|---|
| R2.1 | Pregnancy timeline with **ANC visits and TT/Td** from the official **MCP card** | `packages/core/src/maternal.ts` (MCP Card / NHM schedule), `apps/mobile/app/(tabs)/sakhi/care.tsx`, migration `0018_phase2_care_security.sql` (`anc_visits`, `maternal_vaccine_schedules`, owner-only RLS) | `packages/core/tests/maternal.test.ts` (maternal.ts 90 % line coverage) | Phone: synthetic profile → 19 w 1 d, EDD 2027-05-15, ANC 1–4 dates. `screenshots/android/08-R2-maternal-child-care.png`, `screenshots/ios/09-R2-maternal-child-care.png` | R2 segment |
| R2.2 | Child immunisation schedule with **reminders 2 days before** each due date | `buildTwoDayVaccineReminders()` in `maternal.ts`, Android `VaccineReminderWorker.kt` (WorkManager), table `child_vaccine_events.reminder_at` | `maternal.test.ts` | `screenshots/android-extra/android-09-ask-sakhi-vaccines-hindi.png` | R2 segment |
| R2.3 | **Voice danger-sign check** (bleeding, swelling, fever, reduced movement) → "go to PHC now" + **nearest PHC** | `assessDangerSigns()` in `maternal.ts`, Danger Check tab in `care.tsx` (mic input + read aloud) | `maternal.test.ts` | Phone: "bleeding and swelling" → **"Call 108 & go to PHC / hospital now"**, Call 108 button, nearest PHC 4.8 km; the same result in Telugu, read aloud (te-IN) | R2 segment |
| R2.4 | Correct advice in **≥ 18 of 20** scenarios reviewed by faculty | `ml/eval/maternal-danger/run.ts` (20 scenarios S01–S20) | `npm run eval:maternal` → **20/20 PASS** | Printable review sheet for the faculty signature: [`docs/R2_FACULTY_REVIEW_SHEET.html`](docs/R2_FACULTY_REVIEW_SHEET.html) | R2 segment |

Docs: [`docs/R2_MATERNAL_CHILD_CARE.md`](docs/R2_MATERNAL_CHILD_CARE.md), [`docs/R2_DANGER_SIGN_EVALUATION.md`](docs/R2_DANGER_SIGN_EVALUATION.md).

## R3 — Rights and helpline guidance offline (7 pts)

| # | Done when | Implementation | Automated test | Device / screenshot | Video |
|---|---|---|---|---|---|
| R3.1 | **≥ 40 Q&A pairs** (DV Act, maternity benefit, POSH) **with sources** | `packages/core/src/data/rights-qa.ts`: **50 pairs** with act, section, source URL, `verifiedOn` | `rights-qa.test.ts` (100 % line coverage) | `screenshots/android/09-R3-rights-offline-qa.png` (All (50) · DV Act · Maternity · POSH · Cyber · Child · Police) | R3 segment |
| R3.2 | Voice questions answered offline, **≥ 85 % on 20** | `packages/core/src/rights-matcher.ts` (offline intent matching, abstains when unsure), Speak button uses the offline recogniser | `npm run eval:rights` → **17/20 = 85 %**, 2/2 out-of-scope refused | Phone, airplane mode: DV protection order → PWDVA s.18 / s.12; maternity leave → 26 weeks (Maternity Benefit Act s.5); POSH committee → POSH Act s.4 | R3 segment (offline) |
| R3.3 | **One-tap calls to 181, 112, 1098** | `apps/mobile/app/(tabs)/sakhi/rights.tsx`, `helplines.tsx` (`useDial()`) | `rights-qa.test.ts` | `screenshots/android/09-R3-rights-offline-qa.png` (181 · 112 · 1098 · 1930), `10-R3-helplines-181-112-1098.png` | R3 segment |
| R3.4 | Everything works **fully offline (airplane mode)** | Content bundled in the app (no network call); read aloud with on-device TTS | `phase2-e2e.test.ts` | Phone in airplane mode: all 3 questions answered, read aloud. `screenshots/android/22-offline-downloads.png` ("Built into the app (no download)") | R3 segment |

Docs: [`docs/R3_OFFLINE_RIGHTS_KNOWLEDGE.md`](docs/R3_OFFLINE_RIGHTS_KNOWLEDGE.md), [`docs/R3_40_PLUS_QA_SOURCES.md`](docs/R3_40_PLUS_QA_SOURCES.md).

## R4 — Role-based access, protection of location and health records (7 pts)

Live run on 20 Dec 2026 against the local API (`server/supabase/tests/local/dev-api.ts`, real migrations 0001–0018 on PGlite):
[`docs/evidence/r4-live-api-demo.txt`](docs/evidence/r4-live-api-demo.txt) · image `screenshots/tests/R4-roles-403-429-audit-live.png`.

| # | Done when | Implementation | Automated test | Evidence |
|---|---|---|---|---|
| R4.1 | Roles **woman user, trusted contact, admin**; wrong role → **403** | `dev-api.ts` `requireRole()`, HMAC-signed session token; Postgres RLS in `0002_rbac.sql` + `0018`; admin portal permissions `apps/admin/src/App.tsx` (`perm`) | `server/supabase/tests/phase2-rbac.test.ts`, RLS suites `rls_01…rls_10` | woman_user GET pregnancy **200**; trusted_contact same route **403**; woman_user on admin audit **403**; no token **401**. Portal roles: `screenshots/admin-portal/02-R4-users-and-roles.png` |
| R4.2 | **All inputs validated**; main endpoints **rate-limited (429)**; errors never crash | `packages/core/src/security.ts` (strict validators, unknown-field rejection), `public.rate_limit_hit()` SQL limiter, 64 KB body cap, generic 500 without stack traces | `security.test.ts` (93.65 % line coverage), `phase2-rbac.test.ts` | `{role:"admin"}` injection **400**; bad date **400**; lat=999 **400**; 25 rapid calls → 19 × 200 then **429** with `Retry-After: 60` |
| R4.3 | Passwords **hashed**, secrets **only in .env**, sensitive fields **not in responses or logs** | scrypt + random salt + `timingSafeEqual`; PINs as salted hashes; `SecureStore` (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`); `redactForLog()`; `.env*` git-ignored, `.env.example` templates only; `scripts/scan-secrets.ts` | `scan-secrets.test.ts`, `security.test.ts` | Response and server log contain **no password or hash**; secret scan of the repo: 0 real keys. `screenshots/android/14-R4-privacy.png` ("Stored only as a salted hash") |
| R4.4 | Critical actions in an **audit log with user, time, action**, viewable by admin | `private.write_audit()` (SECURITY DEFINER, clients can't forge rows), audit triggers on maternal / medical / child / contact tables, hash-chained admin viewer (`apps/admin/src/lib/audit.ts`, Audit page in `apps/admin/src/pages/care.tsx`) | `phase2-rbac.test.ts`, `rls_03_care_ai_admin.sql` | Admin GET `/api/admin/audit` → rows with `actor` (user id), `role`, `action`, `target`, `result`, `at`. 403 attempts and 429s are logged too |

Docs: [`docs/R4_ROLE_SECURITY_AUDIT.md`](docs/R4_ROLE_SECURITY_AUDIT.md), [`docs/SECURITY_REVIEW.md`](docs/SECURITY_REVIEW.md).

## R5 — Telugu and Hindi, accessible for rural women (5 pts)

| # | Done when | Implementation | Automated test | Device / screenshot | Video |
|---|---|---|---|---|---|
| R5.1 | All screens in **English, Telugu, Hindi** with a language switch | `packages/core/src/i18n/index.ts`, menu labels in 3 languages `apps/mobile/src/nav/config.ts`, web `apps/web/src/core/i18n.js` | `pack-sakhi.test.ts` (`missingTranslations() === []`), `apps/mobile/tests/web-parity.test.ts` | `screenshots/android-telugu-hindi/` (te/hi Home, SOS, Sakhi, Account); switch: `screenshots/android/17-R5-settings-language.png` | R5 segment |
| R5.2 | Key result / alert **read aloud** in the selected language | `SpeakButton` (`expo-speech`, te-IN / hi-IN), bundled voice prompts `apps/mobile/assets/voice/*-te/hi/en.m4a` | mobile tests | Phone: danger alert spoken in Telugu (te-IN voice). "Read aloud" buttons in `08-R2-…png`, `09-R3-…png` | R5 segment |
| R5.3 | **360 px** screen, no horizontal scroll; **Lighthouse ≥ 90** | `@media (max-width: 360px)`, 48 dp touch targets, text size A/A+/A++, reduce motion, vibration-only alerts | **Lighthouse 12.8.2 accessibility 100/100** (`docs/evidence/lighthouse-a11y.json`) | Phone at 360 dp width: Home, Protect, Map, Sakhi, More, Care: 0 elements past the edge. `screenshots/android/16-R5-accessibility.png` | R5 segment |
| R5.4 | Onboarding **≤ 5 steps**, **replayable** | `apps/mobile/app/onboarding.tsx` (5 steps: language, contacts, PINs, permissions, summary), Settings → "Run onboarding again" | nav tests | Phone: replayed, 5 progress dots seen | R5 segment |

Docs: [`docs/R5_LANGUAGE_ACCESSIBILITY.md`](docs/R5_LANGUAGE_ACCESSIBILITY.md), [`docs/PHASE2_ACCESSIBILITY_REPORT.md`](docs/PHASE2_ACCESSIBILITY_REPORT.md).

## NFR — Performance, automated tests, one-command setup (4 pts)

| # | Done when | Evidence |
|---|---|---|
| NFR.1 | **SOS within 5 s**; app works offline except SMS | `npm run perf:sos`: SOS init median 0.004 ms, p95 0.031 ms, max 0.479 ms ([`docs/evidence/perf-sos.json`](docs/evidence/perf-sos.json)). Phone in airplane mode: zones, Sakhi, rights, care and cab photo all work |
| NFR.2 | Tests cover Phase-2 code (**≥ 60 %**), one command | `npm run test:phase2` → 1 073 tests pass; `npm run test:coverage` → **96.97 % lines** of `packages/core` |
| NFR.3 | **End-to-end / integration** test of the main flow | `packages/core/tests/phase2-e2e.test.ts` (voice keyword → SOS → SMS to 3 contacts → audit), `server/supabase/tests/phase2-rbac.test.ts` (login → role → 403 → 429 → audit), Playwright web suite `docs/evidence/playwright/` |
| NFR.4 | **One-command setup** + README | `./scripts/setup.sh` then `./scripts/start.sh`, or `docker compose up --build` (container healthy, same 200/403/400/429 checks inside it). README: run steps, env vars, test commands, architecture |

## Code review and security pass (20 Dec 2026)

- The Phase-2 security code (`dev-api.ts`, `security.ts`, `0018_phase2_care_security.sql`, `voice-sos.ts`, `maternal.ts`, `rights-matcher.ts`) was reviewed with Alibaba **open-code-review** in delegation mode.
- One real defect was found and fixed: the API's audit rows had an empty actor because the session object had no `id`. They now carry the user id, which the live run above shows.
- Repo hygiene: a `.dockerignore` keeps `.env*` and `node_modules` out of images; pitch material and raw video are git-ignored; no keys are committed (only `.env.example` templates).
