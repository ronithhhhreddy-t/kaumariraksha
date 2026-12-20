# Limitations (also shown in the app: Settings → About & limitations)

## iPhone
- iOS cannot send SMS or place calls silently. A silent SOS on iPhone relies on the optional server; otherwise
  the SMS composer needs one tap. The watch and the SOS sheet keep the message ready.
- Safe Mode listening runs only while the app is open or keeps an active audio session (orange microphone dot).
- The home-screen app **name** cannot change with a disguise. Alternate **icons** are possible but iOS shows a
  system alert when the icon changes, so choose during onboarding (icon switching is not wired in this build).
- No quick-settings tile or boot receiver on iPhone (Android build).
- Bluetooth SOS relay (off by default) only helps when another MOTHER:001 phone with the relay on is nearby; two iPhones that are both in the background rarely find each other. Not tested on real phones yet.
- Background location for an SOS uses “Always” permission; if the user grants only “While using”, updates stop
  when the app is suspended.

## Apple Watch (verify against current Apple docs each release)
- The watch can't send SMS by itself; it relies on the phone, the backend, or a call the user taps.
- No continuous background microphone or raw motion processing outside an active (workout) session.
- The fall-detection API needs Apple's entitlement (not granted) and reports after Apple's own SOS flow.
- The installed watch app name / icon can't change per disguise (named neutrally “MOTHER”).
- Live heart rate needs an active session; HealthKit history alone is not real-time.
- On-watch keyword spotting during a session is designed (setting exists) but **not implemented** yet.
- SOS step texts from the coordinator (“record audio — done …”) are English on the iPhone plan card and the
  watch, in every language; screen chrome, buttons and alerts are translated.
- WatchConnectivity can wake the iPhone app only in some cases; a queued SOS is delivered when the iPhone app
  next runs. With the backend, the watch posts directly.

## AI
- MotherKWS was trained only on synthetic system voices and misses its targets on unseen voices (TEST_REPORT §3.1).
- No replay-attack (speaker) model; a rule is used.
- Text models are trained on templates; Hindi / Telugu generalisation is weak (TEST_REPORT §3.3).
- Sakhi v4 is our own on-device AI (rules + lexicon + trained intent model + cited retrieval), not a generative
  LLM: wording is fixed per situation. On phrasings nobody has tested it gets about 60–65 % of replies fully
  right on first sight (held-out sets, docs/MODEL_CARDS/sakhi.md); danger, crisis and misuse paths are the most
  covered. Telugu / Hindi lines and legal / clinical summaries need human review.
- Sakhi understands te / hi / en (+ romanised); other Indian scripts get a reply in the UI language.
- LoRA fine-tuning script for an optional rewording model is provided, not run (needs GPU).
- On-device ASR is Apple's Speech framework (Telugu / Hindi availability depends on the iOS version and
  downloaded languages), not our own model. No OCR model yet.
- Pre-recorded “voice” prompts are synthesised with system voices, not human recordings yet.

## Data and content
- Help points are demo data with approximate pins unless marked verified; no local phone numbers.
- Thalliki Vandanam and Deepam-2 are unverified (news only); Stree Shakti partly verified (third-party G.O. copy).
- Legal, clinical and nutrition content needs professional review (docs/REVIEWS.md).
- Satellite / transit map modes are off (no licensed source). Routing server not connected (compass guidance).
- Offline map packs use OpenFreeMap tiles; check their usage policy before a large rollout.

## Backend / admin portal
- The admin portal runs on seeded demo data; Supabase migrations, RLS tests and Edge Functions are written but
  were not deployed or run here (no Docker / project). SMS needs a TRAI DLT-registered provider.
- 112 / ERSS, AP Shakti, IMD and APSDMA integrations: **not connected** (manual workflows instead).

## Platforms not built in this round
- Android: sound / voice listening and dictation (iPhone-only Swift for now); Wear OS; the DIY ESP32 band. BLE heart-rate straps (react-native-ble-plx) are planned with Android.
