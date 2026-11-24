# Model card — distress sounds
Apple SoundAnalysis built-in classifier (version 1, 303 classes, on device). Mapped classes → scream, shout,
glass, impact, gunshot, cracker, baby_cry, speech, music. Speaker-likeness rule (sub-bass share + loudness
flatness) for the replay penalty. Not separately evaluated; no replay-attack model trained (needs re-recorded
data through TV / phone speakers in real rooms). Fusion (packages/core/fusion.ts) makes every decision.
