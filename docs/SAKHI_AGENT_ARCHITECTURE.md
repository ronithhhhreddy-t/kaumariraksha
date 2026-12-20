# Sakhi — agent architecture

_v6, 16 Dec 2026. Sakhi stays fully on-device (owner decision, 25 Nov 2026): no cloud LLM, no conversation leaves the
phone. Code: `packages/core/src/sakhi/*`, app runtime `apps/mobile/src/sakhi/runtime.ts`, web `apps/web/src/pages/sakhi.js`._

## Pipeline (one turn)

1. **Input** — typed, or dictated (iPhone: Apple speech recognizer via `modules/mother-native/ios/Dictation.swift`;
   Android: typing only, voice input not built).
2. **Language** — `lang.ts` detects English / Telugu / Hindi, native script or romanised, code-mixed.
3. **Urgency rules** — `urgency.ts`. Rules, never a model, decide "danger now" and offer the SOS card.
4. **Intent** — trained on-device classifier with a rules fallback (`models/`).
5. **Retrieval** — `search.ts`: BM25 + concept overlap + multilingual keywords + char n-grams over 163 library chunks.
6. **Answer** — only from retrieved chunks; every factual claim carries a citation; nothing retrieved → "I'm not sure"
   plus helplines. Output check (`safety.ts`) rejects unknown numbers and uncited ids.
7. **One proposed action** (optional) — a validated tool proposal shown as a card.
8. **Execution** — only after her tap or spoken "yes", through the v6 **tool gate** (below).
9. **Voice** — answer read aloud in her language with the chosen device voice and speed.
10. **Logging** — `toolLogLine()`: tool name, outcome, milliseconds. Never her words, arguments or results.

## Tool registry and policy

`tools.ts` has 18 tools. v6 adds `TOOL_POLICY` (effect, timeout, retries, needs, output, source) and `gateTool()`:

| Rule | Enforced by |
|---|---|
| Unknown tool / unexpected or out-of-range argument → refused | `validateProposal` (existing) |
| `request_sos` only through the SOS coordinator gate | `gateTool` → `coordinator_only`; then `agent.gateAssistantSos` |
| share / call / store / emergency tools need her confirmation | `gateTool` → `needs_confirmation`; test asserts every such tool has `confirm: true` |
| Network tools offline → honest refusal | `gateTool` → `offline` ("This needs the internet…") |
| Actions that need contacts / account without them → refused with a fix | `gateTool` → `missing_permission` |
| Only read-only tools retry (once); side effects never retry | `TOOL_POLICY.retries`, `runReadTool` |
| Timeouts | `TOOL_POLICY.timeoutMs`, enforced by `runReadTool` |
| No cancel-SOS tool exists | by construction |

Screens she is sent to (map, vault) ask for their own OS permission in context, so `navigate` tools are not refused
for a missing permission.

### Tools named in the v6 brief

`REQUESTED_TOOLS` in `tools.ts` maps each name to what runs it (tested):

| Brief name | Runs as | Status |
|---|---|---|
| search_places | `find_places` | real (map provider; needs internet) |
| get_place_details | Safe Map place card | real (provider data only) |
| get_place_reviews | — | **not connected**: no review provider; ratings never invented |
| get_local_safety_information | Safe Map zones (`zones.ts`) | real, from verified reports only |
| get_traffic_information | Safe Map route | live only where the provider returns it; labelled otherwise |
| calculate_route / compare_routes | Directions sheet | real (Apple MapKit on iOS, Google on Android) |
| compare_transport | — | **not connected**: no cab / fare provider (owner decision) |
| create_protected_journey | `start_walk_with_me` | real |
| share_journey | `share_live_location` | real, after confirmation |
| monitor_journey / detect_route_deviation | `journey.ts` monitor | real; asks her first, never starts SOS itself |
| request_safety_confirmation | `start_check_in` | real |
| find_emergency_assistance | `find_help_point` | real, offline |
| get_verified_schemes | `check_scheme_eligibility` | screens removed in v5; points to helplines |
| search_local_knowledge | `search_knowledge` | real, offline |
| start_sos | `request_sos` | coordinator gate only |

## What Sakhi may never do

Pay, book, share location without her yes, delete records, disable or cancel an SOS, send evidence anywhere, change
security settings, or call emergency services on her own. Demo mode routes every number to the test number.

## Evaluation

Scenario suites in `ml/eval/sakhi*` (first-run results are never overwritten; see `docs/AI_EVALUATION_REPORT.md`).
Unit tests: `sakhi-brain`, `sakhi-regressions`, `sakhi-outing`, `sakhi-app-guide`, `sakhi-tool-policy` (new, 6),
`sakhi-rag-provenance` (new, 9).

## Framework decision

LangChain, LangGraph, LlamaIndex, Haystack, AutoGPT and Langflow were reviewed (`docs/DEPENDENCY_AND_LICENSE_REGISTER.md`).
None is added: they are Python / server-side orchestration stacks built around remote LLM calls, and Sakhi's constraint
is on-device with no LLM API. The existing ~1,500-line TypeScript orchestrator already gives deterministic tool
routing, human approval and failure handling. LangGraph is the candidate if a **server-side** workflow (e.g.
knowledge-ingestion review) is ever needed; emergency decisions stay in the deterministic coordinator regardless.
