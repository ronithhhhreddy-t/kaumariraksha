# SMS and WhatsApp delivery — test report (v7, 2026-12-16)

Rule: a status may claim only what the platform actually told us. Opening a composer is not sending. Sending is not delivery.

## Status vocabulary (core `sync.ts`, DB `escalation_records.status`)

| Status | Meaning |
|---|---|
| `prepared` | message built, nothing opened |
| `queued` | waiting for a SIM/network (phone outbox) |
| `composer_opened` / step `manual` | Messages, WhatsApp or the dialer is open; she must tap Send or Call |
| `sent` | iOS: she tapped Send in Messages. Server: the provider **accepted** it. Neither is a delivery receipt. |
| `delivered` | only from a provider delivery receipt. No such receipt exists yet, so nothing sets this today. |
| `failed` | refused or unreachable |
| `simulated` | demo: nothing left the device or server |

## By channel

| Channel | What the code does | What it reports |
|---|---|---|
| Phone SMS, iPhone | `expo-sms` composer | "You tapped Send in Messages — delivery is not confirmed by iOS", or "Composer closed without sending" |
| Phone SMS, Android | the same composer. `SEND_SMS`, `READ_SMS`, `RECEIVE_SMS` and `CALL_PHONE` are **blocked** in `app.config.ts` and removed in the manifest | "Composer opened — Android did not report whether it was sent" (this pass fixed text that wrongly said "iOS") |
| No SIM / simulator | queued in the phone outbox | `queued` |
| Web SMS / WhatsApp / call | `sms:`, `wa.me`, `tel:` links | "opened — delivery is not confirmed" (`manual`) |
| WhatsApp, phone | `whatsapp://send` click-to-chat | "Opened WhatsApp — tap send" (`manual`), or "not installed" |
| Server SMS (`sos` Edge Function) | only with a DLT-registered provider (`SMS_PROVIDER_URL`, `_KEY`, `SMS_DLT_TEMPLATE_ID`) and never for a demo incident | `simulated` for demo; otherwise provider accepted → `sent` with "delivery not yet confirmed", or `failed` |
| WhatsApp Cloud API | **not implemented**. It needs a Meta business account, an approved template and credentials. | — |

The app never scrapes WhatsApp and never drives the WhatsApp or Messages interface.

## Test-only emergency sink

No automated test can reach 112 or a real person. Three layers ensure this:

1. **Demo mode** (on by default; Quick Login forces it on):
   - every `call` and `open_sms_composer` step is `simulated`
   - or, if a tester set one in Settings, it goes to a test number
   - 112 is never dialled
2. **Server:** an incident with `demo: true` never calls the SMS provider. It records `simulated`.
3. **Test data:**
   - demo users, contacts and live-test accounts use the `+91 5555 5xxxxx` range (not a real Indian mobile range) and `@mother001.test` emails
   - tests never read the device's real contacts

Tests that enforce this:
- `apps/web/tests/sos-engine.test.js`: in demo with a test number, every link goes to the test number and never matches `tel:112` or a real contact.
- `packages/core/tests/agent.test.ts`: `routeNumber('112', demo)` returns the test number or simulates; the ladder in fast demo climbs to the simulated 112.
- Staging demo SOS (`seed:demo-users`): the `sos` function answered `demo: true` and recorded `simulated`. No SMS was sent.

## Results in the 8 categories

| Category | Items |
|---|---|
| Implemented and tested | honest composer statuses (iOS, Android, web); restricted SMS/call permissions blocked; demo never dials 112 or real contacts; server never sends SMS for demo |
| Implemented, not fully verified | Android composer result on a real phone (emulator only so far) |
| Demo-only | `simulated` SMS, WhatsApp and calls |
| Requires credentials | server SMS (`SMS_PROVIDER_*`; none on staging). Twilio test credentials are not configured either, so no provider run was done. |
| Requires external provider configuration | DLT entity, sender ID and template registration (India); WhatsApp Business template approval |
| Requires physical hardware | real SIM send from the iPhone and Android composer |
| Restricted by iOS/Android | iOS gives no delivery receipt for composer SMS; Android restricted SMS permissions (Play policy), so the app cannot send silently |
| Not implemented | WhatsApp Cloud API; provider delivery receipts (`delivered`) |
