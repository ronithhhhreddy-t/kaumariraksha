# Logging and user-facing errors (27 Nov 2026)

## 1. Logging rules (phone app: `apps/mobile/src/platform/log.ts`)

- `log.trace(tag, msg)`: diagnostic lines (route name, SOS phase, sync item ids). Written **only** in a development
  build or with Demo mode on (the emulator tests read them from logcat). A normal release writes nothing.
- `log.warn(tag, msg, detail)`: a failure the user does not need to see raw. **Development builds only.**
- Everything passes through `redact()` first: authorization headers and bearer tokens, API keys, `pin=`/`password=`/
  `otp=`/`token=`/code-word values, emails, JWTs and long tokens, phone numbers, coordinates.
- What is **never passed** to log at all (code audit of every `log.*` call): PINs, passwords, medical details, vault
  content, Sakhi conversations, invitation tokens, contact names or numbers. SOS lines carry the incident id and
  phase only.
- No `console.*` call remains in app code outside `log.ts` and the map library shim (`maplog.ts`, which only
  silences MapLibre's red development overlay).
- Tests: `apps/mobile/tests/log.test.ts` (redaction of phone, email, coordinates, tokens, auth headers, PINs,
  passwords, OTPs; trace silent unless Demo mode).

Audit records are not affected: the admin audit log (hash chain, `public.audit_verify()`) and the server's
`incident_events` timeline are records, not debug logs. They are kept and verified as before.

Web app: errors go to the browser console (developer tools only). The page itself shows a fixed sentence ("Something
went wrong on this page. Go back and try again. Your SOS button and saved data are not affected.") and never the
exception text (changed this phase). Admin portal: server errors are mapped by `staffError()` to a plain sentence
(role not allowed / no connection / needs a second approver / generic); the raw message reaches the console in
development builds only.

## 2. User-facing errors: what each situation shows

| Situation | What she sees | Where | Verified |
|---|---|---|---|
| No network (account, invites) | "No connection." | auth.ts | live test + code |
| Wrong password | "Email or password is wrong." | auth.ts | live test |
| Session expired | silent token refresh; if that fails, the account screen shows signed out | auth.ts `accessToken()` | live test (expired token refreshed) |
| Invitation expired / used | "This invitation has expired or was already used. Ask her to send a new one." | auth.ts | live test |
| Invalid invitation link | "This invitation link is not valid." | auth.ts | live test |
| Microphone denied (Sakhi voice) | "Voice input is not available right now. Check the microphone permission, or type instead." (en/te/hi) | voice.ts | **seen on Android emulator** |
| Microphone denied (Safe Mode) | "Microphone permission is off…" | safemode.ts | code |
| Safe Mode listener stops | "Safe Mode stopped listening. Turn it on again; if it keeps stopping, restart the phone." | safemode.ts | code |
| SOS without microphone | step shows "Microphone not available on this phone right now" / "Microphone permission is off…" | engine.ts | **seen on Android** (SOS plan) |
| Map pack download fails | "Could not download this map pack. Check Wi-Fi and free space, then try again." (en/te/hi) | map, downloads | code |
| Map pack on mobile data | "Map packs download on Wi-Fi only." | map, downloads | code |
| Notifications denied (vaccines) | "Notifications are off. Turn them on in your phone settings…" (en/te/hi) | vaccines | code |
| Backend unavailable (SOS sync) | nothing blocks: SMS path continues; outbox retries with back-off; plan step stays "queued" | sync.ts | earlier offline tests |
| Demo mode dial | "Demo mode: 112 is not dialled." (en/te/hi) | helplines, danger signs | code |
| A page crashes (web) | fixed sentence, no exception text | web router | code |

No screen reports success when an action failed. Every `{ ok: false }` path above shows an error banner or alert.
Failed uploads and failed notifications are not reported as "sent". The SOS plan keeps their step as
failed/queued.

## 3. Remaining

- Upload of SOS audio chunks has no separate user-visible error beyond the plan step. This is acceptable during an
  SOS, where she should not be asked to act on it.
- Some technical screens (Demo-mode diagnostics, Settings test number) remain English-only by design.
