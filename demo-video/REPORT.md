# Demo video — report

**File:** `demo-video/kaumari-raksha-demo.mp4`, 1920×1080, 30 fps, H.264 + AAC, **2 min 29 s** (149.3 s), **−16.0 LUFS** integrated, −1.5 dBTP true peak.
Rebuild steps: [README.md](README.md). Script and voiceover lines: [SCRIPT.md](SCRIPT.md).

## What it shows

The app is for Android and iOS, and the intro says so in its text and voiceover. The demo itself shows the iOS app in
full (iPhone 18 Pro Max simulator, Release build, demo profile) and its Apple Watch app, then the admin portal as the
only web piece. The web PWA is left out, as asked. Device on the right; kicker, title, subtitle, chips
and one voiceover line per scene on the left, on the app's Mulberry & Blush gradient, in the app's fonts (Plus Jakarta
Sans + Instrument Serif italic).

| # | Scene | What is on screen |
|---|---|---|
| 0 | Intro | Kaumari Raksha / MOTHER:001 title card: "Women's safety · Android & iOS", chips Android & iPhone, Apple Watch, On-device AI, Admin portal |
| 1 | Setup | Language, trusted contact, PIN, "You're protected" |
| 2 | Home | Status card, "Am I safe here?" score, contacts, quick actions |
| 3 | Menu | The one simple menu: Emergency, Travel Safe, Stay Private, Help & Rights |
| 4 | SOS | Hold 3 s, SOS active, emergency activity (location, audio evidence, server, escalation) |
| 5 | Cancel / PIN | PIN pad, PIN entered, "SOS cancelled" (the duress PIN looks the same) |
| 6 | Apple Watch | Hold SOS on the watch, 3-2-1, "Your circle is being alerted", hand-off to the iPhone |
| 7 | Travel Safe | Apple Maps, help nearby, police station details, route with safety check |
| 8 | Walk With Me + Fake Call | Arrival timer, checked in safe, incoming call from "Amma", call running |
| 9 | **AI · Sakhi** | Question in Tenglish, answer with PWDVA / BNS sections cited, actions, "On this phone" |
| 10 | **AI · Danger check** | "A man with a knife is following me" → SOS countdown → SOS active |
| 11 | **AI · Scam check** | "Digital arrest" answer with 1930, scam checker on a fake KYC SMS |
| 12 | **AI · Safe Mode** | Scream + jolt → countdown; TV-serial scream → nothing sent |
| 13 | Stay Private | Tracker Scan (demo example), Phone Privacy Check 3 of 5 |
| 14 | Disguise | Calc+ works as a calculator (12 × 4 = 48); PIN + "=" opens the app |
| 15 | Admin portal | Live incidents (duress flag), city map, AI evaluation |
| 16 | Outro | Tagline |

## Voices

- **Video narrator:** ElevenLabs **Phalguni – Indian Female Narrator** (`L3byiSo8keRhAPMA93vd`), `eleven_v4`, one take per
  line (ids in `work/vo-ids.json`). Line 10 was regenerated once (new wording), and the intro line (v00) once to say Android and iOS; the old takes are
  kept in `work/`.
- **Inside the app (new):** the robotic text-to-speech lines are replaced with bundled ElevenLabs studio recordings,
  played offline (nothing is sent anywhere at runtime):

  | Role | English | Telugu | Hindi |
  |---|---|---|---|
  | App voice (SOS started, "Are you okay?", setup, intro cards) | Phalguni | Rajeswari | Usha – Composed and Reassuring |
  | Fake caller "Amma" | Devika – Warm Hindi Narrator | Sudha-Devarakonda | Devika |

  Sakhi's live answers can't be pre-recorded, so they use the most natural voice installed on the iPhone (Premium,
  then Enhanced, Indian locale, female), picked automatically, with the user's own choice and speed respected. Every
  line, its voice and generation id: `apps/mobile/assets/voice/README.md`.

The video's soundtrack is the narrator plus synthesised low sound effects (whoosh at cuts, soft bells on title cards and
success moments, a ducked pad); simulator recordings carry no app audio.

## Privacy

All data on screen is the app's seeded demo profile ("Sravani", contacts Amma / Ravi / Lakshmi with +91 55555 test
numbers) and the admin portal's demo data (persona "Kavya (project team)"); demo mode never dials 112/108/181. Blurred
anyway:

- the trusted contact's phone number while it is typed (setup) and on the saved contact card;
- the "Demo: use 1234 / 9999" hint button on the PIN screens (a demo-only control).

