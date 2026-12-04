# Sound detection report: Safe Mode

**Sources:**
- `packages/core/src/sound.ts`: the pipeline, shared by iPhone and web
- `ml/sound/eval.ts`: the evaluation script
- `ml/sound/out/report.md`: held-out results
- `ml/sound/first-run.md`: results before the one tuning change
- `ml/sound/DATASET_PLAN.md`: licensed audio still needed

## 1. What it does
1. **Detection (iPhone):**
   - Apple SoundAnalysis classifier (scream, shout, glass, gunshot-like, siren…)
   - MotherKWS, our keyword model ("Kapadandi", "Bachao", "Help me")
   - on-device speech recognition for her code word
   - a speaker-likeness score
2. **Honest category:** e.g. "possible scream", "gunshot-like acoustic event". It never says "gunshot" or "attack".
3. **Media context:**
   - the OS reports another app playing audio
   - a speaker-like spectrum
   - repeating patterns
   - laughter
   - transcript words ("just kidding", film dialogue)
4. **Fusion with motion** (fall, struggle, being shoved), time of day, and festival mode.
5. **Confidence → tier:**

   | Confidence | Action |
   |---|---|
   | LOW | nothing |
   | MEDIUM | a discreet "Are you okay?" check-in |
   | HIGH | the configurable countdown |
   | Confirmed by her (or the countdown runs out) | the SOS coordinator |

   An unanswered check-in becomes the countdown. Media context caps the result at a check-in, and a high score alone never skips the countdown.
6. **Privacy:** no raw audio is uploaded, and nothing is recorded in the background. Evidence recording happens only during an active SOS, encrypted, on the phone.

## 2. Evaluation (simulated classifier outputs, a logic check, not real audio)
There are 20 scene types: 8 distress and 12 non-distress, including TV, phone-video, laptop-speaker, movie and comedy
screams, kids playing, crowds, music, crackers, sirens and a pressure cooker. Each scene was run 200 times on
held-out seeds that were not used while choosing thresholds.

| | v4 pipeline | v3 fusion only |
|---|---|---|
| Distress → any alert (sensitivity) | **97.4 %** | 74.9 % |
| Distress → countdown | 62.5 % | 62.4 % |
| Missed distress events (of 1,600) | 41 | 402 |
| Countdown precision | **95.2 %** | 72.0 % |
| Non-distress → false countdown | **2.1 %** | 16.2 % |
| Non-distress → check-in | 13.0 % | 0 % |
| **False alarms per hour** (simulated noisy evening, 98 non-distress events) | **2 countdowns + 14 check-ins** | 9 countdowns |

**Before the one tuning change** (`first-run.md`), countdown sensitivity was 12.5 %. It is reported as is.

**Weak spots on held-out seeds** (ignore / check-in / countdown out of 200):
- **Laptop speaker playing a horror trailer:** 42 runs still reach a countdown.
- **Comedy scene:** 8 runs reach a countdown.
- **"Bachao!" with a scream in daylight:** 195 check-ins and 0 countdowns. It reaches her by check-in, which is slower but not lost.
- **Single bang at night:** 36 of 200 runs are ignored.

## 3. What this does NOT show
- **Real hearing accuracy.** How well the classifiers hear real screams through a real microphone is unknown until the licensed audio set in `DATASET_PLAN.md` is evaluated. No audio was downloaded; that needs your approval of each licence.
- **Real devices.** No physical iPhone was tested. The simulator has no live microphone.
- **Proof of danger.** Audio alone never proves that someone is in danger, and the app never claims it does.

## 4. Platform limits
| | iPhone | Android | Web |
|---|---|---|---|
| Sound + keyword listening | While the app is open, or during an active audio session. iOS forbids background listening. | **Not available yet.** The classifiers are iOS native code. Safe Mode on Android runs shake and fall detection only, and says so on screen. | v3 fusion while the page is open |
| Background | Not possible (Apple rule) | Possible later with a microphone foreground service and a visible notification. Not built. | No |
