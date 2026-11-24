# Phone ↔ Watch message protocol (WatchConnectivity)

Every message: `{ type, id, ts, ...body }`. The receiver acks live messages (reply handler). Unacked SOS
messages are re-sent with `transferUserInfo` (delivered even if an app isn't running). The phone keeps a set of
seen ids, so a message that arrives live AND queued creates one incident.

| Direction | type | body |
|---|---|---|
| watch → phone | `sos.trigger` | `source` (watch, watch-silent, siri, checkin…), `silent`, `kind` (safety / medical), `location?` {lat,lng,acc}, `hr?`, `battery` |
| watch → phone | `sos.cancel` | `pinType`: real \| duress (the PIN is checked on the watch against hash records) |
| watch → phone | `checkin.reply` | `answer`: ok \| help |
| watch → phone | `fakecall.start`, `walk.start`, `walk.stop` | `saved?` |
| watch → phone | `share.location` | `location` |
| phone → watch | `sos.status` | `phase`, `kind`, `silent`, `displayCancelled`, `startedAt`, `steps[]` {id, text, state, t} |
| phone → watch | `checkin.ask` | `question`, `timeout` (s) |
| phone → watch | `reminder` | `text` |
| phone → watch | `erase` | — (wipe watch data) |
| phone → watch (application context) | — | `name, language, readiness, contacts[{name, relation, phone?}], disguise, demoMode, demoPhone, pinReal, pinDuress, medical, settings, backendUrl, hrBaseline, pregnancyWeek` |

Watch fallback when the phone is unreachable: POST `{backendUrl}/functions/v1/sos` (9 s timeout, retry 30 s),
else queue + local log + one-tap call buttons (+ siren if enabled and not silent).
