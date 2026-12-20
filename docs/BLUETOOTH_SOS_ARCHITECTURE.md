# Bluetooth SOS relay — architecture and status

_v6, 16 Dec 2026. Code: `packages/core/src/relay.ts`, tests `packages/core/tests/relay.test.ts` (9 tests, passing)._

## What is built, and what is not

| Piece | Status |
|---|---|
| Relay packet format, signing, encryption, relay checks, server open | **Implemented and tested** (core, pure TypeScript) |
| SOS planner step `relay_ble` (no signal at all → relay) | Existed since v3 in `agent/planner.ts`; the app answers it with "Bluetooth relay is not built yet" (`apps/mobile/src/sos/engine.ts`) — still true |
| Native transport (Android BLE GATT / Nearby Connections, iOS Core Bluetooth) | **Not implemented** |
| Device signing-key registration on the server, relay ingest endpoint, replay table | **Not implemented** (design below; no table was created without an endpoint that uses it) |
| External BLE panic button | **Not implemented** (requires hardware) |

So today an offline SOS still uses only the phone's own channels: the local coordinator, SMS composer / dialer over
the mobile network, the watch, and the durable outbox that syncs when data returns
(`docs/OFFLINE_FIRST_ARCHITECTURE.md`).

## Honest limits (to keep in every UI and pitch)

- It helps only when **another phone with MOTHER:001 and relaying switched on** is within short Bluetooth range (not measured for this app) **and** that phone's OS lets the app run. It is not a public emergency network.
- It never reaches police by itself. A relay only carries the packet until *it* has internet and posts it to our
  server, which then alerts her own trusted contacts through the normal SOS path.
- iOS heavily limits background Bluetooth advertising (service UUIDs move to an overflow area, no local name, slow
  discovery). Android needs `BLUETOOTH_SCAN/ADVERTISE/CONNECT` and a foreground service. Behaviour will **not** be the
  same on both platforms and has not been measured on any device.

## Packet (≤ 512 bytes, one GATT write after MTU negotiation; measured 411–424 bytes)

```
{ v:1, id, o:<origin device uuid>, pk:<origin Ed25519 public key>, c:<created ms>, x:<expires ms>, m:<max hops ≤3>,
  h:<hops so far>, e:<ephemeral X25519 key>, n:<AES-GCM nonce>, d:<ciphertext>, s:<Ed25519 signature> }
```

- **Encrypted** to the server's relay inbox key: X25519 ECDH → HKDF-SHA256 → AES-256-GCM, header bound as AAD.
  A relay sees only the origin device id and timing — never her location, name, contacts or the incident id.
- **Signed** by the origin phone's own Ed25519 key over every field except `h` (relays must increment it).
- Body is a positional array `[incidentId, s|m, silent, lat, lng, acc, t(s), battery%]` — key names would have pushed it
  past 512 bytes. Coordinates are rounded to 1e-5° (~1 m).
- Libraries: `@noble/curves`, `@noble/hashes`, `@noble/ciphers` (already dependencies of core; audited, MIT).

## Checks

| Where | Check |
|---|---|
| Relay (`relayAccept`) | exact field set and types; size ≤ 512; created ≤ now + 5 min; not expired; expiry ≤ 6 h after creation; not seen before (seen-set expires with the packet); hops < max; signature valid against the packet's `pk`; rate ≤ 6 per origin and 60 total per 10 min. On accept it forwards with `h + 1`. |
| Server (`openSosPacket`) | same format/time checks; signature against the **registered** key for that device id (a packet with a self-made key passes a relay but not the server); replay list; then decrypt. |

Unsigned `h` means a malicious relay could reset the hop count; loops are still bounded by the seen-set on every
relay and the signed 6-hour expiry. Device keys live in the Keychain / Keystore; the public half would be registered
on a normal online sync, before it is ever needed offline.

## Next steps to make it real (in order)

1. Register `relay_public_key` per device during the existing `sos` device-credential flow (migration + Edge Function).
2. `relay` Edge Function: rate limit per IP, `openSosPacket`, insert into a `relay_receipts(packet_id primary key)`
   table, then feed the existing `sos_ingest` path with `source = 'ble_relay'`.
3. Android first: Nearby Connections (P2P_CLUSTER) or BLE GATT in a foreground service; opt-in "Help others nearby".
4. iOS: Core Bluetooth foreground relay only, then measure background behaviour before claiming anything.
5. Device tests: permission denied, Bluetooth off, locked screen,
   battery saver, reboot, duplicate relays, malicious packets — on real phones, logged per platform.
