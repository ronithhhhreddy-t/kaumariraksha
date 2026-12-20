# Menu v5: simpler menu, new theme, Stay Private (4 Dec 2026)

The iPhone / Android menu went from 55 items in 6 groups to **30 items in 5 groups + Home**. The app is now a
focused women's-safety app; maternal, child and government-scheme screens were removed. The web app has the
same 30-item menu (`apps/web/src/nav.js`) and the same bottom tabs (Home · Protect · Map · Sakhi · More).

## New menu (`apps/mobile/src/nav/config.ts`)

| Group | Items |
|---|---|
| Home | Home |
| Emergency | **SOS** (Emergency · Silent · Medical on one screen), Trusted Contacts, Walk With Me (+ arrival timer), Fake Call, Scream & Voice Alert, Medical ID, Helplines, SOS History |
| Travel Safe | Safe Map, Safer Routes, Nearby Help (help points + safe spaces), Trips & Cab Log, Report Unsafe Spot |
| Stay Private | **Tracker Scan**, **Phone Privacy Check**, **Hidden Camera Check**, Scam Check, Online Abuse Help |
| Help & Rights | Ask Sakhi, Know Your Rights, Draft a Complaint, Safety Vault (vault + journal + safety plan) |
| Account | My Account, Settings, Privacy & Permissions, Notifications, Offline & Sync, Demo Mode, Help & About |

## Merged (screen kept, reached from its parent)

| Old item | Now |
|---|---|
| Silent SOS, Medical SOS | SOS screen → mode switch (`/protect/sos?mode=silent`) |
| Safety Triggers | SOS → "Other ways to start SOS" |
| Voice Safety | Scream & Voice Alert → "Help words & secret code word" |
| Arrival Timer | Walk With Me |
| Cab Tracking | Trips & Cab Log |
| Safe Spaces | Nearby Help (filter) |
| Safety Journal, Safety Planning | Safety Vault |
| Permissions | Privacy & Permissions |
| Offline Downloads | Offline & Sync → Offline map packs |
| About | Help & About |
| Accessibility | Settings (vibration-only alerts and siren toggles added there) |
| Safety Shield, Apple Watch | Protect tab |

## Removed

Maternal Dashboard, Pregnancy Tracker, Danger Signs, Vaccination Calendar, Nutrition, Manasu, ASHA Connect,
Children Profiles, Kids' Safety Mode, Child Safety QR, Missing Child, Disaster Alerts, Night Drop,
Government Schemes, Scheme Applications (on the web too: `pages/mother.js`, `pages/yojana.js` and those routes are gone). The onboarding ASHA and Children steps are gone, and vaccine reminders were
removed from Notifications. The deleted screen files were never committed; a copy is in
`../MOTHER001-removed-screens-2026-12-04.tar.gz` (next to the repo folder).

## Sakhi

`packages/core/src/sakhi/app-guide.ts` is still the full catalogue (the web app keeps its pages). The mobile app calls
`configureAppGuide()` with the screens it really has, its menu names and their places, so Sakhi never offers to open
a removed screen and gives directions such as "Menu ☰ → Emergency → SOS → Silent". App-help library entries about
removed screens are skipped in search on mobile. Sakhi's pregnancy-danger and scheme tools now open Helplines on mobile.

## Theme "Mulberry & Blush" (`packages/ui-tokens`)

Blush-white canvas, deep aubergine ink (`#2b1a2e`) instead of black, berry accent `#c2185b` (SOS), lavender info.
New `orchid` gradient (aubergine → orchid → blush) for the Home and Sakhi heroes. Dark mode follows the same hues.
The Apple Watch `Theme.swift` was not regenerated (run `npm run watch-assets` to bring the watch in line).

## Side menu (`src/nav/drawer.tsx`)

Brand header, profile card, three quick actions (SOS · Walk with me · Fake call), search, then every group as a short
titled section (no accordions), each row with an icon tile and a one-line hint; the current screen is highlighted
in the berry accent.

## Stay Private (new)

| Feature | How it works | Honest limits |
|---|---|---|
| Tracker Scan | Real Bluetooth LE scan (`modules/mother-native`: `BleScanner.swift`, `BleTrackerScanner.kt`) reports adverts; `packages/core/src/tracker.ts` recognises Apple Find My (0x004C type 0x12), DULT (FCB2), SmartTag (FD5A), Tile (FEED/FEEC), Chipolo (FE33) and Google (FEAA 0x40/0x41) tags, and calls a tag **following you** only when it is seen in 3+ separate minutes over 10+ minutes and she moved 300 m+ (or it lasted 30 min+). "Watch while I travel" records her location every 30 s. "This is mine" hides her own tags. Following → steps, 112 / 181, Save evidence (vault). | Scans only while the app is open. iOS hides most AirTag adverts from apps, so on iPhone the screen points to the built-in "AirTag Found Moving With You" alert. Simulators/emulators have no Bluetooth. Web: guide only (browsers cannot scan). Demo mode can show a labelled example. |
| Phone Privacy Check | Automatic: screen lock (both); Android also accessibility services, device-admin apps, USB debugging (read-only, `PrivacyChecks.kt`). Guided checks with Looks fine / Found something (iPhone: Safety Check, profiles, Find My, Apple Account devices, passcode; Android: unknown apps, Google devices, location sharing, Play Protect, Safety Check). Advice: plan before removing anything, 181, vault. | iPhone apps cannot inspect other apps, so iPhone checks are guided. No check proves a phone is clean. |
| Hidden Camera Check | Checklist of hiding places, torch-glint and selfie-camera IR method, magnetometer sweep (baseline + rise, haptic on jumps), what to do if found (112, BNS 77 / IT 66E). | "Helps you look, not a guarantee": speakers, chargers and metal also raise the magnetic reading. Web: checklist only. |

Android permissions added: `BLUETOOTH_SCAN`, `BLUETOOTH`, `BLUETOOTH_ADMIN` (asked at runtime on the Tracker Scan screen).
iOS: `NSBluetoothAlwaysUsageDescription`. Sakhi's guide has entries for all three (58 features).

## Home redesign (phone)

Boxed like the web: greeting card (orchid) with Walk With Me + Share location, "Am I safe here?" card (plum) with the
colour tick bar, trusted-contact chips, Today (setup steps still to do + Safe Mode), quick-action tiles, nearest help,
recent activity. Cards fade and rise in (`src/ui/motion.tsx`); nothing moves with Reduce Motion on.

## Web theme

`apps/web/src/styles/v5.css` (loaded last) switches the web to Mulberry & Blush, replaces the blue hero materials
with orchid / plum, and adds the sidebar quick actions, one-line hints and tinted icons.
