# MOTHER:001 — Test report (v3.0.0, 24 Nov 2026)

Honest status: what was run, on what, and where targets were **missed**.

## 1. Automated tests

| Suite | Where | Result |
|---|---|---|
| Core logic (Vitest) — 28 original web tests + 98 new: fusion v2, PIN rules / throttle / duress, SMS builder, ladder, arrival timer, SOS coordinator (all triggers, countdown, cancel, duress fake-cancel, ladder timing, queue / retry, re-plan, resume after kill, 10 network / battery plans, **LLM cannot trigger / cancel**), signed packs (tamper, downgrade, rollback), Sakhi grounding + citation post-check, WebCrypto ↔ portable crypto compatibility, i18n completeness | `packages/core` | **126 / 126 pass** |
| Web app wiring (Vitest) | `apps/web` | 1 / 1 pass |
| Admin portal (Vitest): audit hash chain (edit / delete detected), k-anonymity, two-person approval, RBAC scope, pack sign / tamper / rollback | `apps/admin` | **9 / 9 pass** |
| WatchCore (XCTest, shared JSON vectors from the TS core): fusion, SMS text, PBKDF2 byte-equality, throttle + duress, ladder | `apps/mobile/targets` (`swift test`) | **5 / 5 pass** |
| RLS tests (pgTAP) | `server/supabase/tests/rls_test.sql` | **written, not run** (no local Postgres / Docker on this Mac) |
| Maestro E2E / Playwright / Lighthouse | — | **not done** |

## 2. Builds

| Build | Result |
|---|---|
| iOS app + embedded Apple Watch app + complications, Debug and Release, iOS Simulator (iPhone 18 Pro Max, iOS 27.2) | ✅ builds; launches; onboarding and all 5 tabs render (screenshots verified) |
| Watch app alone (`MotherWatch`, watchOS 27.2 simulator) | ✅ builds |
| Web PWA (`apps/web`, Vite) | ✅ builds; all 47 routes render with no console errors |
| Admin portal (`apps/admin`, Vite) | ✅ typechecks and builds |
| Android | not built (planned) |
| Real iPhone / Apple Watch | not tested (needs a signing team) |

## 3. On-device AI — evaluation

### 3.1 Keyword spotting — MotherKWS (Create ML sound classifier, ml/kws)
Data: 10,797 training clips / 1,289 test clips, all **synthetic** (macOS system voices incl. Telugu “Geeta”,
Hindi “Lekha”, Indian-English voices, a whisper voice) mixed with synthesised noise. Test voices (Rishi, Moira,
Tessa, Vani) were never heard in training.

| Condition (held-out voices) | Keyword recall | Target |
|---|---|---|
| clean | 68 % (71/104) | — |
| 10 dB SNR (traffic) | 61 % (63/104) | ≥ 90 % ❌ |
| 0 dB SNR | 54 % (56/104) | — |
| muffled (pocket / cloth) | 37 % (38/104) | — |
| far-field + reverb | 55 % (57/104) | — |
| False accepts on non-keyword speech | **6.2 % of 769 clips** | ≤ 1 per 10 h ❌ |

**Targets missed.** Mitigation in the app: the model is only an extra signal at a high threshold (0.85), the
on-device speech recogniser + fuzzy matcher do the main keyword work, and every voice trigger goes through
the 10 s cancellable countdown. Next step: consented volunteer recordings (Telugu / Hindi / English, ages,
whispered, crying, muffled) — the dataset builder and trainer are ready for them.

### 3.2 Distress sounds
Apple's built-in SoundAnalysis classifier (303 classes) mapped to scream / shout / glass / impact / gunshot /
cracker / baby_cry / speech / music, plus the speaker-likeness rule. **Not separately evaluated** (no
licensed recorded test set yet). Replay-attack (TV / phone speaker) model: **not trained** — the rule is used.

### 3.3 Text models (ml/text — trained with the same featurizer the apps run)
Test = templates held out from training (stricter than a random split) + hand-written scenarios.

| Model | Model alone (held-out templates) | System as shipped (model + rules) | Scenarios |
|---|---|---|---|
| Scam classifier (8 classes) | 47 % accuracy (en 78 %, hi 0 %, te 17 %) | scam detected 38 %, safe messages flagged 20 % | 5 / 5 |
| Danger-sign parser (20 MCP signs) | sign recall 22 % | **red-card recall 95.7 %** ✅ (target ≥ 95 %), exact-sign recall 87 %, false red card on “none” sentences 75 % (over-warns, by design) | 4 / 5 (missed “bachche ki saans bahut tez” → fixed list needed) |
| Sakhi intent (12 classes) | 57 % (en 67 %, hi 33 %, te 50 %) | 65 % | 5 / 5 |

