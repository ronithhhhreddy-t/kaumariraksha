# SMS provider test report

_16 Dec 2026 · uncommitted · **no SMS was sent to any phone.** Setup steps: `docs/MESSAGING_PROVIDER_SETUP.md`._

Server SMS goes only through the `sos` Edge Function, server-side. The app never holds a provider key. The phone's own
path (the SMS composer) stays the default and the fallback; it is unchanged.

## Status

| Feature | Category |
|---|---|
| Provider interface, Twilio REST adapter, 9 delivery states, idempotency, retries, expiry | **Implemented and tested** with a fake HTTP provider (19 tests) |
| Status callback `sms-status` (X-Twilio-Signature, out-of-order/duplicate-safe) | **Implemented and tested** with a fake provider |
| Delivery tables `message_deliveries` / `message_delivery_events` (0013) | **Implemented and tested** (17 RLS checks locally); **applied to staging** |
| Real delivery through Twilio | **Requires credentials** |
| India DLT (registered entity, sender header, template) | **Requires credentials** (TRAI registration) |
| `sos` (v8), `sms-status` and `whatsapp-webhook` deployed to staging | **Done** on 16 Dec 2026 with your approval. `sms-status` answers 503 "not configured" until Twilio secrets are set; `sos` sends no server SMS without a provider and never for demo |

## Delivery states (`server/supabase/functions/_shared/messaging.ts`)

`queued_local → queued_server → submitted → accepted_by_provider → delivered`, plus `failed`, `composer_opened`,
`user_cancelled`, `unavailable`. Only a provider **delivery receipt** sets `delivered`. A callback never moves a message
backwards and never leaves a final state. Idempotency key = SHA-256 of `channel|purpose|scope|to`, unique in the database.
Phone numbers are stored masked plus an HMAC hash, never in clear.

## Safety guards (all tested)

- **Test mode by default** (`SMS_TEST_ONLY` unset ⇒ on): only Twilio's documented test numbers pass. Every real number
  is refused with `unavailable`.
- Fictional demo numbers (`+91 5555 5xxxxx`) never reach a provider, in any mode.
- No provider configured ⇒ `unavailable`. The phone keeps its own SMS composer fallback, and nothing claims "sent".
- A timeout ⇒ `submitted` (outcome unknown). It is never re-posted in the same call, so no double SMS.

## Test entries

| Date | Platform | Device | Case | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| 16 Dec 2026 | Node 22 / vitest | Mac | valid, invalid, empty recipient | E.164 only | as expected | Pass | `server/supabase/tests/messaging.test.ts` |
| 16 Dec 2026 | same | Mac | empty / over-long text; GSM-7 vs UCS-2 (Telugu, Hindi) segments | refused / 160-153 / 70-67 | as expected | Pass | same |
| 16 Dec 2026 | same | Mac | no provider ⇒ unavailable; demo numbers never sent; test mode blocks real numbers | nothing sent | as expected | Pass | same |
| 16 Dec 2026 | same | Mac | Twilio accepted (fake HTTP): endpoint, form body, Basic auth, callback URL | `accepted_by_provider`, **not** delivered | as expected | Pass | same |
| 16 Dec 2026 | same | Mac | 400 invalid number / 401 bad credentials | failed, not retried | as expected | Pass | same |
| 16 Dec 2026 | same | Mac | 503→201; 429 twice; timeout | one quick retry; `queued_server`; `submitted`, no re-post | as expected | Pass | same |
| 16 Dec 2026 | same | Mac | callback signature (independent HMAC-SHA1), tampering | valid accepted, tampered refused | as expected | Pass | same |
| 16 Dec 2026 | same | Mac | late / duplicate / out-of-order callbacks | never backwards, never out of a final state | as expected | Pass | same |
| 16 Dec 2026 | same | Mac | duplicate prevention, retry budget, expiry | same SOS+recipient = same key; ≤3 attempts; stale not sent | as expected | Pass | same |
| 16 Dec 2026 | PGlite (Postgres 17) | Mac | 0013 RLS: owner reads own rows only; apps cannot write; `record_delivery_status` service-role only | as expected | 17/17 | Pass | `server/supabase/tests/rls_05_message_delivery.sql` |
| 16 Dec 2026 | Staging | — | migration 0013 applied | `db push` succeeds | applied | Pass | CLI output (this session) |
| 16 Dec 2026 | Staging, deployed function | Node | `sms-status`: POST with no Twilio secrets set; GET | refuse, record nothing | 503 "not configured"; 405 | Pass | console run |
| 16 Dec 2026 | Staging, deployed `sos` v8 | Node | full live suite (demo SOS sync, retries, other device refused, resolve) | as before | 70/70 | Pass | `server/supabase/live/live.test.ts` |

Re-run on 16 Dec 2026 at the end of this pass: functions vitest **38/38**, DB suite **177/177**.

## What is missing for a real SMS

`TWILIO_ACCOUNT_SID`; `TWILIO_API_KEY_SID` + `TWILIO_API_KEY_SECRET` (or `TWILIO_AUTH_TOKEN`); `TWILIO_FROM` or
`TWILIO_MESSAGING_SERVICE_SID`; `SMS_STATUS_CALLBACK_URL`. For Indian numbers you also need a DLT-registered entity,
sender ID and template (`SMS_DLT_TEMPLATE_ID`, `SMS_SENDER_ID`). Then: deploy the three functions, set
`SMS_TEST_ONLY=false` only after a consented test number has passed, and run the checklist in
`MESSAGING_PROVIDER_SETUP.md`.

## Rules kept

No SMS to unconsenting people or emergency services. No `SEND_SMS` Android permission: it is blocked in
`app.config.ts`, since Google Play allows it only for the default SMS app. No fake "delivered".
