# Model card — Sakhi (assistant)
- **Shipped**: rules (urgent danger) → intent model → BM25 retrieval over the legal library, schemes, helplines and
  MCP danger signs → extractive answer with citations; “I don't know” + 181 / 15100 when nothing is retrieved.
- **Guards** (unit-tested): citation post-check (ids must be in the retrieved set), “never discourage calling for
  help” filter, tools validated as JSON, `start_sos` only proposes (rules may start the normal countdown).
- **Not shipped**: an on-device LLM. ml/sakhi-llm has the dataset builder and a LoRA script for a small open
  model (choose by licence and Telugu / Hindi quality, ≤ 1.5 GB at 4-bit); it needs a GPU and was not run.
