# Supabase Realtime — final verification

Realtime makes the apps faster to notice things. It is never the safety path. SOS still goes out by SMS from the phone, incidents sync through the outbox, and contact answers arrive through `track` polling. A missed or late Realtime event never means "no emergency".

## What is subscribed

| Client | Postgres Changes (RLS decides what arrives) | Presence |
|---|---|---|
| Phone `src/platform/realtime.ts` | her `trusted_contacts` (invitation accepted → alert); `incidents` and `trips` of people who made her an **active** contact with sharing on | her own `circle:<her id>`, plus every circle where she is an active contact |
| Web `src/core/live.js` | her `trusted_contacts` updates; `incidents` she may see | same circles |
| Admin `lib/remote.ts` (earlier) | incidents and events for her district, MFA required | — |

Lifecycle:
- The phone connects only while signed in and the app is in front, and disconnects in the background. Its token is refreshed every 10 minutes.
- The web connects only while signed in and the tab is visible.
- Presence sends `{ at: <timestamp> }` and nothing else. No location ever goes over Presence.

## Server side

- `0008` adds these tables to the Realtime publication: incidents, incident_events, incident_locations, acknowledgements, notifications, trips, trip_locations.
- `0012_realtime_circle_and_env_guard.sql` (**applied to staging** 16 Dec 2026, with the owner's approval):
  - adds `trusted_contacts` to the publication
  - adds `private.can_join_circle(topic)`
  - adds RLS on `realtime.messages`: the presence extension only, and only for the circle owner or her **active** contacts
  - adds the `app_environment_name()` guard (service role only)
- Broadcast is not allowed on circle channels. The policies cover `extension = 'presence'` only.

## Results (2026-12-16)

| Check | Where | Result |
|---|---|---|
| Circle policy: owner joins and tracks; active contact joins; pending contact, stranger, removed contact, empty topic and non-circle topic are refused; broadcast throws 42501; trusted_contacts published; the guard is refused to users | `server/supabase/tests/rls_04_realtime_circle.sql` (PGlite, local) | **14/14 pass**. Full DB suite 122/122. |
| A trusted contact receives Active Journey's new trail point live | staging, `verify:demo-users` | **pass** (1 event) |
| Demo Woman, who is not that journey's contact, receives nothing | staging | **pass** (0 events) |
| Contact B receives SOS location inserts; stranger C does not | staging, `server/supabase/live/live.test.ts` (earlier pass) | pass (earlier run) |
| Circle Presence on staging (owner sees contact online; stranger refused; no location in payload) | staging, `verify:demo-users` | **pass**: owner and active contact join; owner sees 2 online; payload keys `at, presence_ref` only; stranger refused (`CHANNEL_ERROR`) |
| Phone UI reacting to a live event | simulator | **not verified**. It needs a signed-in staging build (see `QUICK_LOGIN_IMPLEMENTATION.md`). |

Lesson from this pass: a channel reports `SUBSCRIBED` *before* its database listener is attached. The verifier now waits for the "Subscribed to PostgreSQL" system message. The apps do not need to, because they stay subscribed.

Second lesson: a presence listener (`.on('presence', …)`) must be bound **before** `subscribe()`. Without it the client joins with Presence off, the server checks broadcast access instead, and circles never grant that, so even the owner is refused. Both apps bind it first; the verifier now does too.

## Status

Done on staging: `verify:demo-users` **38/38** after 0012. Still open: the phone and web UI reacting to these events, which needs a signed-in staging build.
