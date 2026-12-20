# Complete Application Audit — Kaumari Raksha (MOTHER:001)

**Phase-2 hackathon · HWA26-LD9B · HWA26-LD9B · HWA26-LD9B**  
**Audit date:** 2026-12-19  
**Branch:** `v5-simpler-menu-theme` (preserved, uncommitted; **no push or `phase2-final` tag created**)  
**Physical device audited:** OnePlus Nord 5 (`555e2e1f`, model `CPH2707`, **Android 17 / SDK 37**)  
**Emulator audited:** `emulator-5554` (`sdk_gphone64_arm64`, Android 16 arm64)

## Overall Audit Result
The core architecture (`@mother/core`, Expo SDK 58 / RN 0.88 mobile app, Vite PWA web app, React/TS admin portal, Supabase staging + local PGlite API with migrations `0001`–`0018`) is **genuinely implemented, integrated, and heavily tested**. It is **NOT** a mock UI prototype.

However, an honest release audit identifies specific **platform, hardware-trial, external-approval, and minor parity gaps** that prevent declaring 100% completion across all 42 points (detailed in `MISSING_FEATURES_AND_BUGS.md`).

## Repository Areas Inspected End-to-End
- **Mobile (`apps/mobile/`):** `app.config.ts`, `AndroidManifest.xml`, `modules/mother-native/android/*.kt` (`MotherNativeAndroidModule`, `SmsSender`, `OfflineVoiceSos`, `AndroidDictation`, `PowerButtonHelper`, `VaccineReminderWorker`, `BleTrackerScanner`, `RelayRadio`, `TextReader`), `src/sos/{engine,safemode}.ts`, `src/sakhi/{runtime,voice}.ts`, `src/platform/{auth,voice-packs}.ts`, `app/(tabs)/{home,protect,care,sakhi,more}`, `app/{onboarding,sos,fake-call,disguise}.tsx`.
- **Shared Core (`packages/core/`):** `voice-sos.ts`, `maternal.ts`, `rights-qa.ts`, `rights-matcher.ts`, `security.ts`, `agent/{coordinator,planner,types}.ts`, `sakhi/{brain,orchestrator,grounding,sources,providers,app-guide}.ts`, `i18n/index.ts`.
- **Web PWA (`apps/web/`):** `src/pages/{phase2,settings,account}.js`, `src/components/shell.js`, `src/styles/{base,v5}.css`, `src/{nav,routes}.js`, built `dist/`.
- **Admin Portal (`apps/admin/`):** `src/App.tsx`, `src/pages/ai.tsx`, `src/lib/rbac.ts`, built `dist/`.
- **Backend & DB (`server/supabase/`):** migrations `0001`–`0018`, `functions/publish-pack/index.ts`, `tests/local/dev-api.ts`, `tests/phase2-rbac.test.ts`, `live/*.test.ts`.
- **Scripts & Setup:** `scripts/{android,setup,start,perf-sos,scan-secrets}.*`, `Dockerfile`, `docker-compose.yml`, `README.md`.

## Verified Runtime & Automated Evidence (2026-12-19)
| Layer | Command / Source | Result |
|---|---|---|
| `@mother/core` unit + E2E | `npm run test:coverage` | **534 / 534 PASS · 96.51% line cov** (`83.94%` branches) |
| `@mother/web` unit | `npm run test -w @mother/web` | **22 / 22 PASS** |
| `@mother/admin` unit | `npm run test -w @mother/admin` | **20 / 20 PASS** |
| `@mother/mobile` unit | `npm run test -w @mother/mobile` | **33 / 33 PASS** |
| Local DB migrations `0001`–`0018` + RLS | `server/supabase/tests/local/run.ts` | **204 / 204 PASS** |
| Server / RBAC integration | `vitest run --dir server/supabase/tests` | **57 / 57 PASS** (`200/201/400/403/429` + audit log) |
| **Live Supabase staging** | `npm run test:live` | **75 / 75 PASS** (all 8 suites) |
| **Lighthouse 12.8.2 Accessibility** | `docs/evidence/lighthouse-a11y.json` | **100 / 100 (`0` failed audits)** |
| **R1.2 Transcript Eval** | `ml/eval/voice-sos/eval.ts` | **23 / 24 (95.8%) · 0/hr false triggers** (NOT live mic) |
| **R2.4 Rule Engine Eval** | `ml/eval/maternal-danger/run.ts` | **20 / 20 PASS** (faculty sign-off PENDING) |
| **R3.1 Offline Rights Eval** | `ml/eval/rights-qa/run.ts` | **50 curated pairs · 17/20 (85.0%) · 2/2 abstention** |
| **Secret scan** | `scripts/scan-secrets.ts` | **0 findings / 59 built files** |
| **OnePlus Nord 5 (`CPH2707`, Android 17)** | `adb -s 555e2e1f` | Cold start **`698 ms`**, **`153,221 KB` PSS**, **7/7 routes alive (`pid 31131`), 0 crashes**, all 5 key permissions granted (`POST_NOTIFICATIONS`, `ACCESS_FINE_LOCATION`, `ACCESS_BACKGROUND_LOCATION`, `SEND_SMS`, `RECORD_AUDIO`), [nord5-home.png](./evidence/nord5-home.png) |

## Real Bugs Found & Fixed During Audit Passes
1. **R8/ProGuard Release crash on OnePlus Nord 5** (`WorkDatabase_Impl` stripped) → fixed in `consumer-rules.pro` & `proguard-rules.pro`; verified live (`pid 31131`, 0 crashes).
2. **Secret code word triggered loud SOS instead of silent SOS** → fixed `coordinator.ts:72` and `safemode.ts:101`.
3. **Android `RECORD_AUDIO` stripped by `expo-image-picker` `microphonePermission: false`** → fixed in `app.config.ts` & manifest.
4. **Empty ASCII normalization caused 3 false triggers in `matchSosPhrase()`** → fixed `alAscii.length >= 4` guard (`3/15 → 0/15`).
5. **`selectEmergencyContacts()` stopped before reporting trailing invalid contacts** → fixed.
6. **`audit_log` allowed arbitrary authenticated client inserts (`0003_audit.sql`)** → dropped in `0018_phase2_care_security.sql`.
7. **`audit_sensitive_row()` trigger assumed PK `id` instead of `user_id` on `maternal_profiles`** → fixed with `to_jsonb`.
8. **`scam.tsx` bypassed Demo Mode guard on `tel:1930`** → switched to `useDial()`.
9. **Web Lighthouse contrast (`#9a8a9c → #6b5a6e`)** → improved score `96 → 100`.
10. **`mobile-auth.test.ts` missing `WHEN_UNLOCKED_THIS_DEVICE_ONLY` mock** → fixed (`75/75` staging pass).
11. **`safe-mode.tsx` still showed outdated "sound and voice listening are not available yet" banner on Android** → updated to show real Android offline voice SOS transcript & honest SoundAnalysis note.
12. **Fake Call lacked `mic_off` Material icon & TTS fallback** → added `mic_off` to `material.ts` and TTS fallback in `fake-call.tsx`.

## Final Verdict
**`READY WITH DOCUMENTED LIMITATIONS`** (see [FINAL_RELEASE_VERDICT.md](./FINAL_RELEASE_VERDICT.md)).
