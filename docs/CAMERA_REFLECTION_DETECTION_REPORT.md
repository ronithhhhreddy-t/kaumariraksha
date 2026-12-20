# Camera reflection detection (Hidden Camera Check)

## How it works

- The live scan is Android only: `GlintCameraView.kt`, using CameraX and `GlintDetector.kt`.
- The back camera analyses about 1280×960 frames on the phone, and the torch blinks (1.6 s on, 0.6 s off).
- A **possible lens reflection** is a small, round, sharp bright dot that:
  - shows while the torch is on
  - disappears when it is off
  - stays put for several frames
- Dots that glow by themselves (LEDs, lamps) are classed as lights and ignored. Large patches and streaks (glass
  edges, metal) are rejected by size, shape and fill.
- **Red circle:** possible reflection. **Purple:** undecided. A percentage is shown next to each circle.
- The screen gives lighting guidance ("too bright: switch off the lights") and always says the colour is a reason
  to look closer, not proof. Nothing leaves the phone.
- She can label each scan (camera lens / glass / metal / mirror / LED / screw / …). The app keeps a tally of how
  often each object was flagged: a small field record, not an accuracy claim.

**Not claimed:** that all hidden cameras can be found. Many show no reflection at all (pinhole behind a cover, lens
pointed away, IR-cut glass).

## Results

| Check | Result | Evidence |
|---|---|---|
| A dot lit only by the torch → REFLECTION, confidence ≥ 0.7 | PASS | `GlintDetectorTest` (synthetic frames) |
| An always-lit dot (LED) → LIGHT_SOURCE, not flagged | PASS | same |
| A big bright patch, a long streak, noise, a dot on a bright wall → ignored | PASS | same (6 tests in all) |
| Live scan opens and the torch blinks, on the phone | PASS | OnePlus CPH2707, 20 Dec: preview shows, "Torch ON" alternates, counters update, no CameraX errors in logcat. First build failed (black preview, CameraX 5 s configure timeout); fixed with `shouldUseAndroidLayout = true` in GlintCameraView |
| Circles drawn on a real reflection | NOT TESTED | No reflective test object was in front of the camera during the session |
| False positives on real glass, metal, LEDs, screws, mirrors | NOT TESTED | Needs a test session with the objects; use the in-app labels |
| Detection of a real camera lens | NOT TESTED | No test camera available |
