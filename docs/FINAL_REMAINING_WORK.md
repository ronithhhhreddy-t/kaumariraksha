# MOTHER:001: remaining-work checklist (27 Nov 2026)

This checklist was written at the start of this phase from an audit of the repository, then updated as items closed.
Status words: **DONE** (implemented and checked as stated), **PARTIAL**, **OPEN**, **BLOCKED** (needs something we do not have).

## 1. Audit of the previous report (verified against code and test runs, not taken on trust)

| # | Claim in the previous report | Verified how | Result |
|---|---|---|---|
| 1 | Sakhi guide covers 56 entries (55 menu + Your account) | `APP_FEATURES` length test; `apps/mobile/tests/sakhi-guide.test.ts` ties it to `src/nav/config.ts` | ✅ true |
| 2 | Feature-id navigation, not routes | `tools.ts` enum = `FEATURE_IDS`; `runtime.ts` resolves through `routeForFeature` | ✅ true |
| 3 | Known Sakhi routing failures fixed | regression tests pass | ✅ true |
| 4 | App help in the library | `guide:<id>` chunks; `chunkById` test | ✅ true |
| 5 | "Ask Sakhi" on six screens | grep `AskSakhi` (now 8: + invites, scam) | ✅ true |
| 6 | Web feature-to-page map | `apps/web/src/pages/sakhi.js` `featureHref` | ✅ true |
| 7 | Invitation and acceptance workflows | code read + device check + live tests | ✅ true, **but a takeover hole existed in the backend** (fixed, §3) |
| 8 | Invitation staging tests 9/9 | re-run: 9/9 | ✅ true |
| 9 | Controlled logging (`log.ts`) | code read; redaction extended (§6) | ✅ true |
| 10 | No raw native errors on screens | code audit + device; more English/raw strings found and fixed (§5) | ⚠️ mostly true; residuals fixed |
| 11 | Scam highlighting + te/hi explanations | device; **verdict title/advice were English only** (fixed) | ⚠️ partly true; fixed |
| 12 | Core 285/285 | re-run: 285, now 294 after new tests | ✅ |
| 13 | Mobile and web unit tests pass | re-run | ✅ |
| 14 | Web production build | re-run | ✅ |
| 15 | Typechecks clean | re-run (core, mobile, admin) | ✅ |

Repository state: branch `main`, ~220 changed/untracked paths, **nothing committed** (no commit was requested).
Toolchain: Node 22 (`~/.local/node`), Xcode 27.2 with iPhone 18 Pro Max + Apple Watch Series 12 simulators, Android
emulator `Mother_Pixel` (API 36, arm64). **No physical iPhone or Android phone is connected.**

## 2. Checklist

| Item | Status | Evidence |
|---|---|---|
| Rebuild iOS (Release, simulator) with all changes | DONE | `xcodebuild … -configuration Release` exit 0, five builds this phase, the last after every fix |
| Rebuild Android (release APK) with all changes | DONE | `scripts/android.sh` exit 0, four builds |
| Verify new Sakhi features on iOS simulator | DONE | `docs/IOS_ANDROID_FINAL_VERIFICATION.md`, screenshots `docs/screenshots/final-verification/ios-*` |
| Verify on Android emulator | DONE | same doc, `android-*` screenshots |
| Physical devices | BLOCKED (hardware) | none connected: NOT TESTED |
| App-guide evaluation suite (56 entries + natural language) | DONE | `ml/eval/sakhi-guide/`, `docs/SAKHI_GUIDE_EVALUATION.md` |
| Second, untuned guide set | DONE | `set2.ts`, first run 25/32 recorded |
| Scam re-evaluation (13 categories, 5 language styles) | DONE | `ml/eval/scam/`, `docs/SCAM_DETECTION_FINAL_EVALUATION.md` |
| Guided setup tests | DONE (4 steps, see note) | tests in `sakhi-app-guide.test.ts`; PIN step is covered by onboarding, not by the Sakhi walk-through (see guide spec §5) |
| Logging and error review | DONE | `docs/LOGGING_AND_ERROR_HANDLING_FINAL.md` |
| Invitation security review with 2+ accounts | DONE | `server/supabase/live/invitation-security.test.ts` 9/9 after fix; `docs/CONTACT_INVITATION_SECURITY_VERIFICATION.md` |
| Regression run of all suites | DONE | §4 of the completion report |
| Optional features feasibility | DONE | `docs/OPTIONAL_FEATURES_FEASIBILITY.md` |
| Signed-in invitation flow tapped through on a device UI | OPEN (human) | the same code path is proven against staging by the live test; typing account passwords into the app UI was left to a person |
| Native-script (Telugu/Devanagari) typing on the iOS simulator | BLOCKED (tooling) | simulator refuses pasted non-ASCII text; native script was tested through the language switch and Ask Sakhi, and in unit/eval suites |
| Scam false warnings on safe messages ("Be careful" on 8/20) | OPEN | documented; needs a separate validation set before any threshold change |
| Guide misses in the untuned set (7/32) | OPEN | listed in `SAKHI_GUIDE_EVALUATION.md` |

## 3. Defects found and fixed in this phase

1. **Invitation takeover**: a leftover invitation link for an already-accepted contact let a stranger replace the
   contact. Fixed in migration `0011_invitation_no_takeover.sql` (applied to staging); live test now passes.
2. **"I am being attacked"** got a "are you safe?" question instead of an immediate SOS (first-person passive was not
   recognised). Fixed in `urgency.ts`, regression test added.
3. **Hindi "डर" (fear) matched inside "कैलेंडर" (calendar)**, so "where is the vaccine calendar" looked like danger.
   Fixed generally: short native-script forms must start a word (`lexicon.ts`).
4. iOS: the header **search field stayed in front** after Sakhi's Open action. Fixed (search cancelled first).
5. Two identical **"App help" chips** on each guide answer. Fixed (one source; label localised).
6. Guide said "tap Invite"; the real path is **Live tracking access → Send invite**. Fixed.
7. Invitation screen **back button read "(tabs)"** (raw route group). Fixed.
8. **English developer labels in Safe Mode** ("label:", "speaker:", "ignore", "Models", server-fallback text). Localised.
9. **Vaccination screen blank** without a child profile; English alerts/tags. Empty state + localisation.
10. **Scam verdict title/advice English** in Telugu/Hindi mode. `SCAM_TEXT_L` + test for every line.
11. Home readiness checklist labels English in Telugu/Hindi. Localised.
12. Sakhi routing gaps found by the guide evaluation (bare feature names, follow-ups, "Open SOS", Telugu/Hindi spellings).
13. A 14-hour-old **demo SOS** from an earlier emulator session was still active on Android; ended with the PIN (demo
    mode: nothing real was ever sent). See the completion report: long-running SOS has no automatic end by design.
