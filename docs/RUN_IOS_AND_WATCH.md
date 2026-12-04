# Run MOTHER:001 on the iOS Simulator and the Apple Watch Simulator

Tested on this Mac on 24 Nov 2026: macOS 27.2, Xcode 27.2, iOS 27.2 and watchOS 27.2 simulators,
Node 22.23, CocoaPods 1.16.2, Expo SDK 58 (React Native 0.88). Demo mode is ON by default:
112, 108, 181 and 1098 are never dialled.

The simulator pair used below already exists on this Mac:
**iPhone 18 Pro Max ↔ Apple Watch Series 12 (46mm)** (`xcrun simctl list pairs`).

## Quickest: one command

```bash
cd <repo> && npm run sim
```

Builds the first time (~5–10 min), then boots both simulators, installs and opens the iPhone app (demo profile)
and the watch app. `npm run sim -- --rebuild` after native changes; `-- --onboarding` for a fresh start.
Expo Go cannot run this app: it has its own native modules and an Apple Watch target.

---

## 0. One-time setup (this Mac)

```bash
cd <repo>
```

```bash
export PATH="$HOME/.local/node/bin:$HOME/.gem/ruby/2.6.0/bin:$PATH" LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
```

```bash
npm install
```

CocoaPods is already installed in `~/.gem` (the line above puts it on your PATH). On another Mac use
`brew install cocoapods` instead.

Check everything:

```bash
npm test
```

```bash
swift test --package-path apps/mobile/targets
```

---

## A. Fastest: Release build (no Metro, opens straight into the app)

```bash
cd <repo>/apps/mobile && npx expo prebuild -p ios
```

```bash
cd ios && xcodebuild -workspace MOTHER001.xcworkspace -scheme MOTHER001 -configuration Release -destination 'platform=iOS Simulator,name=iPhone 18 Pro Max' -derivedDataPath build/dd build
```

Boot the paired simulators and open the Simulator app:

```bash
xcrun simctl boot "iPhone 18 Pro Max"; xcrun simctl boot "Apple Watch Series 12 (46mm)"; open -a /Applications/Xcode.app/Contents/Developer/Applications/Simulator.app
```

Install the iPhone app and the watch app (the watch app is embedded in the iPhone app):

```bash
xcrun simctl install "iPhone 18 Pro Max" build/dd/Build/Products/Release-iphonesimulator/MOTHER001.app
```

```bash
xcrun simctl install "Apple Watch Series 12 (46mm)" build/dd/Build/Products/Release-iphonesimulator/MOTHER001.app/Watch/MotherWatch.app
```

Launch (first run shows onboarding):

```bash
xcrun simctl launch "iPhone 18 Pro Max" in.mother001.app
```

Or skip onboarding with a demo profile (demo PINs **1234** normal / **9999** SOS, three fake contacts, a child):

```bash
xcrun simctl launch "iPhone 18 Pro Max" in.mother001.app -motherDemoSeed YES
```

Launch the watch app:

```bash
xcrun simctl launch "Apple Watch Series 12 (46mm)" in.mother001.app.watchkitapp
```

Demo shortcuts (demo mode only; they never work for a real user):

```bash
xcrun simctl launch "iPhone 18 Pro Max" in.mother001.app -motherDemoSeed YES -motherOpen "/(tabs)/map"
```

```bash
xcrun simctl launch "iPhone 18 Pro Max" in.mother001.app -motherDemoSeed YES -motherTrigger hold
```

Set a location in Visakhapatnam (otherwise demo mode simulates one):

```bash
xcrun simctl location "iPhone 18 Pro Max" set 17.7231,83.3012
```

## B. Development build (live reload with Metro)

```bash
cd <repo>/apps/mobile && npx expo run:ios --device "iPhone 18 Pro Max"
```

This builds, installs and starts Metro. If iOS asks “Open in MOTHER:001?”, tap **Open**.
To change JS only afterwards, keep Metro running (`npx expo start --dev-client`) and reload with ⌘R.

## C. From Xcode (best way to run the watch app with the debugger)

```bash
open <repo>/apps/mobile/ios/MOTHER001.xcworkspace
```

- iPhone: scheme **MOTHER001**, destination **iPhone 18 Pro Max** → ▶︎ Run.
- Watch: scheme **MotherWatch**, destination **Apple Watch Series 12 (46mm) via iPhone 18 Pro Max** → ▶︎ Run.
- Complications: scheme **MotherComplications** → Run, then long-press the watch face → Edit → add “MOTHER”.

