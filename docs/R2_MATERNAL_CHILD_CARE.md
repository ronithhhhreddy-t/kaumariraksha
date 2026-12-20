# R2 — Maternal & Child Care Tracker

## Sources & Versioning
- **Primary source:** MoHFW / MWCD Mother and Child Protection (MCP) Card & NHM ANC Guidelines (`MCP-Card-2018-NHM / NIS-2026`)
- **URL:** https://nhm.gov.in/New_Updates_2018/NHM_Components/Immunization/Guildelines_for_immunization/MCP_Card_English_version.pdf
- **Verified on:** `2026-11-24`
- **Medical disclaimer:** Personal schedules must follow the user's doctor, ANM, or healthcare provider. The app is not a substitute for medical care.

## Implemented Components
- **Core logic (`packages/core/src/maternal.ts`)**:
  - `calculatePregnancyProfile()` — LMP or EDD → gestational weeks, gestational days, trimester, days remaining, **4 ANC visits** (with recommended tests), **3 TT/Td vaccines** (`Td-1`, `Td-2`, `Td-Booster`), and **IFA / Calcium** supplement guidance.
  - `buildTwoDayVaccineReminders()` — India National Immunization Schedule (birth → 16 yrs) generating local reminders **2 days before** each ungiven vaccine in `en`/`te`/`hi`.
  - `assessDangerSigns()` — Deterministic rule engine (no LLM) covering bleeding, swelling, fever, reduced fetal movement, severe headache, blurred vision, convulsions, breathing difficulty, severe belly pain, water leaking, and prolonged labour (>12 h). Supports `yes`/`no`/`unsure`, escalates combinations (e.g., headache + swelling), never falsely reassures `unsure`, returns nearest PHC + one-tap call (`108` or `102`) + TTS summary.
- **Mobile UI (`apps/mobile/app/(tabs)/care/index.tsx`)**: Pregnancy timeline, Child profiles & explicit vaccine check-off, Danger-sign check with text quick-match & `SpeakButton` TTS.
- **Web PWA UI (`apps/web/src/pages/phase2.js`, `#/care`)**: Full parity offline care page with TTS.
- **Android Local Scheduling (`VaccineReminderWorker.kt`)**: WorkManager unique work requests (`ExistingWorkPolicy.REPLACE`) surviving app updates and reboots; falls back to `expo-notifications` on iOS.
- **Database (`server/supabase/migrations/0018_phase2_care_security.sql`)**: Forward-only `anc_visits`, `maternal_vaccine_schedules`, and `child_vaccine_events` tables with strict owner-only RLS and metadata-only audit triggers.

## Verification
- `packages/core/tests/maternal.test.ts`: PASS
- `ml/eval/maternal-danger/run.ts`: **20 / 20 PASS**
- `npm run test:db` (migration `0018` + RLS): **204 / 204 PASS**
