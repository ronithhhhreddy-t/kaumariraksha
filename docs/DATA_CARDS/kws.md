# Data card — KWS
- **Source**: generated on this Mac by `ml/kws/make_dataset.swift` with macOS system voices (Geeta te-IN, Lekha
  hi-IN, Aman / Tara / Rishi en-IN, Daniel, Karen, Kathy, Fred, Ralph, Junior, Soumya, Piya, Whisper, Moira, Tessa,
  Vani) and synthesised noise (white / pink / brown, traffic + horns, rain, fan hum, wind, crackers, drums, TV-like
  band-limited speech, babble). No downloaded corpora, no personal data.
- **Licence**: generated audio used only for training; not redistributed (gitignored).
- **Splits**: by voice. Test voices Rishi, Moira, Tessa, Vani are never in training. Train 10,797 clips
  (sos_word 3,380 · other_speech 6,857 · background 560), test 1,289.
- **Conditions in test**: clean, 10 dB traffic, 0 dB random noise, muffled + fan, far-field reverb.
- **Gaps**: no real voices, children, crying / breathless speech, real rooms or phone microphones.
