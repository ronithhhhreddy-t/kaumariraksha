# Bluetooth SOS relay: hardware test report

_16 Dec 2026 · uncommitted · **No two physical phones were available, so this report does NOT claim that the relay
works over the air.** It compiles and its logic is tested with simulated radios. Design: `BLUETOOTH_SOS_ARCHITECTURE.md`.
Framing tests: `BLUETOOTH_RELAY_DEVICE_TEST_REPORT.md`._

## What was built in this pass

| Layer | File | What it does |
|---|---|---|
| iPhone radio | `apps/mobile/modules/mother-native/ios/RelayRadio.swift` | Core Bluetooth central (scan for the service, connect, discover, subscribe, queued acknowledged writes) and peripheral (advertise, accept writes, NACK by notify). State restoration identifiers. |
| Android radio | `…/android/…/RelayRadio.kt`, `RelayService.kt`, module `AndroidManifest.xml` | Scanner (service-UUID filter), advertiser (connectable, no device name), GATT server, GATT client with MTU 517 request, CCCD subscribe, acknowledged writes; `BLUETOOTH_SCAN/ADVERTISE/CONNECT`; "connected device" foreground service with a visible notification while on. |
| Protocol glue | `packages/core/src/relay-node.ts` | Fragmentation to the negotiated frame size, CRC-16, reassembly, NACK + bounded resend, then `relayAccept` (signature, expiry, hops, duplicate, rate), store-and-forward, upload. The same code runs on both platforms. |
| Phone service | `apps/mobile/src/sos/relay.ts`, `src/ui/relay-switch.tsx` | **Off by default.** Switch on Protect → SOS. Ed25519 relay key in Keychain/Keystore; registered online through `register_relay_key`; SOS planner step `relay_ble` reports `queued`, never "sent". |
| Server inbox | migrations `0015_relay_inbox.sql` + `0016_relay_key_demo_flag.sql` (**both applied to staging**), Edge Function `relay-inbox` (**deployed to staging** 16 Dec 2026, `RELAY_INBOX_SECRET` set) | Verifies against the device's **registered** key (not the one in the packet), refuses replays (`relay_packets`), decrypts with `RELAY_INBOX_SECRET`, then creates/updates **that device's** incident with source `ble_relay`. |

Wire contract (both platforms): service `6D0A0001-6D6F-7468-6572-303031424C45`, inbox (write with response)
`…0002…`, notify (NACK) `…0003…`. Data frame `[0xB1][msgId u16][seq][count][crc16][chunk]`. NACK
`[0xB2][msgId u16][n][seq…]`. Packet ≤ 512 bytes, TTL ≤ 6 h, max 3 hops, rate 6 per origin and 60 total per 10 min.

## Status

