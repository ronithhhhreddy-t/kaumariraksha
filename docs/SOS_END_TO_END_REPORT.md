# SOS end-to-end report

_16 Dec 2026 · uncommitted · demo mode, synthetic `+91 5555 5xxxxx` numbers, `demo: true` incidents. **No emergency
call or message was made. 112 was never dialled.** The earlier stage-by-stage report is `SOS_END_TO_END_TEST_REPORT.md`._

## The chain and what proves each link

| # | Link | Proof in this pass | Category |
|---|---|---|---|
| 1 | Trigger: hold, duress PIN, voice / code word, watch, shake; fusion decides | core vitest (`fusion-pins-sms`, `agent`), 433/433 | Implemented and tested |
| 2 | Plan: contacts in priority order → 112 (test number / simulated in demo); new step `relay_ble` only with no signal **and** the relay switched on | core planner tests; relay step returns `queued`, never "sent" | Implemented and tested (logic) |
| 3 | Phone actions: SMS composer (one tap), call screen (one tap), siren, voice lines | engine code; earlier simulator walkthroughs | Implemented; needs a SIM for the real send |
| 4 | Incident sync to the server (`sos` function, outbox survives restarts and offline) | live: "demo SOS syncs", "no duplicate on retry", "another device cannot change her incident" | Implemented and tested (staging) |
| 5 | Server SMS / WhatsApp | adapters + 9 states + callbacks tested with fake providers; **no credentials**; functions **deployed** 16 Dec 2026 (refuse until provider secrets exist) | Requires credentials |
| 6 | Contact sees it (RLS + Realtime); stranger and pending contact do not | live Realtime 9/9; iOS banner in Telugu; web toast | Implemented and tested |
| 7 | Contact answers "I am on my way" → her phone shows it, ladder stops | live (≈3.2 s); iOS banner "Trusted Contact 1 is on the way" | Implemented and tested |
| 8 | She resolves → closed everywhere; a late offline retry cannot reopen it | live tests | Implemented and tested |
| 9 | Evidence: recording encrypted on the phone; optional encrypted backup; share to a contact with expiry | evidence unit + 7 live tests | Implemented and tested (server); phone UI not fully verified |
| 10 | No signal: sealed SOS over Bluetooth to nearby relay phones → server inbox → same incident | simulated radios; **deployed `relay-inbox` tested live** (sealed demo SOS → demo `ble_relay` incident; tampering, strangers, wrong key, expiry refused); Android radio on one emulator | Server side: Implemented and tested. Phone to phone: **Requires physical hardware** |
| 11 | Apple Watch trigger on a real watch | — | Requires physical hardware |

## Test entries (this pass)

| Date | Platform | Device | Case | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| 16 Dec 2026 | Staging | Node | demo SOS from owner's device | stored, tracking link, SMS "simulated" | as expected | Pass | `server/supabase/live/live.test.ts` |
| 16 Dec 2026 | Staging | Node | same sync twice (offline retry) | one incident | as expected | Pass | same |
| 16 Dec 2026 | Staging | Node | another device edits her incident | refused | as expected | Pass | same |
| 16 Dec 2026 | Staging | Node | who can see it | owner ✓, active contact ✓, stranger ✗ | as expected | Pass | same |
| 16 Dec 2026 | Staging | Node | contact answers on the tracking page | recorded; reaches her phone | as expected | Pass | same + `realtime.test.ts` |
| 16 Dec 2026 | Staging | Node | resolve; late "active" retry | closed; not reopened | as expected | Pass | same |
| 16 Dec 2026 | iOS staging Release | iPhone 18 Pro Max simulator | owner receives contact's answer | banner | seen | Pass | `docs/evidence/realtime/ios-owner-ack-alert.png` |
| 16 Dec 2026 | iOS | same, contact1 (te) | contact opens app after owner's SOS | Telugu SOS banner via catch-up | seen | Pass | `docs/evidence/realtime/ios-contact-sos-alert-te.png` |
| 16 Dec 2026 | Node | simulated radios | offline SOS via 2 relay phones to the inbox | opened with the registered key, 2 hops | as expected | Pass | `packages/core/tests/relay-node.test.ts` |

## What was not done

Real SIM send and call on iPhone and Android; server SMS / WhatsApp to a consented phone (no credentials, functions not
redeployed); Bluetooth relay between two phones; SOS from a real Apple Watch; push notifications to a closed app (APNs/FCM).

## Rules kept

Never an automatic call to 112. No silent SMS (the platforms do not allow it for this app). A composer opened is reported
as `composer_opened`, provider acceptance as `accepted_by_provider`, and only a receipt as `delivered`.
