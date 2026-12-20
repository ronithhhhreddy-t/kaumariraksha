# Advanced feature gap audit (Phase 2, HWA26-LD9B)

Date: 20 December 2026. Done before any Phase-2 change, by reading the code on branch `v5-simpler-menu-theme`
(uncommitted work included). The Phase-2 requirements PDF could not be opened (macOS blocked access to WhatsApp's
folder); the audit follows the requirements pasted in chat. Features already working were left as they were.

| # | Feature | Before this pass | What was done |
|---|---|---|---|
| 1 | SOS network check (airplane, SIM, service, Wi-Fi, internet, SMS) | PARTIALLY IMPLEMENTED: `canSendSms` only; airplane mode chose the "open SMS app" step, which needs a tap and failed | Full network state, SMS queued in airplane mode and sent when the network returns, emergency dialler button |
| 2 | Automatic call to 112 in airplane mode | NOT IMPLEMENTED, and not implementable as asked: Android does not let apps place emergency calls by themselves | One-tap emergency dialler (Android's own dialler can call 112 in airplane mode) |
| 3 | SMS to trusted contacts with GPS, time, map link | ALREADY IMPLEMENTED AND VERIFIED (19 Dec device report) | Unchanged |
| 4 | Telugu speech offline (hearing) | IMPLEMENTED BUT BROKEN offline: the phone's Telugu recognition needs internet | Bundled offline Telugu model (Vosk, Apache-2.0) |
| 5 | Telugu voice offline (speaking) | PARTIALLY IMPLEMENTED: online voice picked even with no network | Offline voice chosen when offline; installer shortcut; status card |
| 6 | Telugu SOS words | IMPLEMENTED BUT BROKEN: official phrase "నాకు సహాయం కావాలి" ignored even when heard exactly | Word list and decision rule fixed; paired recogniser check |
| 7 | Fake call in Telugu | IMPLEMENTED BUT BROKEN offline (same recogniser as 4) | Uses the offline Telugu model when offline |
| 8 | Hidden camera check | PARTIALLY IMPLEMENTED: checklist, torch toggle, magnetometer; no camera analysis | Live camera scan with torch blinking, red / purple circles |
| 9 | Cab safety | PARTIALLY IMPLEMENTED: plate typed + share sheet only | Photo, on-device plate reading, confirmation, SMS to contacts, arrival warning, SOS link, server table, admin page |
| 10 | Sakhi listening | PARTIALLY IMPLEMENTED: end-of-speech and barge-in existed; no explicit states | Seven listening states, tested; longer pause allowance for Telugu / Hindi |
| 11 | Pregnancy profile, EDD, ANC, Td | PARTIALLY IMPLEMENTED: calculations correct, but nothing saved, Td could not be marked, no doctor correction, no reminders | Saved, Td marking, doctor's date, reminders 2 days before + on the day, snooze, new date |
| 12 | Nearest PHC / CHC / government hospital | PARTIALLY IMPLEMENTED: built-in list without position | Real nearby hospitals from the maps service, government ones first, source and time shown, no ratings |
| 13 | Maternal danger signs | ALREADY IMPLEMENTED AND VERIFIED (rule engine + tests) | Unchanged; nearby facilities added under the result |
| 14 | Child vaccination schedule | PARTIALLY IMPLEMENTED: reminders 2 days before only | Due-day reminders, no duplicates, new date from the health worker, missed-dose note |
| 15 | Under-5 care guide | NOT IMPLEMENTED | Te / hi / en guide, offline, no medicines |
| 16 | Admin / database for new data | NOT IMPLEMENTED for rides | Migration 0020, RLS tests, admin page |
| 17 | Alibaba Open Code Review | NOT IMPLEMENTED | Installed and run (delegation mode) |
