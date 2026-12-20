# Physical device test plan (V9)

_16 Dec 2026. **None of this has been run on physical hardware.** No physical phone or watch was connected to the
build Mac (`xcrun devicectl list devices` shows only simulators and an unavailable iPad; `adb devices` only the
emulator). Every row below is a test to run, with its expected result. Record results in the matching report._

Rules for every test: **staging build** (`MOTHER_BUILD=staging`), **Demo mode on** unless the row says otherwise,
recipients are **team-owned phones of people who agreed**, never 112, never a real trusted contact. Write the device
model, OS version and build number on each row. Never put phone numbers, tokens or exact home coordinates in a report.

## Builds to install

| Build | How | Check before testing |
|---|---|---|
| Android staging Release | `MOTHER_BUILD=staging npx expo run:android --variant release` (or the APK from `docs/FINAL_PLATFORM_BUILD_MATRIX.md`) | More → Your account shows the STAGING Quick Login panel |
| Android normal Release | same without `MOTHER_BUILD` | no Quick Login panel anywhere; `scripts/scan-secrets.ts --production <apk>` passes |
| iPhone staging | Xcode, Release, signed with your team (`APPLE_TEAM_ID`) | as above |
| Apple Watch | installs with the iPhone app (watch target) | watch app opens, shows "Connected" |

## A. Two Android phones (A = the woman, B = a relay phone)

| # | Test | Steps | Expected |
|---|---|---|---|
| A1 | Install, onboarding, Quick Login | install staging build on both; Quick Login as Demo Woman on A, Demo User 2 on B | each shows its own user id in Your account; restart keeps the session |
| A2 | Permissions denied | deny location, microphone, nearby devices, notifications one by one | each screen says what does not work and how to turn it on; SOS still starts |
| A3 | Battery optimisation | Settings → Apps → MOTHER:001 → Battery: Restricted, then Unrestricted; repeat A5 and A11 each way | record whether location and relay keep running. **The app has no battery-optimisation warning yet** (not implemented): if Restricted stops them, that is a finding to fix |
| A4 | Locked screen | start Demo SOS, then lock A for 5 min | SOS keeps running (location updates, recording chunks), PIN needed to stop. **Starting SOS from the lock screen** (button pattern or widget) is not implemented; the watch (C4) is the hands-free route |
| A5 | Background | start Walk With Me; switch to another app for 10 min | location trail keeps updating on staging (Realtime on web track page) |
| A6 | Notifications | contact acknowledges on B (web track link) | A gets a notification "Acknowledged" |
| A7 | Offline SOS | airplane mode on A; Demo SOS | SOS screen shows SMS/server as queued, never "sent"; after airplane off, server incident appears and queue empties |
| A8 | **Bluetooth relay** | A: relay on, internet off (airplane + Bluetooth back on). B: relay on, internet on, within 5 m. A: Demo SOS | within ~30 s staging has a `ble_relay` demo incident for A's device with A's location and hop count 1; A's SOS screen shows relay as "handed to a nearby phone", not "delivered" |
| A9 | Relay: both offline | both phones offline; A triggers | B stores the packet; when B goes online it uploads once; duplicate uploads answer `duplicate:true` |
| A10 | Relay: Bluetooth off / permission denied on B | | A's packet is not picked up; A's screen keeps "waiting for a relay phone" |
| A11 | Relay: B in background / locked | B screen off for 5 min, A triggers | Android foreground service keeps scanning: packet arrives (record the delay) |
| A12 | Relay: restart | force-stop B, reopen | relay switch state kept; it starts scanning again |
| A13 | Relay: MTU / fragmentation | log `[relay] mtu` on both; trigger with full payload | packet reassembled; server accepts; record negotiated MTU |
| A14 | Correct / wrong PIN | stop SOS with the normal PIN; then try a wrong PIN 5× | normal PIN stops; wrong PIN refused with lockout; the SOS PIN "stops" on screen but continues silently |
| A15 | Device reboot during SOS | reboot A mid-SOS, then open the app | the active SOS is still there and its queue resumes (state is saved). The app does **not** restart itself after a reboot (no boot receiver): until she opens it, nothing runs. Record the gap |

## B. iPhone

| # | Test | Expected |
|---|---|---|
| B1 | Install, Quick Login, restart | same as A1 |
| B2 | Bluetooth permission prompt, deny then allow | deny: relay switch turns itself off with "Bluetooth permission was not given"; allow: "On · key registered" |
| B3 | Core Bluetooth relay with an Android phone | iPhone relay on (foreground), Android A offline triggers | iPhone uploads; staging incident as A8. Then iPhone in background: record whether it still receives (iOS limits background scanning; expected slower or none) |
| B4 | iPhone as origin | iPhone offline, Android B relaying | as A8 with roles swapped |
| B5 | SOS + evidence | Demo SOS for 40 s with mic allowed | 2 recordings in the vault; "Back up encrypted copy" shows progress, then "In your account" |
| B6 | Evidence: interrupted upload | airplane mode during backup, then off, tap Resume | finished parts kept, upload completes, "Check integrity" passes |
| B7 | Evidence: share / revoke / delete | share with Trusted Contact 1 (24 h), check access history, revoke, delete copy | history lists share, open, revoke, delete; after revoke the contact cannot open it |
| B8 | Location + background | Walk With Me, lock phone 10 min | trail continues (blue indicator), web track page updates |
| B9 | Offline persistence | airplane mode, add a note to the vault, kill app, reopen | note still there; vault needs the PIN |

## C. Apple Watch (paired to the iPhone)

| # | Test | Expected |
|---|---|---|
| C1 | Install | watch app appears after the iPhone install |
| C2 | Connection | watch shows the iPhone's state (protected / demo) within 5 s of opening |
| C3 | Haptics | start SOS on iPhone: watch taps; stop: confirmation tap |
| C4 | SOS from watch | hold SOS on the watch | iPhone starts Demo SOS; staging incident has source watch |
| C5 | Emergency state sync | stop SOS on the iPhone with PIN | watch returns to normal within 5 s |
| C6 | Disconnection | Bluetooth off on the iPhone, trigger SOS on watch | watch says it cannot reach the iPhone and what to do (call from the watch if it has cellular); no false "sent" |
| C7 | Reconnection | Bluetooth back on | queued watch SOS reaches the iPhone once, not twice |
| C8 | Journey status | start Walk With Me on the iPhone | watch shows the journey and time left |

The 12-step watch checklist in `WATCHOS_HARDWARE_TEST_REPORT.md` has the detailed steps for C1–C8.

## D. Live messaging (only after credentials are set; see `MESSAGING_PROVIDER_SETUP.md`)

| # | Test | Expected |
|---|---|---|
| D1 | Twilio test credentials, magic number `+15005550006` | accepted; no real SMS |
| D2 | Live SMS to one consenting team phone (English, Telugu, Hindi) | accepted → delivered only after Twilio's callback; Telugu/Hindi arrive intact (UCS-2) |
| D3 | Invalid number | failed with the provider's reason, no retry |
| D4 | WhatsApp test number → one consenting team phone, approved template | accepted → delivered/read via webhook; a duplicate webhook does not double-count |
| D5 | Wrong webhook signature | 401, nothing stored |
