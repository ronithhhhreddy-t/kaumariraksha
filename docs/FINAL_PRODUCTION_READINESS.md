# Final production readiness: Phase 2

Date: 20 December 2026. Branch `v5-simpler-menu-theme`, uncommitted. Status words: PASS, PARTIAL, FAIL, BLOCKED, NOT TESTED.
Everything below was run in this session; nothing is carried over from a plan. Speech accuracy figures come from
synthetic audio and are labelled that way.

## Verdict

**Not ready for production.** Ready for a supervised demo on the test phone. What blocks production:

1. The SOS paths that send texts were not re-tested on the phone in Phase 2 (airplane-mode queue, Telugu help words,
   fake call, Sakhi voice). Each one waits for the owner to say "ready".
2. Telugu speech accuracy has only been measured on synthetic audio (paired recogniser 25/60 overall, 18/20 on clean speech).
   It has not been measured on real voices or real background noise.
3. Rides do not upload from the phone to the server, and migration 0020 is not on staging.
4. No clinician has reviewed the maternal or child content. No clinical approval is claimed.

## By area

| Area | Status | Evidence |
|---|---|---|
| Automated tests: core | PASS | 670/670 (45 files), including the new ride, care-plan, listen-state and SOS-network tests |
| Automated tests: mobile | PASS | 54/54, typecheck clean |
| Automated tests: admin | PASS | 20/20, typecheck clean |
| Automated tests: database (pgTAP + vitest) | PASS | 236 pgTAP, 60 vitest, including `rls_10_ride_evidence.sql` |
| Native unit tests (glint detector) | PASS | 6/6 |
| Code review (Open Code Review, delegated) | PASS | 23 Phase-2 files reviewed, 6 findings fixed. See ALIBABA_CODE_REVIEW_REPORT.md |
| SOS network check and queue (code) | PASS | Planner tests: queued in airplane mode, Wi-Fi note, emergency call only by a tap |
| SOS network check and queue (phone) | NOT TESTED | Needs the owner ready; real texts |
| Automatic emergency call | NOT IMPLEMENTED BY DESIGN | Android does not let an app place an emergency call on its own. The app opens the dialler with the number; she taps once |
| Offline Telugu hearing and speaking | PARTIAL | Model bundled and shown on the phone; listening on the phone NOT TESTED (can start an SOS) |
| Telugu help words, ≥ 85 % on 20 | PARTIAL | 18/20 on clean synthetic speech only |
| False triggers ≤ 1 per hour | NOT TESTED | Needs an hour of real background audio |
| Camera reflection scan | PARTIAL | Live preview and torch blinking PASS on the phone after a layout fix; real lens detection NOT TESTED. Never claims to find every camera |
| Cab Safety | PARTIAL | Plate check, start and arrival PASS on the phone; photo OCR with a real plate, texts to contacts and server upload NOT TESTED; upload not built |
| Sakhi listening states | PARTIAL | Reducer tested (6 tests); on-phone voice NOT TESTED |
| Maternal care | PASS on the phone (synthetic profile) | Three bugs found and fixed during the phone test. Clinical review NOT TESTED |
| Child care | PASS on the phone (synthetic child) | One bug found and fixed during the phone test. Clinical review NOT TESTED |
| Nearby government facilities | PARTIAL | Live TomTom data, "not verified", no ratings. No verified facility source exists yet |
| Database: migration 0020 | PARTIAL | Passes locally with RLS tests; not applied to staging (needs Supabase authorisation) |
| Admin: Cab rides page | PARTIAL | Builds and tests pass; shows a synthetic demo row until uploads exist |
| WhatsApp alerts | NOT TESTED | Needs a WhatsApp Business account on the server |
| Password manager sheet on new text fields | FAIL | Still offers the saved login on focus; harmless, tap Cancel |
| Retention job for ride photos | NOT TESTED | 180 days is documented in the migration; the job itself is not updated |

## Before a real launch

1. With the owner ready: airplane-mode SOS to one authorised test number, the Telugu help words and fake call, and Sakhi voice.
2. Record real Telugu, Hindi and English speakers (with consent) and an hour of background audio; publish the measured numbers.
3. Build the ride upload, apply 0020 to staging, and check the admin page with a real ride.
4. Have a clinician review the maternal and child text; get a verified list of PHC/CHC facilities for the target district.
