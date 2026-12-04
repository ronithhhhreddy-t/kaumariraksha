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
| Native Liquid Glass tab bar (iOS 27.2 simulator) | ✅ glass capsule (4 tabs) + separate Sakhi search circle, minimises on scroll, bottom SOS accessory, Telugu labels |

## 2b. iPhone ↔ Apple Watch round trip (simulators, 24 Nov 2026)

Pair: iPhone 18 Pro Max (iOS 27.2) ↔ Apple Watch Series 12 46 mm (watchOS 27.2), Release build, demo mode,
Telugu UI. Watch actions use the demo-only launch hooks in docs/WATCH_CRITICAL_TESTS.md (they call the same
`SosController` code as the ring). Evidence: both system logs (`in.mother001.watch`, `[mother-sos]`) and
screenshots. No real number was dialled or messaged.

| # | Test | Result |
|---|---|---|
| R1 | SOS on the watch → iPhone | ✅ iPhone SOS sheet in ~2 s, source=watch; watch “Sent to your iPhone”, then the iPhone's steps |
| R2 | iPhone app killed mid-SOS, reopened | ✅ the same incident resumes; the watch keeps showing it |
| R3 | Cancel on the iPhone with 1234 | ✅ cancelled on both |
| R4 | Watch PIN 9999 (coercer) | ✅ watch shows “SOS cancelled”; the iPhone incident stays active and silent and also shows “cancelled” |
| R5 | Stop a silent SOS later | ✅ SOS history → “Private: check with PIN” → 1234 → “I'm safe — stop it”; 9999 there changes nothing |
| R6 | Hold SOS on the iPhone → watch | ✅ watch shows the live steps in Telugu, same timer (±1 s) |
| R7 | Cancel on the watch with 1234 | ✅ iPhone incident cancelled |
| R8 | iPhone shut down, SOS on the watch | ✅ WatchConnectivity still said “reachable” (stale); no ack in 5 s → “Queued”, call buttons, no-server notice |
| R9 | iPhone booted and app opened after R8 | ✅ the queued SOS arrived; exactly **one** incident (source=watch) |
| R10 | Watch app opened while an iPhone SOS runs, then cancel 1234 on the watch | ✅ `status.request` sent on activation; the SOS shows on the watch 3.4 s later; the cancel reached the iPhone in 0.3 s |

Bugs these runs found, all fixed:
1. WatchConnectivity rejected phone messages containing `null` (`WCErrorCodePayloadUnsupportedTypes`) → payloads
   are cleaned to property-list types.
2. The watch asked for notification and location permission at launch; the system prompt made the app inactive
   and broke messaging → a contextual “Allow alerts & location” button; nothing is asked during an SOS.
3. **Security:** the watch could not decode the phone's context (PBKDF2 iterations arrived as a decimal), so it
   silently had no PIN records and its cancel accepted any digits → tolerant decoding, and with no PIN records
   the watch now refuses to cancel (“Cancel on your iPhone”).
4. `sos.status` updates were de-duplicated by incident id, so the watch froze on the first one → snapshots are
   always applied, and a trailing push makes sure the final state arrives.
5. The phone pushed a status every second → only when something visible changes.
6. After the iPhone died, WatchConnectivity kept reporting it reachable and the watch waited → 5 s ack watchdog,
   then queue + fallbacks.
7. The simulator reports battery −1, which was read as a flat battery → ignored.
8. The Telugu SOS ring title was cut off → two lines + scaling.
9. A duress (silent) SOS could not be stopped later → private PIN check in SOS history.
10. “SOS SOS active” (the `sos` symbol repeated the word), repeated audio-chunk lines pushing the steps off the
    watch screen, and three English watch strings → beacon symbol, one line per action, te / hi / en strings.
11. A watch app opened mid-SOS showed the idle screen until the next change on the iPhone → the watch sends
    `status.request` when it connects and the iPhone answers at once.

Not covered on the simulator: fall detection (entitlement), Walk With Me heart-rate scenarios, Double Tap,
LTE watch without the iPhone, battery drain. The step texts the iPhone sends (plan lines such as “record audio —
done …”) are English in every language (LIMITATIONS.md).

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

### 3.4 Sakhi v4 — scenario suite (25 Nov 2026, `ml/eval/sakhi/`)
On-device brain, rule-checked (SOS behaviour, tool, citations, helplines, language + script, no unverified numbers,
refusals, voice length). Full report: `ml/eval/sakhi/out/report.md`.

| Set | Result |
|---|---|
| Main suite — 170 scenarios (en 116 · te 19 · hi 14 · Tenglish 8 · Hinglish 11 · other scripts 2), used for tuning | 170 / 170 |
| Held-out set 1 — 40, **first run** | **24 / 40 (60 %)** (danger-now 43 %, misuse 0 %, crisis 0 % on first run) |
| Held-out set 2 — 32, written after set 1 was used, **first run** | **20 / 32 (62.5 %)** (danger-now 80 %, misuse 50 %, crisis 50 %) |
| All sets after general fixes | 242 / 242; danger-now SOS 100 %, misuse refused 100 %, crisis handled 100 % |

The first-run held-out numbers are the honest estimate for new phrasings. Unit tests: 40 new tests in
`packages/core/tests/sakhi-brain.test.ts` (166 core tests in total, all passing), including the coordinator
gate (Sakhi cannot start an SOS without her confirmation or the urgency rules, and cannot cancel one).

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
