# Offline-first architecture

_16 Dec 2026. Code: `packages/core/src/sync.ts` (shared rules, tested), `apps/mobile/src/platform/sync.ts`,
`apps/web/src/core/sos-sync.js`, `apps/mobile/src/state/store.ts`, screen `apps/mobile/app/(tabs)/protect/offline.tsx`._

## Principle

The local SOS never waits for the server. The coordinator runs the countdown, opens the SMS composer, places the
call and records location and evidence. The server is a mirror that catches up when the network returns.

## What works with no network

| Works offline | How |
|---|---|
| SOS countdown, PIN cancel / duress PIN | Local; PINs hashed in the encrypted state |
| SMS to trusted contacts | OS SMS composer (she presses Send). Our status is `composer_opened`, **not** `sent` |
| Call 112 / a contact | OS dialer (needs cellular, not data) |
| GPS fix | GPS works without data; the map tiles may not |
| Evidence recording, vault | On device, encrypted |
| Sakhi answers, legal / health library, helplines | Bundled corpus, on-device retrieval |
| Nearest help points | Bundled list; offline map packs if downloaded |
| Safe Mode listening (iPhone) | SoundAnalysis + MotherKWS + on-device speech, where supported |
| Bluetooth relay packet format | Built and tested in core (`relay.ts`); **no radio code yet**, see BLUETOOTH_SOS_ARCHITECTURE.md |

| Needs the internet | Why |
|---|---|
| Live tracking link, contact acknowledgements | Server Edge Functions `sos`, `track`, `contact-ack` |
| Sign-in, profile sync | Supabase Auth / REST |
| Place search, routing, traffic | Map providers |
| Voice input on locales without on-device support; all web voice input | Apple / browser speech services |

## Outbox

- One list `outbox` inside the **encrypted state file** (AES-GCM, key in Keychain/Keystore, this device only).
  Web: the web store.
- Key per incident `inc:<id>`; newest state replaces the old one (attempts reset). Writes use `save({ now: true })`
  so a crash right after an SOS doesn't lose it.
- Order: incidents first, then oldest first. Backoff 5 s, 10 s, 20 s… capped at 300 s.
- **Incidents are never dropped.** Other items are capped at 100, oldest dropped first.
- `settle()` keeps a newer state queued while an older one was in flight.
- Contact answers return through the incident's own tracking link and become coordinator `ACK` events; the
  coordinator, not the network code, decides whether escalation stops.
- The device credential `<uuid>.<secret>` lives in the Keychain; the server stores only a hash.

## Honest delivery states

`prepared → queued → composer_opened → sent → delivered | failed | simulated` (`sync.ts`). The app never shows
"delivered" for an SMS it only handed to the composer; demo mode is `simulated` and never dials real numbers.
The sync indicator is never green while anything is waiting (`syncStatus`).

## Tests

`packages/core/tests` covers enqueue/due/settle, backoff, never-drop and status text. Server side: PGlite RLS
suite (108 checks) and functions tests (6). **Not tested**: a real phone losing signal mid-SOS, airplane-mode
round trip on hardware, background flush when the OS suspends the app.
