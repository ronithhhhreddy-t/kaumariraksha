# SOS end to end — test report (v7, 2026-12-16)

Path under test: trigger → agent ladder (contacts, then 112) → SMS composer or outbox → incident sync (`sos` Edge Function) → tracking link → contact sees the SOS (RLS, Realtime) → contact answers (`contact-ack`) → ladder stops.

No real emergency call or message was made. Every run used demo mode, synthetic `+91 5555 5xxxxx` numbers, and the `demo: true` incident flag (see `SMS_WHATSAPP_DELIVERY_TEST_REPORT.md` → test-only sink).

| Stage | Evidence (this pass unless marked) | Result |
|---|---|---|
| Trigger sources (hold, duress PIN, voice, watch, shake) and fusion | core vitest (`fusion-pins-sms`, `agent`) | pass |
| Ladder: contact 1 → 2 → 3 → 112 every 20 s in fast demo; stops on acknowledgement | `packages/core/tests/agent.test.ts` | pass |
| 112 is routed to the test number or simulated in demo | core `routeNumber` test; web `sos-engine.test.js` | pass |
| Composer statuses are honest | code review of `apps/mobile/src/sos/engine.ts` and web `sos-engine.js` (Android text fixed) | pass |
| Incident reaches the server | staging: demo SOS through the `sos` function (`seed:demo-users`) → 200, `demo: true` | pass |
| Contact sees the SOS; stranger and pending contact do not | staging `verify:demo-users` (RLS) | pass |
| Contact gets new locations live; stranger gets none | `server/supabase/live/live.test.ts` (earlier pass) | pass (earlier) |
| Contact's answer is recorded and stops her ladder | `live.test.ts` "I am on my way" (earlier pass); core `sync-ack` tests | pass (earlier) |
| Phone SOS screen in the simulator (countdown, steps, simulated statuses) | iOS simulator walkthroughs in earlier passes | earlier pass; not repeated here |
| Real SIM: composer → Send on iPhone and Android | — | **not done** (no physical devices) |
| Server SMS to a real phone | — | **not done** (no provider credentials) |

## Coordinator reliability notes

- The outbox keeps incident updates and SMS until they succeed. It survives restarts (persisted store).
- Realtime is a speed-up only. Contacts' answers also arrive by `track` polling.
- Demo incidents are flagged end to end (`incidents.demo`), so the admin portal and retention treat them as test data.

## 8 categories

| Category | Items |
|---|---|
| Implemented and tested | ladder, demo routing, incident sync, RLS visibility, contact answer, honest statuses |
| Implemented, not fully verified | the full chain on a physical phone; Realtime alerts in the phone UI |
| Demo-only | simulated calls, SMS and 112 |
| Requires credentials | server SMS provider |
| Requires external provider configuration | DLT registration; push (APNs/FCM) for contacts |
| Requires physical hardware | SIM send; real call screen; watch-triggered SOS on a real Apple Watch |
| Restricted by iOS/Android | no silent SMS or auto-dial (both platforms need her tap) |
| Not implemented | automatic call to 112 (deliberately never) |
