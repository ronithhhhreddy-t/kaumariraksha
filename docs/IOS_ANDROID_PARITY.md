# iOS / Android parity — MOTHER:001 mobile (26 Nov 2026)

One Expo app (`apps/mobile`): the same screens, navigation, store, SOS coordinator (`@mother/core`), Sakhi brain,
fonts and theme on both platforms. Platform code exists only where the operating systems differ, listed below.

**Statuses:**
- **SAME:** identical behaviour.
- **ADAPTED:** same feature, platform-native look or mechanism.
- **PLATFORM LIMITED:** the OS forbids it or it is not built for that OS yet.
- **NOT TESTED:** not tested on that platform.

## 1. Navigation and UI
| | iPhone | Android | Status |
|---|---|---|---|
| Five tabs: Home · Protect · Map · Sakhi · More (`src/nav/tabs.ts`) | Apple's tab bar (Liquid Glass on iOS 26+) via NativeTabs, minimises on scroll | Our floating glass capsule (`src/nav/glass-tabs.tsx`): real blur on Android 12+, translucent surface on older Android, sliding selection pill, hides with the keyboard | ADAPTED (same tabs, order, labels, icons) |
| SOS accessory above the bar (status + hold-to-SOS) | NativeTabs bottom accessory | Glass capsule above the bar | ADAPTED |
| ☰ drawer, 55 items, search, six groups | ✅ | ✅ (screenshots 02, 03) | SAME |
| More tab directory (all groups + search) | ✅ | ✅ | SAME |
| Headers | Large titles, translucent | Solid canvas header, slide transition | ADAPTED |
| Back | Back button + swipe | Hardware back. Verified: tab → screen → back; cross-tab: SOS → Protect → More → Home; back at Home leaves the app | ADAPTED |
| Icons | SF Symbols | Material Symbols, mapped one-to-one (`src/ui/material.ts`, test checks all exist) | ADAPTED |
| Fonts: Plus Jakarta, Inter Tight, Noto Telugu / Devanagari | ✅ | ✅ (bundled) | SAME |
| Light / dark / system theme, Reduce Motion | ✅ | ✅ (dark verified, screenshot 11) | SAME |
| Deep links `mother001://…` | ✅ 55/55 | ✅ **55/55** (`docs/mobile-nav-test-results-android.md`) | SAME |

## 2. Capability matrix
| Capability | iPhone | Android | Status |
|---|---|---|---|
| Hold SOS, countdown, PIN cancel, escalation ladder, history | ✅ coordinator | ✅ same coordinator (`platform: 'android'` sent to the planner) | SAME |
| Duress (SOS) PIN | ✅ | ✅ | SAME |
| PIN hashing (PBKDF2-SHA256) | CommonCrypto (Swift) | Kotlin `MotherNativeAndroidModule`, byte-identical. PIN setup went from ~10–15 s to under 5 s on the emulator, measured including UI polling. | ADAPTED |
| SMS to contacts | Composer, one tap (Apple rule) | Composer, one tap. `SEND_SMS` deliberately blocked: Play allows silent SMS only for the default SMS app. | SAME |
| Calls | Dialer; demo never dials 112 / 108 / 181 | Same | SAME |
| Live location during SOS / walk | Background location mode | Background location + foreground service (declared in config) | ADAPTED, **NOT TESTED in background on Android** |
| "Always" location permission | System prompt | Android 11+ sends her to Settings; onboarding now says so | ADAPTED |
| Shake / fall detection | ✅ accelerometer | ✅ same code | SAME |
| Safe Mode sound + keyword listening | ✅ app open / audio session | ⛔ classifiers are Swift-only. Safe Mode runs motion only and says so. | PLATFORM LIMITED (not built) |
| Voice SOS / code word | ✅ on-device speech | ⛔ not built. Hidden from Android triggers and onboarding. | PLATFORM LIMITED (not built) |
| Talk to Sakhi (dictation) | ✅ on-device | ⛔ not built. Typing works and replies can be read aloud (expo-speech). | PLATFORM LIMITED (not built) |
| Sakhi brain (on-device, no cloud) | ✅ | ✅ same code | SAME |
| Apple Watch | ✅ | — hidden on Android (home, onboarding, triggers, help) | PLATFORM LIMITED |
| Wear OS / Bluetooth relay | — | not built | NOT IMPLEMENTED |
| Notifications (local reminders, check-ins) | ✅ | ✅ permission flow verified | SAME |
| Encrypted local store, vault | ✅ | ✅ same code | SAME. Uses expo-secure-store: Android Keystore vs iOS Keychain. |
| Biometrics | Face ID | expo-local-authentication (fingerprint / face) | ADAPTED, NOT TESTED on Android |
| Disguise + decoy PIN | ✅ | same code | SAME, NOT TESTED on Android |
| MapLibre map, offline packs | ✅ | ✅ map renders (screenshot 06) | SAME; offline pack download NOT TESTED on Android |
| Backups | iCloud excludes keys (Keychain) | `allowBackup: false` | ADAPTED |
| Accounts (Supabase Auth) | More → Your account (`src/platform/auth.ts`) | same code | SAME. Verified live against staging by harness; on-screen sign-in left to the owner |

## 3. Verified on Android (emulator: Pixel 8 profile, Android 16, arm64)
Release APK, 55 MB, built by `scripts/android.sh`.

**Checked on the emulator:**
- **Install:** installs and launches.
- **Onboarding:** quick setup end to end (language → path → contact → PINs → recovery code → permissions → readiness 60 %).
- **Resumable:** onboarding resumes after a reinstall.
- **Permissions:**
  - contacts denied → the app carries on
  - location while-in-use granted
  - microphone "Not now"
  - notifications allowed
- **Tabs:** all five tabs switch, with the selection pill.
- **Drawer:** opens, groups and search work; a result navigates and the drawer closes.
- **Back:** hardware back works within a tab and across tabs.
- **Navigation test:** 55/55 deep-link items mount without a crash.
- **Theme:** dark mode works.
- **Platform copy:** Safe Mode, voice, Sakhi, permissions, help, accessibility, triggers and onboarding all show Android wording.

**Not done:**
- **Physical Android phone:** none was available. Physical-device verification is **NOT TESTED**. To run it, connect a phone with USB debugging and run `npm run android -w @mother/mobile`.
- **SOS on Android:** the hold gesture, SMS composer and background location were not exercised on Android.
- **Other gaps:** smaller screens, TalkBack, and Play Store signing were not checked.
