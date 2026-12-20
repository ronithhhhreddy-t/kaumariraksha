# WhatsApp Cloud API test report

_16 Dec 2026 · uncommitted · **no WhatsApp message was sent.** No WhatsApp app UI is automated or scraped._

WhatsApp is called only from the server (`sos` Edge Function → Graph API `/<version>/<phone-number-id>/messages`).
The access token never reaches an app. The phones keep the "open WhatsApp with the text ready" composer, reported as
`composer_opened`, never as "sent".

## Status

| Feature | Category |
|---|---|
| Template-message adapter, error-code mapping, retry rules, test-recipient list | **Implemented and tested** with a fake Graph API (13 tests) |
| Webhook `whatsapp-webhook`: GET handshake, `X-Hub-Signature-256`, status updates, message content ignored | **Implemented and tested** with a fake provider |
| Opt-in: `trusted_contacts.whatsapp_opt_in_at`; only the contact can opt in, on her own row (`set_whatsapp_opt_in`) | **Implemented and tested** (RLS) and **applied to staging** (0013) |
| Real delivery | **Requires credentials**: Meta Business account, verified number, approved templates |
| Functions deployed | **Done** on 16 Dec 2026 (`whatsapp-webhook` v1, `sos` v8). Answers 403 / 503 until Meta credentials are set |

## Rules in the adapter (`functions/_shared/whatsapp.ts`)

- Template messages only, because Meta allows free-form text only inside a 24-hour window the user opened.
  `WHATSAPP_TEMPLATE_EMERGENCY`, `…_JOURNEY` and `…_INVITATION` are template names you register.
- Sent only to **active, signed-in, opted-in** contacts, for **non-demo** incidents.
- `WHATSAPP_TEST_RECIPIENTS` unset ⇒ nobody; a list ⇒ only those numbers; `*` ⇒ no limit. Demo numbers never.
- `sent` → `accepted_by_provider`; `delivered` / `read` → `delivered`; `failed` keeps Meta's error code.
- Token invalid (190 / 401) → failed, not retried. Rate limit (130429) or 5xx → `queued_server`. Timeout → `submitted`.

## Test entries

| Date | Platform | Device | Case | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| 16 Dec 2026 | Node 22 / vitest | Mac | accepted: right endpoint, Bearer token, template body | `accepted_by_provider`, not delivered | as expected | Pass | `server/supabase/tests/whatsapp.test.ts` |
| 16 Dec 2026 | same | Mac | invalid / empty recipient; no opt-in; no template | failed before any request; unavailable; unavailable | as expected | Pass | same |
| 16 Dec 2026 | same | Mac | Meta 132001, 190/401, 130429/5xx, 131026, timeout | failed; failed no retry; queued; failed with reason; submitted | as expected | Pass | same |
| 16 Dec 2026 | same | Mac | test mode: listed numbers only; demo numbers never; `*` lifts limit | as expected | as expected | Pass | same |
| 16 Dec 2026 | same | Mac | webhook signature vs independent HMAC-SHA256; tampering, wrong secret, missing header | only exact match accepted | as expected | Pass | same |
| 16 Dec 2026 | same | Mac | handshake with right / wrong verify token | echo / 403 | as expected | Pass | same |
| 16 Dec 2026 | same | Mac | status mapping; user messages ignored; duplicate webhook | same event ids, DB ignores repeat | as expected | Pass | same |
| 16 Dec 2026 | PGlite | Mac | opt-in only by the contact, only her row | others refused | as expected | Pass | `rls_05_message_delivery.sql` |
| 16 Dec 2026 | Staging, deployed function | Node | `whatsapp-webhook`: handshake with a wrong token; POST with no app secret | refuse | 403; 503 "not configured" | Pass | console run |

## What is missing

`WHATSAPP_ACCESS_TOKEN` (system-user token), `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_GRAPH_VERSION` (for example
`v23.0`), `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, the three approved template names, and a consented test
number in `WHATSAPP_TEST_RECIPIENTS`. Then deploy `sos` and `whatsapp-webhook`, register the webhook URL in Meta, and send one
template to the consented test number. Business credentials were not invented.