Re-run `npx expo prebuild -p ios` after changing `app.config.ts`, `modules/` or `targets/`.
Never edit `ios/` by hand — it is regenerated.

---

## What to try (checklist)

**iPhone**
1. Onboarding: Quick (≈ 2 min) vs Full. Kill the app mid-way and reopen: it resumes on the same step.
2. Native tab bar (iOS 26+ Liquid Glass; `expo-router/native-tabs` wraps the same UITabBarController as
   React Navigation's native bottom tabs): a glass capsule with Shield, Safe Map, Mother, Yojana, and Sakhi
   as the separate round search button (tap → “Ask Sakhi or search”). Scroll down: the bar minimises; the
   bottom accessory shows status + SOS (inline next to the minimised bar).
3. Hold SOS 3 s (accessory or the big ring). A tap does nothing. The status sheet shows the plan,
   a live timeline, the escalation ladder (20 s steps in fast demo) and a demo “I'm on it” button.
4. Cancel with **1234** → cancelled. Cancel with **9999** → shows “SOS cancelled” but continues silently.
   Later, in a safe moment: Shield → SOS history → “Private: check with PIN” → **1234** → “I'm safe — stop it”.
5. Settings → Disguise → Calc+, then Settings → “Lock now”. Type `1234` then `=` → real app;
   `9999` then `=` → calculator shows 9999 and a silent SOS starts (check Shield → SOS history).
6. Shield → Safe Mode → Start (allow microphone). Try the scene buttons (TV scream, crackers, baby crying,
   scream + shake at night) to see the fusion engine decide.
7. Safe Map: Safety mode heat map, 3D button, search “police”, the “Am I safe here?” dial, time slider.
8. Mother → Check danger signs: type `baby is not drinking milk since morning` or `రక్తం వస్తోంది`.
9. Yojana: answer the questions; open a scheme; unverified schemes say why.
10. Sakhi: “My husband hits me, what can I do?” (cites PWDVA), “Who will win the IPL?” (I don't know + 181).
11. Sakhi → Scam checker: paste a “digital arrest” message.

**Apple Watch** (with the iPhone app running)
0. First time: tap “Allow alerts & location” on the watch home. Nothing is ever asked during an SOS.
1. Hold the SOS ring 3 s → the iPhone starts the SOS; the watch shows each step ticking.
2. Scroll (Digital Crown) → Quick actions: Silent SOS, Medical SOS, Fake call, Walk With Me, I'm safe.
3. Active SOS → Cancel → PIN pad: `1234` cancels; `9999` shows “SOS cancelled” and continues silently.
4. Phone unreachable: stop the iPhone app (or `xcrun simctl shutdown "iPhone 18 Pro Max"`), hold SOS on the
   watch → “Queued — will send when connected”; boot the phone and open the app → exactly one incident.
5. Walk With Me → Start: HealthKit asks for heart rate; the simulator supplies workout heart-rate data.
6. Start an SOS on the iPhone, then open the watch app: it shows the running SOS within a few seconds.
7. Fall detection uses Apple's entitlement (not granted yet). Build with `-DFALL_ENTITLEMENT` once granted,
   then Simulator → Features → Simulate Fall.

## Troubleshooting

- `pod: command not found` → run the `export PATH=…` line in step 0.
- `Unicode Normalization not appropriate for ASCII-8BIT` → `export LANG=en_US.UTF-8`.
- Watch shows “iPhone not reachable” → both simulators must be booted and the iPhone app opened once.
- `[bacons/apple-targets] … appleTeamId` warning → only needed for real devices: `APPLE_TEAM_ID=XXXXXXXXXX npx expo prebuild -p ios`.
- Real iPhone / Apple Watch → set the team ID as above, then pick the device in Xcode. HealthKit and the
  fall-detection entitlement need the paid Apple Developer Program (docs/WATCH_SETUP.md).

## Android (later)

Not built in this round. The shared logic (`packages/core`) is ready for it; Android-only features
(silent SMS, Bluetooth relay, quick-settings tile, boot receiver, Wear OS) are planned for the Android round:

```bash
cd <repo>/apps/mobile && npx expo prebuild -p android && npx expo run:android
```