**Scam and intent miss targets on unseen phrasings**, especially Hindi / Telugu: the template set is too
small. Shipping as beta with rules on top; the rules can only raise a scam warning, never lower it.

### 3.4 Sakhi (grounded answers) — rules + retrieval
Unit-tested: DV question in English and Telugu cites PWDVA; out-of-scope → “I don't know” + 181 / 15100;
urgent danger → SOS countdown; an LLM answer citing a chunk that wasn't retrieved is rejected; answers that
discourage calling for help are blocked. **No on-device LLM ships** (LoRA fine-tune needs a GPU — script in
ml/sakhi-llm, not run). Citation-correctness ≥ 95 % holds trivially for the extractive answers.

### 3.5 Scenario set (6.9)

| Scenario | Result | How |
|---|---|---|
| “Kapadandi” while running, wind noise | ⚠️ partial | KWS 54–61 % in noise; speech recogniser primary |
| Whispered “Bachao”, phone in pocket | ⚠️ weak | KWS 37 % muffled |
| Code word said calmly on a call | ✅ | `detectVoiceSos` unit test |
| TV serial scream in a living room | ✅ no trigger | fusion speaker penalty (unit test + in-app scene) |
| Telugu movie fight on a phone speaker | ✅ no trigger | unit test |
| Real scream + phone shaking at night | ✅ countdown | unit test |
| Baby crying | ✅ no safety SOS | unit test |
| Festival crackers (festival mode) | ✅ no trigger | unit test |
| Argument + glass breaking at home | ✅ check-in, then countdown | unit test |
| Fall from scooter + no movement | ✅ check-in → medical SOS (108) | unit test |
| Jogging with high HR | ✅ no trigger | unit test (TS + Swift vectors) |
| Digital-arrest call, Hindi | ✅ scam | scenario |
| Sextortion WhatsApp, English | ✅ sextortion | scenario |
| Real bank OTP | ✅ safe | scenario |
| “My husband hits me” in Telugu | ✅ cites PWDVA, 181, safety plan | unit test |
| “Scheme for my second daughter?” | ✅ PMMVY second-girl rule | unit test |
| Out-of-scope question | ✅ “I don't know” + helpline | unit test |

## 4. Critical situations (Phase 11)
See docs/CRITICAL_TESTS.md for the manual scripts. Status: ✅ automated test · 🧪 manual on simulator · ⏳ not yet.

| # | Situation | Status |
|---|---|---|
| 1 | No data, weak signal | ✅ planner + retry tests |
| 2 | No signal at all | ✅ queue tests · BLE relay Android-only ⏳ |
| 3 | 2G | ✅ lite payload + 9 s timeout in plan |
| 4 | Battery ≤ 15 % / ≤ 5 % | ✅ |
| 5 | Phone locked | 🧪 widget/Shortcuts on watch; iOS limits documented |
| 6 | App killed mid-SOS | ✅ RESUME test |
| 7 | Phone snatched | ✅ evidence chunks every 15 s (code); ⏳ device test |
| 8 | Coercer forces cancel | ✅ duress fake-cancel (TS + Swift) |
| 9 | Can't speak | ✅ tap replies on SOS sheet / check-in |
| 10 | Can't see / hear / read | 🧪 voice prompts (synthesised clips), haptic-only mode |
| 11 | Unconscious after fall | ✅ |
| 12 | Pregnancy emergency | ✅ 102 / 108 routing |
| 13 | Child lost | web finder page ✅ (existing) |
| 14 | TV / festival noise | ✅ |
| 15 | Exercise / panic | ✅ |
| 16 | GPS unavailable | ✅ last-known fix labelled |
| 17 | Model missing | ✅ rules fallback everywhere |
| 18 | PIN brute force | ✅ throttle; duress never locks out |
| 19 | Airplane mode by attacker | ✅ queue persists |
| 20 | Contact doesn't respond | ✅ ladder |
| 21 | Telugu-only user | 🧪 all shared strings te/hi/en; screen copy mostly translated |
| 22 | Low-end phone | ⏳ not measured |

## 5. Not measured yet
Battery drain per hour (Safe Mode, Walk Home with / without keyword listening), cold start time, model
memory, Lighthouse, VoiceOver full pass. They need real devices.
