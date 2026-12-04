# iOS and Android: final verification (27 Nov 2026)

**Devices used:** iPhone 18 Pro Max simulator (iOS 27.2) and Apple Watch Series 12 simulator; Android emulator
`Mother_Pixel` (API 36, arm64). **No physical phone was connected: physical-device testing is NOT TESTED.**
Builds are Release builds with the JavaScript bundled in (no Metro), the same kind a tester would install.

## 1. Builds

| Build | Command | Result |
|---|---|---|
| iOS app + watch app, Release, simulator | `xcodebuild -workspace MOTHER001.xcworkspace -scheme MOTHER001 -configuration Release -destination "platform=iOS Simulator,name=iPhone 18 Pro Max" -derivedDataPath build/dd build` | ✅ exit 0 (6 builds this phase, last one after all code fixes except one guide sentence, see §6) |
| Android release APK (debug-signed) | `zsh scripts/android.sh` (Gradle `assembleRelease`, arm64) | ✅ exit 0 (5 builds), 57 MB APK |
| Watch core tests | `npm run test:watch` | ✅ 5 XCTest |

No native code changed this phase (`expo-crypto` was already linked), so no prebuild was needed.

## 2. Feature checks

✅ = seen working on that platform (screenshot in `docs/screenshots/final-verification/`). "unit" = proven by
automated tests, not by tapping.

| Check | iOS sim | Android emu | Evidence |
|---|---|---|---|
| Sakhi explains Trusted Contacts with where + steps + Open | ✅ | ✅ | ios-01, android-01 |
| Open action goes to the registered screen | ✅ (SOS, Vault) | ✅ (Trusted Contacts) | ios-03, android-03 |
| "Open SOS" shows the screen, **nothing is sent** | ✅ | unit | ios-02, ios-03 (status "Protected") |
| PIN screen keeps its gate when opened by Sakhi | ✅ Vault asks PIN | unit | ios-05 |
| Invalid / injected feature ids rejected | unit | unit | `sakhi-app-guide.test.ts`, `sakhi-guide.test.ts` |
| Genuine danger still sends SOS first | unit (eval: 40/40 urgent) | unit | eval reports |
| Romanised Telugu (Tenglish) question and reply | ✅ | — | ios-04 |
| Hinglish question | ✅ (vault) | ✅ (scam) | ios-05 flow, android-07 |
| Telugu native script answer | ✅ (via language + Ask Sakhi) | — | ios-09 |
| Hindi native script answer | — | ✅ (via language + Ask Sakhi) | android-09 |
| Ask Sakhi: Scam, Safe Mode (iOS); Vaccines, Contacts (Android) | ✅ | ✅ | ios-08, ios-09, android-09 |
| Ask Sakhi sends only the feature name | ✅ (question shown = "How do I use Scam Detection?") | ✅ | ios-08 |
| Back keeps progress (tab stack kept, scroll kept) | ✅ Safe Mode kept after Sakhi | ✅ hardware back to Trusted circle | android-05 |
| Live tracking access screen (signed out) | — | ✅ | android-04 |
| Invitation link opens accept screen (signed out → sign in first) | ✅ te | ✅ en | ios-10/12, android-06 |
| Invitation create/accept/decline/reuse/revoke | staging (live test, same code) | staging | `CONTACT_INVITATION_SECURITY_VERIFICATION.md` |
| Scam highlight + reasons (en) | ✅ | ✅ | ios-06, ios-07, android-07 |
| Scam reasons + verdict (te / hi) | ✅ te (after fix) | ✅ hi reasons | ios-13, android-10 |
| Ordinary words not flagged | unit | unit | `scam-explain.test.ts` |
| Friendly (non-raw) error | ✅ Safe Mode labels | ✅ voice error banner | ios-11, android-02 |
| Empty state (vaccines with no child) | — | ✅ (after fix) | android-08 → android-11 |
| App restart keeps language and state | — | ✅ (Hindi kept, cancelled SOS stays cancelled) | logcat |
| Deep links | ✅ invite, scam | ✅ invite, scam, settings, vaccines | — |
| All 55 menu routes mount | ✅ 55/55 | ✅ 55/55 | `scripts/nav-test.sh` |

Not checked on a device this phase: signed-in invitation UI (needs typing real test-account passwords into the app,
left to a person; the code path is covered against staging), keyboard covering inputs on small phones,
landscape/resizing, dark mode, the watch (its own suite passed and nothing watch-side changed).

## 3. Problems found on the devices and fixed

| # | Platform | Problem | Fix |
|---|---|---|---|
| 1 | iOS | Search field stayed in front after Sakhi's Open | `sakhi/index.tsx`: search cancelled + keyboard dismissed before navigating |
| 2 | both | Two identical "App help" chips | one source per answer; chip label localised |
| 3 | both | Guide said "tap Invite" | steps now say Live tracking access → Send invite |
| 4 | iOS | Invitation back button showed "(tabs)" | root `(tabs)` title + minimal back button |
| 5 | both | Safe Mode showed "label:", "speaker:", "ignore", "Models", "Speech off" in English | localised plain labels |
| 6 | both | Vaccines screen blank without a child; English alerts and tags | empty state with "Add a child"; localised |
| 7 | both | Scam verdict title/advice English in te/hi | `SCAM_TEXT_L` |
| 8 | both | Home readiness checklist English in te/hi | localised |
| 9 | Android | A demo SOS from a previous session had been active ~14 h | ended with the PIN (demo: nothing real was sent). See completion report |

## 4. 55-route menu test

On the final builds: **iOS 55/55, Android 55/55** (`npm run test:nav:ios`, `npm run test:nav:android`; results in
`docs/mobile-nav-test-results.md` and `docs/mobile-nav-test-results-android.md`). This covers the five tabs and the
whole drawer.

## 5. Small issues seen, not fixed

- Android: a screen opened directly by a deep link into a nested stack has no header back arrow (hardware back works
  and returns correctly).
- Android: the invitation screen uses the system header style (white bar, system font).
- Tenglish replies are transliterated mechanically ("seph mod" for Safe Mode): readable, not polished.
- Hinglish money words in Latin letters ("paise bhejo") are not highlighted by the scam rules.

## 6. Build freshness

The last device builds contain every code fix from this phase except one corrected guide sentence (silent-SOS
troubleshooting text). That sentence is covered by the core unit tests and needs no native change. It reaches the
apps with the next build.
