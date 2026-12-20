# Missing Features, Incomplete Integrations & Known Bugs

**Audit date:** 2026-12-19 · Honest list from actual source code and live OnePlus Nord 5 inspection.

## P0 — Critical / Blocking Release Sign-Off
1. **Android Acoustic Scream/Sound ML Classifier (NOT IMPLEMENTED on Android):**
   - **Where:** `apps/mobile/src/sos/safemode.ts`, `apps/mobile/modules/mother-native/android/`.
   - **Reality:** iOS has `SafeModeListener.swift` (Apple `SoundAnalysis` + `MotherKWS.mlmodelc`). Android now has **offline speech SOS** (`OfflineVoiceSos.kt`: Telugu/Hindi/English keywords + secret code word) and **accelerometer shake/fall**, **but NO acoustic scream/glass-break ML model**.
   - **Recommended fix:** Add a lightweight Android `AudioRecord` RMS/scream-band heuristic or `TFLite` / `YAMNet` model in a follow-up build when acoustic-only scream detection is needed alongside speech SOS.
2. **Offline Generative LLM AI (NOT BUNDLED):**
   - **Where:** `packages/core/src/sakhi/providers.ts`.
   - **Reality:** Offline Sakhi is **agentic/RAG + rules + templates** (`ON_DEVICE = text.template`). Free-form generative LLM (`sakhi-generate`) is **cloud-only**, opt-in, and requires internet + server API key.
3. **Physical OnePlus Nord 5 Interactive Trials (PENDING):**
   - Installed APK **is live and verified crash-free (`pid 31131`, `698 ms`, `153 MB PSS`, all 5 key perms granted)**, **but**: 20+ real-speaker TE/HI mic trials, 3-SIM cellular SMS send/delivery test, airplane-mode failure screenshot, post-reboot WorkManager check, and 30-min battery delta still need human execution.
4. **Faculty Medical Approval & Unverified PHC Pins (`BLOCKED BY EXTERNAL APPROVAL`):**
   - **Where:** `packages/core/src/data/health.js`, `packages/core/src/data/help-points.js`, `docs/PHASE2_MEDICAL_REVIEW_STATUS.md`.
   - **Reality:** Automated rule engine passes **20/20**, but written faculty sign-off is blank and PHC/Anganwadi coordinates are demo pins (`verified: false`).

## P1 — High Priority
5. **Migration `0018_phase2_care_security.sql` not yet pushed to hosted staging:** Verified locally on PGlite (**204/204**); needs owner approval to apply to staging (never touch production).
6. **Hardcoded English remnants on Web secondary pages:** `apps/web/src/pages/home.js`, `settings.js`, and `account.js` still have untranslated English body text despite core i18n passing `missingTranslations() === []`.
7. **Admin Portal partially demo-backed:** `apps/admin/src/pages/care.tsx` (`Users`, `Asha`, `ChildSafety`, `Insights`, `Support`) and `trust.tsx` (`Content`/`Bulletins` writes, `Packs` signing) use demo helpers; `break-glass` Edge Function referenced in UI does not exist.
8. **Duplicate corpus IDs in Sakhi knowledge base:** `guide:missing-child`, `guide:safety-plan`, `guide:cab` collide between `EXTRA` and `APP_FEATURES` in `packages/core/src/sakhi/knowledge.ts`.
9. **No bundled `vosk` / `sherpa-onnx` offline ASR packs (`VOICE_PACKS = []`, `RUNTIME = false`):** Android relies on OS `SpeechRecognizer` (`EXTRA_PREFER_OFFLINE=true`), so the user must download Android's `te-IN` / `hi-IN` offline speech packs once in Settings.
10. **On-phone `safe-mode.tsx` banner fix not yet rebuilt into installed APK:** Source updated on Mac (`safe-mode.tsx`); rebuild when convenient to replace the older banner text on `555e2e1f`.

## P2 — Medium / Low Priority
11. **Docker Desktop unavailable on host:** `Dockerfile` and `docker-compose.yml` are written, not executed.
12. **Android Accessibility Scanner & native-speaker TE/HI review:** Pending manual execution.
13. **WhatsApp & live streaming map links require internet:** Inherent platform requirement (SMS + GPS coordinates + offline Sakhi/Care/Rights/Fake Call/Siren/Disguise work offline).
14. **Direct 5× power-button interception (`BLOCKED BY PLATFORM`):** Android forbids ordinary apps from intercepting the power button; compliant Safety Center settings link is provided in `PowerButtonHelper.kt`.
15. **Root-portal URLs in `rights-qa.ts`:** Some acts still link to `indiacode.nic.in`/`labour.gov.in`/`ncw.nic.in` root portals (PWDVA, BNS, SHe-Box, Cybercrime, NALSA, Mission Shakti, Tele-MANAS have direct URLs).
16. **Setup checklist host tools missing:** `docker`, `k6`, `locust`, `postman`, `lighthouse` (run via `npx --yes lighthouse@12`) are not globally installed on this Mac; other team laptops are unverified.
