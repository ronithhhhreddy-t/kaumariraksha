# SOS network check and alerts

## What the app does

- **When an SOS starts,** it reads:
  - airplane mode
  - mobile network (in service / emergency only / no service / no SIM / off)
  - Wi-Fi, mobile data and working internet
  - whether this phone can send SMS at all

  The values come from `SmsSender.kt` `telephonyStatus` and are recorded in the SOS plan notes.
- **Airplane mode / no mobile network:**
  - Texts to trusted contacts are **queued**; the screen says "Waiting for the mobile network".
  - The phone checks every 5 s and sends them as soon as the network is back.
  - If Wi-Fi has internet, the server alert goes over Wi-Fi.
  - A large button opens **Android's emergency dialler** with 112. She presses Call; Android lets that call through
    in airplane mode.
- **Normal network:** SMS go out automatically, with location, time, map link and her name. Each contact's status
  is shown as Android reports it: queued / sent to carrier / delivered / failed.

## What it does not do, and why

**No automatic call to 112 or any helpline.** You asked for this; it was not built. Android only lets the user place
emergency calls: an app's call request to 112 opens the dialler instead. The app also has no call permission. And
an ordinary call can't connect in airplane mode anyway. The app gets the dialler ready with one tap instead.

## Results

| Check | Result | Evidence |
|---|---|---|
| Airplane mode: plan queues texts, adds the dialler step, never calls without a tap | PASS | `packages/core/tests/sos-network.test.ts` (4 tests) |
| No step ever calls without a tap (all network states) | PASS | same |
| Mobile app type check, core suite (668 tests) | PASS | `npx tsc`, `npm run test:core` |
| SMS delivery reports on the phone | PASS on 19 Dec (earlier report), not repeated |  |
| Airplane-mode SOS on the phone: queued, then sent when the network returns | NOT TESTED | Sends real texts: needs the owner present and ready |
| Emergency dialler button on the phone | NOT TESTED | Must not be pressed through to a call during testing |
| WhatsApp alert | NOT TESTED | Needs a configured WhatsApp Business account (server side) |
