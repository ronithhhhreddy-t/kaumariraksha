# Phase-2 Final Demo & Release Checklist

**Branch:** `v5-simpler-menu-theme` · **Target tag:** `phase2-final` (**DO NOT TAG OR PUSH UNTIL OWNER AUTHORIZES.**)

## Verified Gates (Completed Today — 2026-12-19)
- [x] **870 / 870** local automated tests PASS (`core` 534, `web` 22, `admin` 20, `mobile` 33, DB/RLS 204, server/RBAC 57)
- [x] **75 / 75** live Supabase **staging** tests PASS (`npm run test:live`)
- [x] **96.51%** formal V8 line coverage on `@mother/core` (`≥ 60%`)
- [x] **Lighthouse 12.8.2 Accessibility: 100 / 100** (`0` failed audits; after `--muted` contrast fix)
- [x] Web `textScale` (`A/A+/A++`) + localized shell `aria-label`s + `360px` CSS verified
- [x] `eval:voice-sos`: **23/24 (95.8%)**, **0/hr** false triggers (transcript pipeline)
- [x] `eval:maternal`: **20/20** deterministic scenarios PASS
- [x] `eval:rights`: **50 curated pairs**, **17/20 (85.0%)**, **2/2** out-of-scope abstention
- [x] Secret scan (`apps/web/dist`, `apps/admin/dist`): **0 findings / 59 files**
- [x] Local API cold boot `/health`: **3,158 ms** · `bash -n setup.sh start.sh` OK
- [x] Emulator (`emulator-5554`, Android 16) cold start **`698 ms`**, **`203.3 MB PSS`**

## Remaining Release-Gate Items (Must Stay Pending Until Executed)
- [ ] Rebuild Android APK (`npm run android`) so `RECORD_AUDIO` and `SEND_SMS` are active in the installed binary
- [ ] Physical **OnePlus Nord 5** verification (`HW-01`–`HW-12` in [PHASE2_HARDWARE_VERIFICATION.md](./PHASE2_HARDWARE_VERIFICATION.md))
- [ ] Written **faculty medical sign-off** ([PHASE2_MEDICAL_REVIEW_STATUS.md](./PHASE2_MEDICAL_REVIEW_STATUS.md))
- [ ] Local **PHC pin verification** (currently demo pins, `verified: false`)
- [ ] **Native Telugu/Hindi** review + Android TTS playback check + **Android Accessibility Scanner**
- [ ] Apply migration `0018_phase2_care_security.sql` to **staging** (with owner approval; never touch production)
- [ ] **Docker Compose** execution on a host with Docker Desktop installed
- [ ] Record 3-minute final demo video (Demo Mode, synthetic contacts, never auto-dial `112`)
- [ ] Owner authorization to commit, tag `phase2-final`, and push
