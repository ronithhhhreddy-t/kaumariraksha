# Server SMS and WhatsApp — setup guide

Status (2026-12-16): **code complete, tested against fake providers only. Requires credentials.**
No Twilio account, DLT registration or WhatsApp Business account exists for this project, so no SMS or
WhatsApp message has been sent by the server. The phone's own SMS composer / share sheet stays the fallback and
is unaffected.

## What exists
| Piece | Where |
|---|---|
| Delivery states, validation, segments, idempotency, retry, expiry, Twilio REST, DLT gateway | `server/supabase/functions/_shared/messaging.ts` |
| WhatsApp Cloud API send, X-Hub-Signature-256, handshake, status parsing | `server/supabase/functions/_shared/whatsapp.ts` |
| Claim-then-send records | `server/supabase/functions/_shared/deliveries.ts` |
| SOS sends (non-demo, first sync only) | `server/supabase/functions/sos/index.ts` |
| Twilio status callback | `server/supabase/functions/sms-status/index.ts` (verify_jwt = false, signature required) |
| Meta webhook | `server/supabase/functions/whatsapp-webhook/index.ts` (verify_jwt = false, signature required) |
| Tables, state machine RPC, opt-in RPC | `server/supabase/migrations/0013_message_delivery.sql` (applied to staging 2026-12-16) |
| Tests | `server/supabase/tests/messaging.test.ts` (19), `whatsapp.test.ts` (13), `rls_05_message_delivery.sql` (17) |

States: `queued_local · queued_server · submitted · accepted_by_provider · delivered · failed · composer_opened ·
user_cancelled · unavailable`. Only a provider receipt gives `delivered`. Callbacks never move a message backwards
or out of a final state; a repeated callback is ignored. Full numbers are not stored (masked + SHA-256 hash).

Not wired yet (interface ready, no caller): invitation, journey check-in and location-link messages from the
server. OTP stays with Supabase Auth's own phone provider (configured in the Supabase dashboard, not here).

## Missing credentials (exact list)
Twilio: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` (or API key SID + secret), `TWILIO_FROM` or
`TWILIO_MESSAGING_SERVICE_SID`. For India in production: a DLT-registered entity, sender ID and approved
templates (TRAI) — or a DLT gateway via `SMS_PROVIDER_URL`, `SMS_PROVIDER_KEY`, `SMS_DLT_TEMPLATE_ID`, `SMS_SENDER_ID`.
WhatsApp: Meta Business account, verified WhatsApp Business number, `WHATSAPP_ACCESS_TOKEN` (system user),
`WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_GRAPH_VERSION`, approved
templates in en / te / hi.

## Steps (staging first)
1. `supabase secrets set --project-ref <staging ref> TWILIO_ACCOUNT_SID=… TWILIO_AUTH_TOKEN=… TWILIO_FROM=+15005550006 SMS_TEST_ONLY=true SMS_STATUS_CALLBACK_URL=https://<ref>.supabase.co/functions/v1/sms-status`
   (Twilio **test** credentials + magic number `+15005550006`: Twilio accepts, nobody receives.)
2. Deploy: `supabase functions deploy sos sms-status whatsapp-webhook --project-ref <staging ref>` (needs approval).
3. Run a non-demo SOS from a staging persona whose contact number is a Twilio magic number; check
   `message_deliveries` shows `accepted_by_provider`, then the callback moves it on.
4. WhatsApp: create the app, add the webhook URL `https://<ref>.supabase.co/functions/v1/whatsapp-webhook` with your
   verify token, subscribe to `messages`, submit templates, add consenting test numbers to
   `WHATSAPP_TEST_RECIPIENTS`. The contact opts in from her account (`set_whatsapp_opt_in`).
5. Only after DLT approval and consent review: `SMS_TEST_ONLY=false` / `WHATSAPP_TEST_RECIPIENTS=*` in production.

Never: send to real unconsenting numbers in tests, put any of these values in an app bundle or in Git, or treat
`accepted_by_provider` as delivered.

## Twilio for India: what is needed (checked 16 Dec 2026, re-check before applying)

From Twilio's India guidelines and sender ID support article, and AWS's DLT notes (same rules for every provider):

1. **DLT first, Twilio second.** Register the company (Principal Entity), an **alphanumeric sender ID** (header) and
   every message **template** on an operator DLT portal. Twilio then needs its India pre-registration form: the PE
   (Entity) ID, the template IDs, a screenshot of the approved telemarketer ID, and a DLT portal screenshot showing
   entity, template, header and type. Twilio supports only DLT-registered alphanumeric sender IDs for India.
2. **The text must match the template exactly.** Our emergency message in English, Telugu and Hindi must each be
   registered as a template with `{#var#}` for the name, the location link and the time. If one character differs,
   operators may drop the message. Templates to register (from `packages/core/src/sms.ts`; each `{#var#}` ≤ 30 chars,
   so the coordinates, accuracy/time/battery and link are separate variables):
   - `SOS {#var#}: need help. {#var#} {#var#} {#var#}` and `MEDICAL SOS {#var#}: need ambulance. {#var#} {#var#} {#var#}`
   - `అత్యవసరం: {#var#}కి సహాయం కావాలి. దయచేసి వెంటనే కాల్ చేయండి. స్థానం పై మెసేజ్‌లో ఉంది.`
   - `आपातकाल: {#var#} को मदद चाहिए। कृपया तुरंत कॉल करें। स्थान ऊपर वाले संदेश में है।`
   plus the medical variants. **Code change needed once templates are approved:** the English builder drops optional
   parts to stay within 160 characters, so the final text can take several shapes. Either register each shape, or
   fix the builder to one shape that matches the approved template (not done yet, since the template wording is not
   approved).
3. **Operators add a prefix** to the sender ID (for example `VM-MOTHER`): contacts should be told what it will look like.
4. Pick the **service/transactional (implicit or explicit consent) category** for safety alerts, not promotional.
5. Allow about 1–2 weeks. Until then use Twilio **test credentials** and the magic numbers (no real SMS) and keep
   `SMS_TEST_ONLY=true`, which is the default.

Secrets go only into Supabase Edge Function secrets (`supabase secrets set --env-file <private file>`), never into
the repo, the app or a report. After setting them, run the D rows in `PHYSICAL_DEVICE_TEST_PLAN.md`.

Sources: twilio.com/guidelines/in/sms; support.twilio.com article 21162166457755 (India alphanumeric sender ID);
docs.aws.amazon.com/sms-voice (India sender ID: entity ID and template ID).
