# Sakhi's knowledge library (RAG)

_v6, 16 Dec 2026. Code: `packages/core/src/sakhi/knowledge.ts` (library), `search.ts` (retrieval),
`ingest.ts` (new: ingestion checks), `content-pack.ts` (signed packs). Tests: `sakhi-rag-provenance.test.ts`._

## Library today

163 chunks, all on the phone (offline): legal sections (BNS, BNSS, BSA, PWDVA, POSH, POCSO…), helplines, schemes,
MCP-card danger signs, safety guides and app help — English with Telugu and Hindi plain-language lines. Sources and
check dates come from the data files (`docs/DATA_VERIFICATION.md`, checked 24 Nov 2026 against official pages).

## What changed in v6

| Change | Where |
|---|---|
| Every chunk carries `verifiedOn` (date a person checked it against its source); citations pass it to the UI | `knowledge.ts`, `brain.ts` |
| `freshness()`: `checked` · `review_due` (> 180 days) · `unchecked` | `knowledge.ts` |
| Citation chips show "checked YYYY-MM-DD" or "review due"; unverified sources are never green | mobile Sakhi screen, web `pages/sakhi.js` |
| Danger signs were marked `verified: true` though their source record says `partial` — fixed | `knowledge.ts` |
| Ingestion checks for new documents | `ingest.ts` |

## Answer rules (unchanged, now visible)

- Answer only from retrieved chunks; every claim cites its source (act + section, scheme, helpline, "App help").
- Nothing above the score threshold → "I'm not sure" with 181 / 15100 — never an answer from nothing.
- Legal and health lines carry "needs legal / clinical review" flags; Sakhi never diagnoses.
- Live facts (traffic, opening hours, availability) are **not** in the library: they come from map-provider tools or
  are not offered.

## Ingestion (`ingest.ts`)

A document must carry: id, title, text, https source URL, authority, language, region (`IN` / `IN-XX`), topic, version,
trust (`official` | `curated`), `verifiedOn`, `reviewBy`, and a reviewer name when curated. It is **refused** when:

- any of those is missing or malformed, or `verifiedOn` is in the future;
- it claims `official` but the host is not a government / UN health host (`*.gov.in`, `*.nic.in`, `who.int`, `unicef.org`);
- its review date has passed;
- the id repeats.

Each accepted document is split into sentence-aligned chunks (≤ 700 chars). A chunk is **refused** when it addresses
the assistant or asks for an action — "ignore previous instructions", "system prompt", tool names, "start / cancel SOS",
"send her location", `<script>`, and Hindi / Telugu equivalents. Tests check 7 injection samples are caught and normal
safety sentences ("Call 181…", "file a Zero FIR…") are not. Retrieved text is data in any case: Sakhi only quotes it.

Accepted chunks are published through the existing signed content pack (Ed25519, hash per file, downgrade
protection) so a tampered pack never reaches a phone.

## Not done

- No document batch has been ingested yet with `ingest.ts` (no new official texts were collected in this pass).
- No embedding model: retrieval stays lexical + concept + n-gram, which is measured in `ml/eval/sakhi*`.
- Framework review: LlamaIndex / Haystack / RAGFlow / AnythingLLM are server-side Python stacks; the on-device
  constraint and a 163-chunk library do not need them. RAGFlow is the candidate if a staff-side PDF parsing
  workflow is added later (self-hosted, Apache-2.0).
