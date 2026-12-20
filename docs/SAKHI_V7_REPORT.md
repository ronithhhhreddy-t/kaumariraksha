# Sakhi v7 — what was built, how it was checked, what is left

_19 Dec 2026. One report instead of ten: architecture, agent tools, RAG, generative AI, document reading,
voice and wake words, offline, tests, deployment, limits. Every "verified" line names the check that ran._

## 1. Architecture

```
her words / photo ─▶ orchestrator (packages/core/src/sakhi/orchestrator.ts)
                      1. brain.respond()  — urgency rules, safety filters, SOS card (never overridden)
                      2. emergency?       — return the brain's reply unchanged; SOS coordinator decides
                      3. attachment?      — document agent: analyseDocument() on on-device OCR text
                      4. complaint?       — facts → one question at a time → draft (never submitted)
                      5. reminder?        — proposal card (create_reminder)
                      6. scheme?          — schemes-rag: verified record + source + check date, or abstain
                      7. otherwise        — the brain's cited library answer
                   ─▶ app runtime (apps/mobile/src/sakhi/runtime.ts)
                      proposals run only on her tap, through createToolRunner (validate → confirm →
                      permission → run → read back). "Done" only when the result was read back.
```

Nothing leaves the phone in this path. The only network path is the optional cloud function (§4), which is off.

## 2. Agent tools (`agentic.ts`)

43 tools, each with input/output schema, permissions, action class, confirmation level, timeout, retry limit
and audit event. The app connects real executors for:

| Tool | Executor (app) | How "done" is checked |
|---|---|---|
| `create_reminder` | `expo-notifications` local notification (one-off or daily) | the scheduled id is read back from `getAllScheduledNotificationsAsync` |
| `generate_complaint_pdf` | `expo-print` → PDF, then the share sheet (she chooses) | `printToFileAsync` returned a file URI |
| v6 tools (call helpline, find places, open screen, scam check, vault note…) | existing `runAction` routes | unchanged from v6 |

`request_sos` never runs here (coordinator only). `book_cab` and `submit_complaint` stay marked **not connected**.
Audit lines carry tool, class, outcome and timing only — never her words.

## 3. Scheme answers (RAG) and fact-checking

- `grounding.ts`: every amount, number, phone, link, law section and date in an answer must appear in the cited
  source (Telugu/Hindi digits normalised), else Sakhi abstains. Document text is fenced as data.
- `schemes-rag.ts`: "according to official information checked on [date]" + source, state, benefits,
  documents, how to apply. >6 months old → "please confirm"; >1 year → amounts withheld.
- Screen: a source card under the answer shows the owner, state, check date, a "may have changed" line when
  not current, and a link to the official page.

Evaluation (`npm run eval:rag`, 48 items en/te/hi): first run 85.4% vs 33.3% for v6, unsafe answers 4 → 0
(saved in `ml/eval/sakhi-rag/out/first-run.json`). Held-out 24-item set written before its first run: 24/24
vs 37.5% for v6 — small, treat as an early signal. The 100% on the 48-item set is after fixes on that same set
and is not independent.

## 4. Generative AI (cloud) — built, deployed, **off**

Owner decision (19 Dec 2026): build the optional Claude feature but keep it off.

- Function `sakhi-generate` (`server/supabase/functions/sakhi-generate/index.ts`), model `claude-opus-5-5`,
  effort low, server-side refusal fallback on. Text only: reword / draft / translate / summarise.
- Answers `503 not_enabled` unless `SAKHI_CLOUD_ENABLED=true` **and** an `ANTHROPIC_API_KEY` secret are set.
  Then it also needs a signed-in user, her latest `sakhi_cloud_ai` consent = granted, and < 30 jobs/hour.
- Refuses fake evidence, forged documents/letterheads, voice impersonation, explicit images — on the server as
  well as the phone. A refusal or cut-off reply is never passed on (`readAnswer`).
- Her text is never stored; only the job row (kind, status, model, timings). Admins cannot read job rows.
- **Images: dropped** (owner decision). Image requests get `501 not_supported`.
- The app does not call this function yet; when it is switched on, the phone must re-run the grounding check on
  every answer (as `providers.ts` already does for remote text).

To switch it on later (staging):
```bash
supabase secrets set --workdir server ANTHROPIC_API_KEY=… SAKHI_CLOUD_ENABLED=true
```

## 5. Reading documents (on-device OCR)

- iPhone: Apple Vision `VNRecognizeTextRequest` (`modules/mother-native/ios/TextReader.swift`), languages
  en-US / hi-IN / te-IN where the OS supports them.
- Android: Google ML Kit text recognition, Latin + Devanagari bundled models
  (`modules/mother-native/android/.../TextReader.kt`). ML Kit has **no Telugu model**.
- Pickers: camera, photo library, file (`expo-image-picker`, `expo-document-picker`). Size limits from
  `checkAttachment`. Nothing is uploaded.
- The screen shows "read on this phone", scam signs, unofficial links, ignored hidden instructions, low-confidence
  warnings, and says plainly when no text was found. Sakhi never says a document is genuine.

