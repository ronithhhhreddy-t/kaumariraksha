# Model card — MotherKWS 1.0 (keyword spotting)
- **What**: classifies ~1 s audio windows as `sos_word` (Kapadandi / Bachao / Help me family), `other_speech`, `background`.
- **How**: Apple Create ML sound classifier (pretrained audio feature print + trained head). 17 KB head. Runs on
  iPhone through SoundAnalysis (`modules/mother-native`), fully offline.
- **Training data**: synthetic only — see DATA_CARDS/kws.md. No real users' voices.
- **Evaluation** (held-out voices): recall clean 68 %, 10 dB 61 %, 0 dB 54 %, muffled 37 %, far 55 %; false accepts
  6.2 % of non-keyword clips. **Below target** (≥ 90 % recall at 10 dB; ≤ 1 false accept / 10 h).
- **Intended use**: an extra signal (threshold 0.85) behind the 10 s cancellable countdown; never decides alone.
- **Failure cases**: whispered / muffled speech, unfamiliar accents, TV dialogue with similar words.
- **Next**: consented volunteer recordings; few-shot personalisation from enrolment clips (planned).
