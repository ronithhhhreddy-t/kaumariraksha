# Computer vision evaluation

_16 Dec 2026. Result: **no computer-vision model is in the app.** This page records what was considered and why._

## What exists without CV

- **Hidden Camera Check** (`apps/mobile/app/(tabs)/more/private/camera-check.tsx`): a guided sweep — checklist of
  hiding places, the torch-glint method, and a magnetometer reading. The screen says it helps her look and is
  **not a detector or a guarantee**.
- **Tracker Scan**: Bluetooth advertisement scan (not vision).

## Candidates

| Use | Tool | Licence | Decision |
|---|---|---|---|
| Lens-glint finder (camera preview + bright-spot detection while she sweeps the torch) | MediaPipe (Apache-2.0) or plain frame thresholding | Apache-2.0 | **Worth prototyping.** Not built. Needs real-room tests with known cameras; false positives from screws, LEDs, mirrors. |
| Document scan for evidence (FIR copy, medical report) | OS document scanner (VisionKit / ML Kit) | OS | Possible later; no model to ship. |
| Licence-plate text from a cab photo | OS text recognition | OS | Possible later, on-device only, her own photo only. |

## Not allowed

Face recognition, identifying people, gender or age classification, emotion detection, tracking other people,
and any covert capture. These are excluded by the brief and by MOTHER's privacy rules, whatever the use case.

## Before anything ships

A model card with a measured false-positive rate in real rooms, wording that never promises detection, and
processing on the device only (no frames stored or uploaded).