No emails, payment QR codes, real names or dev login buttons appear. The map shows the public demo location (Dwaraka
Nagar, Visakhapatnam) and public help points. Checked by zooming into the final frames.

## Not applicable

- **Payments / ratings:** the app has no payments, ratings or receipts, and `.env` holds no payment links, so the
  template's payment steps were dropped. No keys were printed.
- **Headroom:** not used; it is unrelated to this app.
- **Web PWA:** excluded on your direction; the admin portal is the only web piece.

## Bugs fixed while recording

| Bug | Fix | Files |
|---|---|---|
| The app's spoken lines were robotic device TTS | Bundled ElevenLabs recordings in EN/TE/HI; best iPhone voice for Sakhi | `src/audio/prompts.ts` (new), `assets/voice/*`, `src/sakhi/voice.ts`, `app/onboarding.tsx`, `app/checkin.tsx` |
| Fake Call played "Sending your location" in a robot voice | A recorded worried-mother caller (phone-line sound), stops on hang-up | `app/fake-call.tsx`, `assets/voice/fake-caller-*.m4a` |
| Voice lines were cut off after 8 s | Player released when the line ends | `src/audio/prompts.ts` |
| Voice lines silent with the ring switch on silent | Playback allowed in silent mode | `src/audio/prompts.ts` |
| The SOS siren step stopped the evidence recording | Audio mode only changed when no recorder holds the mic | `src/sos/engine.ts`, `src/sos/safemode.ts`, `src/audio/prompts.ts` |
| Sakhi's read-aloud ignored the chosen voice and speed | `speak()` reads the voice and rate preferences | `src/sakhi/voice.ts`, `app/(tabs)/sakhi/index.tsx` |
| Sakhi said it answers from "laws and schemes" (schemes were removed in v5) | Copy fixed in all three languages | `app/(tabs)/sakhi/index.tsx` |
| Watch showed SOS as active after a duress cancel (gave the duress away) | `sosVisiblyActive` hides it | `targets/watch/AppModel.swift`, `targets/watch/Views/HomeView.swift` |
| SOS sheet: PIN pad below the fold | Sheet scrolls to the pad | `app/sos.tsx` |
| Setup: PIN field lost focus between steps; stale copy | `key={stage}`, copy updated | `app/onboarding.tsx` |
| Walk With Me: Cancel unreadable; card in an off-theme blue | Soft button; plum theme gradient | `app/(tabs)/protect/walk.tsx` |
| Fake Call timer showed "-1:-1" | Elapsed time clamped | `app/fake-call.tsx` |
| Fake Call and the disguises had a dark clock on a black screen (iOS ignores `expo-status-bar` with view-controller-based status bars) | Status bar set per screen | `app/_layout.tsx`, `app/disguise.tsx` |
| Calc+ disguise: digits clipped at the top, keys squashed into pills | Line heights set; round keys sized to the screen | `app/disguise.tsx` |
| Web app: "1 points" | Plural fixed (not in the video) | `apps/web/src/pages/account.js` |
| Video tooling: proxies of still screens came out empty; blur failed on small boxes | Constant frame rate before trimming; chroma blur radius capped | `demo-video/studio/scripts/proxies.mjs` |

Checks: `npx tsc --noEmit` clean, `npx vitest run --dir tests` 26/26 passing, Release build succeeds, each fix
checked on the simulator.

## Still open

- **Status bar in the app's dark theme:** the root `expo-status-bar` style is ignored on iOS (view-controller-based
  status bar), so with the app in dark theme and the phone in light mode the clock can be dark on dark. Fixed only for
  Fake Call and the disguises; the general fix is a per-screen `statusBarStyle` from the theme.
- **Walk With Me grace period:** nothing on screen during the 20-second grace period after the timer ends.
- **Demo seed** still writes pregnancy, children and ASHA data that v5 no longer shows.
- **Theme leftovers:** admin portal not restyled to Mulberry & Blush; watch `Theme.swift` not regenerated; splash
  icon colour; the Fake Call avatar is indigo.
- **Fake caller voice** is always a mother's voice ("Amma"), even if contact 1 is someone else.
- **Premium iPhone voices** must be downloaded by the user (Settings → Accessibility → Spoken Content → Voices) for
  Sakhi's best voice; until then the best installed voice is used.
- **Tracker Scan** can't scan Bluetooth in the simulator; the video shows the app's labelled demo example.
- **Scam checker** lists "Threatens arrest, a case or blocking" for a KYC message (wording only).
- Not an app bug: in the simulator each tap takes about 2 s, so the assistant's 10-second countdown can't be
  cancelled by PIN on camera; on a phone it can.