**Not done:** PDF text (she is asked for a photo/screenshot instead), video frames, Telugu OCR on Android.

## 6. Voice and wake words

The logic is built and unit-tested in core (`voice-turns.ts`: barge-in, confirm-before-send for unclear
transcripts; `wake.ts`: every phrase must contain "Sakhi", cancellable countdown only). The app still uses the
v6 dictation path; an unclear transcript can show the SOS card but cannot auto-send it (orchestrator `trusted`).

**Not done:** offline Telugu/Hindi ASR and wake word (sherpa-onnx + Silero VAD + IndicConformer). That needs
model downloads (hundreds of MB), a native runtime on both platforms, and on-device accuracy / false-trigger /
battery measurement — see §9.

## 7. Database (migration 0017)

8 tables, all owner-only; no admin read path. History saved only with `sakhi_history_sync` consent. Knowledge
documents only from registered https sources. `sakhi_export_my_data()` / `sakhi_delete_my_data()`.

## 8. Tests and verification

| Check | Result |
|---|---|
| Core unit tests (`npm run test:core`) | 488 / 488 |
| Core type-check | clean (one v7 test file had a type error the earlier report missed; fixed) |
| Mobile type-check + tests | clean; 33 / 33 |
| Edge-function logic tests (incl. 12 new for sakhi-generate) | 56 / 56 |
| Local database / RLS (`npm run test:db`) | 204 / 204 |
| Staging: migration 0017 applied | 19 Dec 2026, owner approved |
| Staging: `sakhi-generate` deployed | answers `503 not_enabled` (checked live) |
| Live staging tests (`npm run test:live`) | 71 / 71 existing + 4 new (`live/sakhi.test.ts`) |
| iOS simulator build + run (iPhone 18 Pro Max, Release) | passed, see §8a |
| Android emulator build + run (release APK) | passed, see §8b |
| Physical phones | **not run** — no device connected |

### 8a. iPhone simulator (Release build)

- New composer: paperclip → Camera / Photos / File; "cloud AI is off, no account needed" caption.
- Simulator typing note: fast synthetic key events scramble text in the multiline composer (cursor jumps); real
  typing is not affected, so the two-step reminder was confirmed on Android and in unit tests.
- Photo → Apple Vision read 225 characters of a synthetic scam SMS on the phone. Sakhi answered: bank or payment
  message, "cannot tell whether it is genuine", scam signs, the unofficial link, helpline 1930, "document helper".
- Reminder: "Remind me to take iron tablet at 9 pm" → proposal → **Set reminder** → "Set reminder: done." (the
  notification was read back from the system before saying done).

### 8b. Android emulator (release APK)

- Same composer and caption. Photos opens the system photo picker ("will only have access to the photos you select").
- ML Kit read 224 characters of the same image on the phone; the answer matched iOS (bank/payment message, ignored
  instruction line, scam signs, 1930, "document helper").
- Reminder in two steps: "Remind me to call mother" → "What time…?" (no citations) → "at 7 pm" → proposal →
  **Set reminder** → "Set reminder: done."
- Complaint: "Please draft a police complaint, that's all" → draft card with the to-fill fields → **Make PDF** →
  PDF written on the phone and the system share sheet opened (closed without sharing).

### 8c. Bugs the device runs found (all fixed, each with a regression test)

1. A reminder reply carried the library answer's unrelated law/scheme citations, the legal-review note and 15100.
2. iOS smart punctuation sends "that’s all" / "don’t" with a curly apostrophe, so "make the draft now" and "skip"
   were missed in the complaint flow.
3. After "What time should I remind you?", the answer ("at 7 pm") went to the library instead of the reminder. The
   pending reminder is now kept in the orchestrator state, which the app reloads before every message.
4. The complaint draft took "at 7 pm" from the earlier reminder chat as the incident time. Reminder / translate
   requests and bare times are no longer used as complaint facts.
5. Build script: Gradle's JS bundle task does not watch `packages/core`, so `scripts/android.sh` silently shipped
   the old bundle after a core-only change. The script now always re-bundles the JS (`--rerun`).

### 8d. Findings that need a decision (not changed)

- **SOS on a past incident.** While drafting a complaint, "A man followed me from the bus stop and threatened me
  yesterday" made the brain start SOS (demo mode, nothing sent). The orchestrator never overrides the brain's
  safety decision by design. Softening this for past-tense descriptions is the owner's call.
- **Possible false positive.** On the scam SMS, "Share the OTP with our officer…" was counted as a hidden
  instruction to the assistant. Harmless (the line is ignored, the scam warning still shows), but the wording may
  confuse.
- Android OCR cannot read Telugu (ML Kit has no Telugu model).

## 9. Left to do

1. Offline Telugu/Hindi speech + wake word (sherpa-onnx), with measured accuracy, false triggers, battery.
2. PDF text reading; video frame sampling; Telugu OCR on Android.
3. App call to `sakhi-generate` behind the consent switch (only when the owner turns cloud on).
4. Test on the OnePlus Nord 5 and a real iPhone.
