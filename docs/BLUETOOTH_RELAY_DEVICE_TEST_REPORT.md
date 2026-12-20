# Bluetooth SOS relay — test report (v7, 2026-12-16)

Goal: with no mobile signal at all, a phone passes its SOS to nearby phones running the app. Those phones hold and forward it, and the first one with internet delivers it to the server. Design: `BLUETOOTH_SOS_ARCHITECTURE.md`.

## Layers and status

| Layer | Code | Status |
|---|---|---|
| Secure packet: Ed25519-signed, sealed to the server inbox key (relays can check but not read), TTL ≤ 6 h, ≤ 3 hops, ≤ 512 bytes, dedupe, rate limit | `packages/core/src/relay.ts` | implemented and tested (`relay.test.ts`) |
| BLE framing: MTU-aware fragmentation, sequence numbers, CRC-16/CCITT per frame, reassembly, duplicate handling, 10 s timeout, ≤ 8 concurrent partials, NACK + at most 3 resends | `packages/core/src/relay-frames.ts` (**new**) | implemented and tested (`relay-frames.test.ts`, 13 tests) |
| Radio: GATT service, advertising, scanning, background modes (iOS CoreBluetooth, Android BluetoothLeAdvertiser/Scanner + foreground service) | — | **not implemented** |
| Server ingest of relayed packets (`openSosPacket` in an Edge Function) | `relay.ts` has the server-side open; no function yet | not implemented |
| App UI | web shows "Planned, not built yet"; the phone has no relay toggle | honest |

## What the framing tests prove (simulated link, no radio)

- **Sizes:**
  - Every frame fits a single BLE write at MTU 23, 27, 64, 185, 247 and 517.
  - The reassembled bytes equal the original packet exactly.
  - The reassembled packet still passes `relayAccept`, so its signature is intact.
- **Out-of-order frames** reassemble correctly. Duplicates are ignored. A late copy after completion is never delivered twice.
- **A corrupted frame** is dropped by its CRC. The receiver lists exactly the missing sequence number in a NACK. The resent frame completes the packet.
- **Lossy link** (20 % frame loss plus random reordering, MTU 27, 50 trials): at least 45 of 50 are delivered within the resend budget. The rest wait for the next encounter, as designed.
- **Resends** stop after 3. Unknown sequence numbers in a NACK are ignored.
- **Stale partial messages** time out. Beyond 8 concurrent partials, new frames are refused (`busy`).
- **Malformed frames, empty packets, oversize packets and bad NACK lengths** are rejected.

## Not tested

No device test was performed, and none is claimed: no two phones were available. The native radio layer does not exist yet. To test it you need two or more physical phones (iPhone and/or Android). Simulators and emulators have no usable BLE peripheral role.

## 8 categories

| Category | Items |
|---|---|
| Implemented and tested | packet security, framing, reassembly, checksums, timeouts, retransmission (unit level) |
| Implemented, not fully verified | — |
| Demo-only | web "show the idea" button |
| Requires credentials | server inbox key pair for the ingest function |
| Requires external provider configuration | — |
| Requires physical hardware | all radio testing (2+ phones), range and battery measurements |
| Restricted by iOS/Android | iOS: background advertising is limited (overflow area, no local name), so the app must be open or use state restoration. Android 12+: BLUETOOTH_SCAN/ADVERTISE/CONNECT runtime permissions; a foreground service is needed for long relays |
| Not implemented | native GATT radio (iOS and Android), relay ingest Edge Function, relay settings UI |
