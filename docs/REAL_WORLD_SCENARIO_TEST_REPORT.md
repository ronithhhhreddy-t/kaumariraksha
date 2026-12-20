# Real-world scenarios A–K — test report (v7, 2026-12-16)

No physical phone or watch was available, so no scenario was run on real hardware. Evidence comes from:

- the live staging suite (`npm run test:live`): **52/52**
- `verify:demo-users`: **38/38**
- unit tests (`npm test`): all green — core 402, web 22, admin 20, mobile 33, DB 122, functions 6
- the iOS simulator: navigation 30/30 and screenshots
- the Android emulator (see `ANDROID_DEVICE_TEST_REPORT.md`)

All SOS runs were demo runs. Nothing was sent to a real person or to 112.

Statuses used below:
- **Pass**: the scenario's steps ran and passed.
- **Partial**: some steps verified, others not; the missing parts are named.
- **Blocked**: needs credentials or hardware we do not have.

| | Scenario | Status | What ran | What did not |
|---|---|---|---|---|
| A | New user (en / te / hi) | Partial | Onboarding walk-through in the simulator in English (previous pass). State persisted across relaunch: the app reopened on the same step. Account creation through the app's own `auth.ts` against staging (live). Readiness summary. | Full te/hi walk-throughs this pass; permission grants on a device |
| B | Trusted contacts | **Pass** (server) | Live: invite → accept → owner sees active → owner removes → contact loses incident, location and Realtime access; expired, wrong-token and declined invitations refused; second link dead after acceptance; stranger sees nothing. Demo users: pending contact sees nothing; sharing-off contact sees no incidents. | The same flow tapped in the phone UI |
| C | SOS online | **Pass** (server + unit) | Live: demo SOS syncs, incident id and tracking link returned, SMS "simulated", no duplicate on retry, another device cannot edit, active contact sees it and stranger does not, location reaches the contact live, "I am on my way" reaches her phone, she resolves, a late retry cannot reopen. Unit: ladder, PIN / duress PIN. | Timeline viewed on a device |
| D | SOS offline | Partial | Unit: the outbox persists and retries. Live: the offline retry does not duplicate; a stale "active" cannot reopen a closed incident. | Airplane mode on a real phone; restart while offline on a device |
| E | SMS | **Blocked** | Composer statuses reviewed; Unicode SOS text built for te/hi (unit). | Provider sandbox: no SMS provider or Twilio credentials on staging; no consenting live test number authorised |
| F | WhatsApp | Partial | Click-to-chat link with prefilled text; status stays "opened — tap send" (never "sent"). | Cloud API (not implemented; needs Meta credentials); callbacks |
| G | Nearby safety | Partial (unit) | `zones.test.ts`: first reading never alerts; real worsening alerts once with reasons; GPS jitter does not re-alert; sensitivity moves the thresholds; low data → "rough" confidence. Maps provider chain live 8/8. | A simulated drive into a verified advisory on a device; stale/expired report expiry on a device |
| H | Protected journey | **Pass** (unit) + server | `journey.test.ts` (10): normal progress quiet; GPS noise ignored; short excursions ignored; sustained deviation asks once; "safe, taking a detour" stays quiet; "I need help" escalates; no answer in 2 min → check-in (never SOS); stalled cab asks. Live: a contact receives journey points in real time, a non-contact does not. | A real walk or drive |
| I | Watch SOS | Partial | Simulator: watch app builds, launches, shows Hold-for-SOS and honest "iPhone not reachable". Previous pass: watch → phone demo SOS and PIN hooks. | Pairing, haptics and reconnection on real hardware |
| J | Voice and Sakhi | Partial (unit) | Sakhi intent and outing tests: en / te / hi / Tenglish / Hinglish; safety gating (urgency, crisis); tool policy; RAG citations. | Spoken commands through the microphone; noise, accents, silence on a device |
| K | Failure and recovery | Partial | Unit / live: expired session → signed out on 400/401, kept offline; Supabase unreachable → features keep working locally; maps refuse honestly without a provider; SMS provider missing → "simulated" or "not configured"; navigation 30/30 without crashes. | Device reboot, storage full, Bluetooth off, permission revoked mid-SOS: device-only |

## Feature matrix summary

`APP_FEATURES` (the registry Sakhi, search and the drawer read) holds **58 features** (55 in the earlier report):

| | Phone has a screen | No phone screen (web, since the v5 simpler menu) |
|---|---|---|
| status `ready` | 35 | 12 (child QR, mother, pregnancy, danger signs, vaccines, nutrition, Manasu, children, kids, missing child, schemes, applications) |
| status `partial` | 8 (voice, Safe Mode, report, route, cab, tracker scan, camera check, my account) | 3 (night drop, disaster, ASHA) |

Every phone menu item (30) passed the navigation test on both iOS (simulator) and Android (emulator).
