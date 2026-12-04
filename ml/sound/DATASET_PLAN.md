# Sound detection — audio dataset plan (not downloaded yet)

`ml/sound/eval.ts` only checks the **decision logic** on simulated classifier outputs. A real evaluation needs labelled
audio. Nothing below has been downloaded: each needs the team's go-ahead (size, licence) and none may be redistributed
inside the app. Licences must be re-checked on the dataset's own page before use.

| Source | What it gives | Licence (as published; verify) | Use |
|---|---|---|---|
| FSD50K (Freesound, UPF) | ~51 k clips, AudioSet ontology: screaming, shout, glass, gunshot/gunfire, siren, laughter, crowd, music | CC-BY / CC0 per clip (some CC-BY-NC) | train + test (keep per-clip licence) |
| ESC-50 | 2 000 × 5 s environmental clips (glass breaking, siren, crying baby, laughing…) | CC BY-NC 3.0 | **evaluation only** (non-commercial) |
| UrbanSound8K | 8 732 urban clips incl. gun shot, siren, children playing, street music | CC BY-NC 3.0 | **evaluation only** |
| AudioSet (Google) | labels for 2 M YouTube segments | labels CC BY 4.0; audio = YouTube terms | label taxonomy only; no clip download |
| Consent recordings (team / volunteers) | Telugu / Hindi / English "Kapadandi", "Bachao", "Help me", screams in real rooms, phone-in-pocket | written consent form, project-only use | KWS + held-out test |
| TV / film audio | only from licensed or public-domain material | per source | media-negative test set |

## Splits (to avoid near-duplicate leakage)
- Split **by source recording / speaker / Freesound uploader**, never by clip, so the same scream never sits in train and test.
- Held-out test = a source group never used for tuning; first-run results committed like Sakhi's held-out sets.
- Augmentation (clearly labelled synthetic): room impulse responses (small room, bathroom, street), distance 1–8 m,
  playback through a phone speaker / laptop / TV and re-recording (media negatives), background noise at 0–20 dB SNR.

## Metrics to report
Confusion matrix per category · sensitivity / precision per category · **false alarms per hour** on long negative
recordings (TV evening, market, bus, kitchen) · missed events · media-vs-real accuracy · per-device results.

## Privacy rules
Only consented recordings; processed on the device; temporary buffers deleted after each analysis window; no audio is
uploaded by Safe Mode. Evidence recording during an SOS is separate, encrypted and kept only in her vault.

## iOS limit
Safe Mode listens only while the app is open or an audio session is active (iOS does not allow always-on background
listening for this purpose). Battery: continuous classification costs roughly what a voice call does; the app says so.
