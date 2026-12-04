# Mobile menu v5: simpler menu, new theme (4 Dec 2026)

The iPhone / Android menu went from 55 items in 6 groups to **27 items in 4 groups + Home**. The app is now a
focused women's-safety app; maternal, child and government-scheme screens were removed.

## New menu (`apps/mobile/src/nav/config.ts`)

| Group | Items |
|---|---|
| Home | Home |
| Emergency | **SOS** (Emergency · Silent · Medical on one screen), Trusted Contacts, Walk With Me (+ arrival timer), Fake Call, Scream & Voice Alert, Medical ID, Helplines, SOS History |
| Travel Safe | Safe Map, Safer Routes, Nearby Help (help points + safe spaces), Trips & Cab Log, Report Unsafe Spot |
| Help & Rights | Ask Sakhi, Know Your Rights, Draft a Complaint, Scam Check, Online Abuse Help, Safety Vault (vault + journal + safety plan) |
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
Children Profiles, Kids' Safety Mode, Child Safety QR, Missing Child, Disaster Alerts, Night Drop, Tracker Scan,
Government Schemes, Scheme Applications. The onboarding ASHA and Children steps are gone, and vaccine reminders were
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
