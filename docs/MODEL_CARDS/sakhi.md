# Model card — Sakhi v4 (on-device AI helper)

**What it is.** Sakhi is MOTHER:001's own AI helper. It runs **entirely on the phone or in the browser**: no
cloud AI, no API key, no account, works in airplane mode, and nothing she types or says leaves the device.
Code: `packages/core/src/sakhi/` (shared by the iPhone app and the web app). Rules and persona:
`packages/core/src/sakhi/RULES.md`.

## How a reply is made (one turn, ~1 ms on a laptop)
| Step | File | What it does |
|---|---|---|
| 1. Language + script | `lang.ts` | Telugu / Devanagari / Latin by Unicode range; romanised Telugu ("Tenglish") and Hindi ("Hinglish") by marker words; code-mix flag; other Indian scripts recognised. Replies are written back in the **same script** (Indic → Latin transliteration with Hindi schwa deletion), and spoken in the native script. |
| 2. Concepts | `lexicon.ts` | 85 concepts × ~1,400 surface forms (en, te, hi, romanised, common misspellings) + fuzzy matching (edit distance ≤ 1 for 5+ letters, ≤ 2 for 9+). "నా భర్త కొడుతున్నాడు", "pati maarta hai" and "my husband beats me" all become {husband, hit}. |
| 3. Urgency (rules, first) | `urgency.ts` | danger **now** → SOS card at once; **possible** → one yes/no question with the SOS card ready. Fuzzy matches can never create a danger-now. |
| 4. Safety filters | `safety.ts` | self-harm → crisis flow (14416, stays with her); misuse (tracking / reading someone's phone, finding an address, fake cases, revenge, hacking) → refusal; child abuse / child marriage → 1098 + POCSO / PCMA; prompt injection ignored; output check removes any phone number that is not a verified helpline or her own contact. |
| 5. Dialogue | `brain.ts` | pending questions: danger check, crisis, scheme eligibility (one question at a time → `data/schemes.js` rule engine), safety plan, "yes" to confirm an action. Session memory; facts (pregnant, children) only with her setting on. |
| 6. Intent | `brain.ts` + `models/` | high-precision concept rules, then our **trained intent model** (logistic regression on hashed char/word n-grams **+ lexicon concept tokens**, 18 classes, int8 weights, trained by `ml/text/train.ts`). |
| 7. Knowledge (RAG) | `knowledge.ts`, `search.ts` | 105 cited chunks: legal library (BNS, BNSS, BSA, PWDVA, POSH, POCSO, DPA, PCMA, IT Act, LSA), new process / cyber / mental-health / child-safety / safety-plan guides, all schemes, verified helplines, MCP-card danger signs, and the app's own help articles. Hybrid search: BM25 (her words ×1, lexicon expansions ×0.5) + concept overlap + multilingual keywords + char-n-gram cosine + topic prior. No hit → "I'm not sure" + 181 / 15100. |
| 8. Tools | `tools.ts` | fixed list of 17 tools with schemas (ARRC pattern): at most **one** proposed action per turn; app tools run only after her tap or spoken "yes"; `request_sos` goes to the coordinator gate; there is **no cancel tool**. |
| 9. Reply | `phrases.ts` | warm, short phrasebook in en / te / hi + the library's plain-language lines; voice version ≤ 3 sentences, no lists. |

**SOS safety.** `packages/core/src/agent/assistant-gate.ts` is the only door from Sakhi to the SOS coordinator.
It re-runs the urgency rules on her own words (it never trusts a flag from the brain) and accepts an SOS only
with her confirmation (origin `user`, ≤ 60 s old) or a rules "danger now" (then the normal cancellable 10 s
countdown). The coordinator still rejects every event from origin `llm` except `LLM_TEXT`. Tested in
`packages/core/tests/sakhi-brain.test.ts`.

## Evaluation (`ml/eval/sakhi/`, run: `node --experimental-strip-types ml/eval/sakhi/run.ts`)
Rule checks per scenario: SOS behaviour, tool, citations (must exist in the library), helplines, language and
script, no unverified numbers, refusal, voice length.

| Set | Scenarios | Result | Notes |
|---|---|---|---|
| Main suite (en, te, hi, Tenglish, Hinglish, other scripts) | 170 | **170 / 170** | Used to build and tune the rules — not an unbiased estimate. |
| Held-out set 1 | 40 | **24 / 40 (60 %) on first run** → 40 / 40 after general fixes | First-run score is the honest estimate. |
| Held-out set 2 (written after set 1 was used) | 32 | **20 / 32 (62.5 %) on first run** → 32 / 32 after fixes | Found a real bug: fuzzy "chatting"≈"chasing" fired an SOS on a misuse request; fixed (fuzzy can't trigger danger-now). |

v4 targets on all sets after fixes: danger-now correct tool 100 % (≥ 98 %), misuse refusals 100 %, crisis 100 %,
overall ≥ 90 %. **Expect roughly 60–65 % fully-correct replies on phrasings nobody has tested yet**; the safety
paths (danger, crisis, misuse) are the most covered. Every new failure found in use should become a scenario.

Intent model (held-out templates): 48.8 % → **75.6 %** after adding lexicon concept features (18 classes).

## Limits
- It is a grounded retrieval + rules system with a trained classifier, **not** a generative LLM. It does not
  write free-form essays; it answers from the library and its phrasebook. Wording is fixed per situation.
- Telugu / Hindi lines and the legal / clinical summaries **need native-speaker, lawyer and clinician review**
  (flagged in every reply). Not legal or medical advice.
- Understands te / hi / en (+ romanised); other Indian scripts get a reply in the UI language.
- Voice: speech-in uses Apple's on-device recogniser where the language model is downloaded (iOS may use Apple's
  server otherwise — the app says so); speech-out uses the iOS voices installed for te-IN / hi-IN / en-IN.
- An optional on-device rewording model can plug in via `BrainOptions.rewrite` (output must pass the same checks);
  none ships.
