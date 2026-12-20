# Realtime subscription test report

_16 Dec 2026 · uncommitted · staging project · demo personas only. Design: `SUPABASE_REALTIME_IMPLEMENTATION.md`._

Realtime only makes things faster. SOS sync (outbox), contact answers (tracking poll) and invitations all work without
it, and a missed event never means "no emergency".

## What the apps subscribe to

| Stream | Who receives it (RLS decides) | Phone | Web |
|---|---|---|---|
| `incidents` / `incident_locations` | her active trusted contacts, **only while she shares live location with them** | banner "X needs help" (en/te/hi) | toast, once per incident |
| `acknowledgements` INSERT | the woman whose SOS it is | banner "X is on my way" + immediate re-poll | toast |
| `trusted_contacts` changes | the owner | contact list refresh, "accepted" banner | list refresh |
| `notifications` INSERT (filter `user_id=eq.<me>`) | herself | banner | — |
| Presence on private `circle:<owner>` | her circle | who has the app open (timestamp only, **never a location**) | same |

On every (re)connect the phone **re-reads** (`listFollowedActiveIncidents()`, contact poll), because Realtime does not
replay missed events. Dismissed alerts never come back. Sign-out and going to the background remove all channels.

## Status

| Feature | Category |
|---|---|
| RLS-filtered SOS, acknowledgement, access-off, revoke, resolve, sign-out, no-replay | **Implemented and tested** live on staging (9 tests) |
| Phone banners (owner gets "on the way"; contact gets SOS in Telugu via catch-up) | **Implemented and tested** in the iOS Simulator |
| Web toasts | **Implemented and tested** (Playwright) |
| Android banners | **Implemented but not fully verified** (same code; not run on the emulator in this pass) |
| Push notifications when the app is closed | **Requires credentials** (APNs / FCM), out of scope for Realtime |

## Test entries

| Date | Platform | Device | Case | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| 16 Dec 2026 | Node / realtime-js | Mac → staging | each persona joins with her own token | system `ok` before acting | as expected | Pass | `server/supabase/live/realtime.test.ts` |
| 16 Dec 2026 | same | same | forged JWT | refused, no events | as expected | Pass | same |
| 16 Dec 2026 | same | same | demo SOS: active contact vs pending contact vs stranger | only active contact receives | as expected | Pass | same |
| 16 Dec 2026 | same | same | "I am on my way" reaches her | exactly once; stranger nothing; ~3.2 s end to end | as expected | Pass | same |
| 16 Dec 2026 | same | same | she stops sharing live location | contact receives nothing more; resumes when turned back on | as expected | Pass | same |
| 16 Dec 2026 | same | same | disconnect → event → reconnect | no replay; REST re-read shows the latest | as expected | Pass | same |
| 16 Dec 2026 | same | same | sign-out removes channels | no delivery | as expected | Pass | same |
| 16 Dec 2026 | same | same | revoked tracking link | contact-ack 403 | as expected | Pass | same |
| 16 Dec 2026 | same | same | she resolves the SOS | closed phase arrives live | as expected | Pass | same |
| 16 Dec 2026 | iOS staging Release | iPhone 18 Pro Max simulator (owner) | contact answers "on my way" | banner "Trusted Contact 1 is on the way" | seen | Pass | `docs/evidence/realtime/ios-owner-ack-alert.png` |
| 16 Dec 2026 | iOS | same (contact1, Telugu UI) | owner's demo SOS while the app was closed → open app | catch-up raises the SOS banner in Telugu | seen | Pass | `docs/evidence/realtime/ios-contact-sos-alert-te.png` |
| 16 Dec 2026 | Web | Chromium | contact sees owner's demo SOS live | one toast | as expected | Pass | `docs/evidence/playwright/realtime-sos-toast.png` |

Re-run on 16 Dec 2026 at the end of this pass: live suite **68/68** (70/70 after the functions were deployed, with the new relay inbox test), Playwright 8/8, demo-user verify 40/0 (includes
circle Presence and stranger refusal).

## Bugs found and fixed

- An active SOS sends repeated updates, which caused two web toasts. Fixed with a once-per-incident set (`live.js`).
- Duplicate phone banners came from two demo incidents left active by failed test runs. Closed them; the test now
  resolves its SOS in `finally`.
- The phone banner text was English in the Telugu UI. It is now built from kind/who/response in en/te/hi.