| Feature | Category |
|---|---|
| Packet seal / verify / replay / rate rules | **Implemented and tested** (unit) |
| Framing, CRC, NACK resend, multi-hop store-and-forward, upload | **Implemented and tested with simulated radios** (9 tests) |
| Server inbox SQL (register key, ingest, replay, revoked device, other device's SOS) | **Implemented and tested** (15 DB checks) and **applied to staging**; anon access checked live (refused) |
| Android radio on one emulator: permission, GATT server, advertising, foreground service, key registration on staging, clean stop | **Implemented and tested** (one device only: nothing to connect to) |
| iOS radio | **Implemented but not fully verified**: builds; in the simulator (no Bluetooth) the switch now refuses honestly. Radio itself not run (needs an iPhone) |
| Two phones exchanging an SOS over Bluetooth | **Requires physical hardware**: not tested |
| `relay-inbox` Edge Function live | **Implemented and tested** on staging (2 live tests, `server/supabase/live/relay-inbox.test.ts`). It runs a generated bundle of core's relay code (`npm run functions:relay`) because Supabase uploads only files inside `functions/`. A test fails if the bundle is stale |
| Two iPhones both in the background finding each other | **Blocked by OS** (iOS moves the service UUID into the background "overflow" area; discovery between two backgrounded iPhones is unreliable) |

## Test entries (no second device)

| Date | Platform | Device | Case | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| 16 Dec 2026 | Node / vitest | Mac, simulated radios | origin → relay → relay → server; inbox opens with registered key | 2 hops, SOS opened | as expected | Pass | `packages/core/tests/relay-node.test.ts` |
| 16 Dec 2026 | same | same | packet returns to a phone that has it | duplicate, no loop | as expected | Pass | same |
| 16 Dec 2026 | same | same | corrupted frame (MTU 43) | CRC drop → NACK → resend → intact | as expected | Pass | same |
| 16 Dec 2026 | same | same | last hop used | kept for upload, not forwarded | as expected (bug found and fixed) | Pass | same |
| 16 Dec 2026 | same | same | forged ciphertext, expired packet | rejected / not even held | as expected | Pass | same |
| 16 Dec 2026 | same | same | flood from one origin | 6 accepted, 3 rate limited | as expected | Pass | same |
| 16 Dec 2026 | same | same | unreachable peer; memory full; upload fails | ≤3 tries; her own SOS never dropped; kept for retry | as expected | Pass | same |
| 16 Dec 2026 | PGlite | Mac | register key with credential; wrong secret; bad key; anon ingest/read; replay; other device; revoked; rate limit; real phone not marked demo | as named | 15/15 | Pass | `server/supabase/tests/rls_07_relay_inbox.sql` |
| 16 Dec 2026 | Staging REST | — | malformed token / bad key → 400 (22023); anon `relay_ingest`, `relay_key_for`, `relay_packets` → 401 (42501) | refused | as expected | Pass | console run |
| 16 Dec 2026 | Staging, deployed `relay-inbox` | Node, fictional demo device | key registered like the app; SOS sealed with core's code; posted with 2 hops | 200 `{ok, duplicate:false}` only; demo `ble_relay` incident, location, "2 hops" event | as expected | Pass | `server/supabase/live/relay-inbox.test.ts` |
| 16 Dec 2026 | same | same | same packet again; ciphertext changed; never-registered device; right device id with another key; sealed 7 h ago; not JSON | duplicate; `bad_signature`; 403 `unknown_device`; 403 `bad_signature`; `expired`; 400 | as expected | Pass | same |
| 16 Dec 2026 | same | — | test rows left behind | none | 0 incidents, 0 relay packets | Pass | console count |
| 16 Dec 2026 | Android Gradle | Mac | `:mother-native:compileDebugKotlin` | compiles | BUILD SUCCESSFUL | Pass | build log (not kept) |
| 16 Dec 2026 | Android 16, staging Release | Pixel emulator (`Mother_Pixel`) | SOS screen | switch shown, **off by default** | as expected | Pass | `docs/evidence/relay/android-relay-switch-off.png` |
| 16 Dec 2026 | same | same | switch on → "Nearby devices" prompt → **Don't allow** | stays off; "Bluetooth permission was not given" | as expected | Pass | `…/android-nearby-devices-permission.png`, `…/android-relay-permission-denied.png` |
| 16 Dec 2026 | same | same | switch on → **Allow** | GATT server registered, relay service added (status 0), advertiser started; foreground service id 42, type connectedDevice, ongoing notification; key registered on staging | as expected | Pass | `…/android-relay-on-key-registered.png`; logcat (`BluetoothGattServer`, `BluetoothLeAdvertiser`); `dumpsys activity services` |
| 16 Dec 2026 | same | same | switch off | foreground service gone; GATT server closed | as expected | Pass | logcat `BluetoothGattServer: close()` |
| 16 Dec 2026 | iOS staging Release | iPhone 18 Pro Max simulator (no Bluetooth), Telugu UI | switch on (first build) | must not claim on | **green "On · key registered"**: false on | **Fail → fixed** | `docs/evidence/relay/ios-sim-before-fix-false-on-te.png` |
| 16 Dec 2026 | same, fixed build | same | app launch with the setting saved on | setting turned off | "Off" | Pass | simulator screenshot (not kept) |
| 16 Dec 2026 | same, fixed build | same | switch on | stays off; reason in Telugu | "This device has no Bluetooth for the relay" (te) | Pass | `docs/evidence/relay/ios-sim-after-fix-no-bluetooth-te.png` |
| 16 Dec 2026 | Android staging Release, fixed build | Pixel emulator | switch on, then off (regression) | still works | "On · key registered with the server", foreground service; then off | Pass | uiautomator + `dumpsys` |

Bug found in the iOS Simulator and fixed: the simulator has no Bluetooth, yet the switch turned green and read
"On · key registered with the server". iOS reports the radio as running before Core Bluetooth says whether
Bluetooth exists. Now:

- The relay counts as running only when Bluetooth is actually on. That covers both the switch and the SOS
  planner's `relay_ble` step.
- If the device has no Bluetooth, or permission is refused, the switch turns itself off and says why.
- If Bluetooth is off, it says "Not working · turn Bluetooth on".
- The relay key is registered only when the radio really runs.
- The reasons are shown in en/te/hi.

Before the fix the simulator had already registered its relay key on staging. That is a demo device row and is harmless.

Observed on staging: the emulator's device row says `platform: ios`. That row was created on 26 Nov 2026 by an older SOS
sync. Key registration only updates the key, so it kept the old value. The current insert code records the real
platform. The demo flag stayed `true`, as it should in demo mode.

Bug found in review and fixed by 0016: `register_relay_key` created a new device as demo, so a real phone that
registered its key before its first SOS would have had every later real SOS flagged as demo. The app now sends its
demo setting.

Bug found by the simulated test: a packet that had used its last hop was still offered to relay phones that appeared
later. Fixed with an explicit `forward` flag in `RelayNode`.

## Two-device checklist (to run on real phones)

Use two Android phones (Android 12+) first, then Android + iPhone, then two iPhones. Use a staging build with
`EXPO_PUBLIC_RELAY_INBOX_PUBLIC_KEY` set, migration 0015 applied, and `relay-inbox` deployed with `RELAY_INBOX_SECRET`.
Use demo mode only, so nothing reaches 112 or real contacts.

1. Phone A and phone B online: switch the relay on (both). Expect the Android notification "SOS relay is on" and the switch reading "key registered with the server".
2. Phone A: airplane mode on, Bluetooth on. Start a **demo** SOS. Expect the SOS sheet step "Bluetooth relay" = queued, with the honest note.
3. Phone B (online, 1–5 m away): within about 30 s it should receive the frames. Expect the incident in the admin console as source `ble_relay`, hop 1, and an incident event "received through the Bluetooth relay". Record the time to arrival.
4. Repeat at 10 m, 25 m, 50 m, through one wall, and in a pocket. Record success / time for each.
5. Duplicate: let B upload, then bring a third phone C. Expect no second incident (`relay_packets` replay).
6. Multi-hop: A offline, B offline in the middle, C online beyond A's range. Expect hop 2 at C.
7. Expiry: set the phone clock past the packet expiry or wait out a short test TTL. Expect a relay rejection `expired`.
8. Background: B's app in the background, screen locked, for 10 min (Android foreground service; iPhone background modes). Record whether it still receives.
9. Battery: relay on for 1 h idle. Record the battery drop on both phones.
10. Switch off: notification gone, advertising stops (check with a BLE scanner app such as nRF Connect).
11. Revoke the device in admin. Expect new packets refused with 403.

Record each step as: date, phones (model/OS), distance, result, time, evidence (screen recording without location).

## Honest limits shown in the app

It works only when another MOTHER:001 phone with the relay **on** is in Bluetooth range and its OS lets the app run.
Relay phones cannot read the SOS. It is not an emergency network and never reaches 112 by itself.
