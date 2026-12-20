# R1.3 — SMS Hardware Test Plan & Status

**Status:** `IMPLEMENTED, HARDWARE TEST PENDING` (no physical Android phone with SIM was attached to this host during automated runs; only `emulator-5554` was connected).

## Implementation Verified in Code
- Native module: `apps/mobile/modules/mother-native/android/src/main/java/org/mother001/mothernative/SmsSender.kt`
- Features:
  - Runtime `SEND_SMS` permission check.
  - Airplane mode & missing-SIM pre-flight check (never silently fails).
  - Dual-SIM default subscription resolution (`SmsManager.createForSubscriptionId` on API 31+).
  - Multipart SMS splitting with per-part `PendingIntent` (`FLAG_IMMUTABLE`).
  - Honest `SENT` (`sent_to_carrier` vs `failed`) and `DELIVERED` (`delivered` vs `failed`) broadcast callbacks.
  - Duplicate-send guard (`incidentId:phone`) and retry on failure.
  - Strict Demo Mode guard: never sends real SMS when Demo Mode is enabled.

## Practical Hardware Test Procedure (OnePlus Nord 5)
1. Configure **3 controlled team-owned test phone numbers** (never real emergency services).
2. Turn Demo Mode **OFF** only for the controlled SIM test.
3. **Test A — Offline Data, Cellular Enabled**: Disable Wi-Fi and mobile data, keep cellular radio ON with active SIM. Trigger SOS. Record exact status callbacks (`queued` → `sent_to_carrier` → `delivered` if carrier supports delivery report) and recipient receipt times.
4. **Test B — True Airplane Mode**: Enable Airplane Mode (cellular OFF). Trigger SOS. Confirm app honestly displays `failed` (`Airplane mode is enabled — cellular radio is off`), NOT `sent`/`delivered`.
5. Record device model, Android version, carrier, timestamp, and GPS accuracy.

| Contact | Phone (synthetic/team test) | Airplane Mode Result | Data-Off Cellular Result | Delivery Callback |
|---|---|---|---|---|
| Contact 1 | Team Test SIM 1 | Pending hardware | Pending hardware | Pending |
| Contact 2 | Team Test SIM 2 | Pending hardware | Pending hardware | Pending |
| Contact 3 | Team Test SIM 3 | Pending hardware | Pending hardware | Pending |
