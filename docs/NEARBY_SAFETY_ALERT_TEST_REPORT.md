# Nearby safety alert test report

_16 Dec 2026 · uncommitted · **no alert record was created for this work, and none is invented.**_

## What "Near you now" shows (Home screen)

Only two real sources, each labelled honestly:

| Source | Table | Shown as | Trigger |
|---|---|---|---|
| District bulletin published by a district admin | `bulletins` where `status = 'live'` | "District bulletin (official)" | she is in that district |
| User route report approved by a moderator (kinds: poorly lit, isolated, harassment seen, unsafe road) | `safe_route_reports` where `status = 'approved'` | "Reported by users, reviewed by a moderator — not police information" | inside 150 m, or approaching (ring set by sensitivity) |

Each alert shows its **trigger** (you are in this area / ahead · distance / your district), **source**, **distance**,
**time** (how long ago), **verification** (official or user-reported-reviewed), and **action** (read the bulletin / stay alert,
take a busier route / for your information). With nothing to show it says "No alerts near you". It never shows examples.

Synthetic demo reports (`data.demoReports`, labelled "Demo data", demo mode only) feed the existing safety score and
route check as before. They are **not** used for nearby alerts.

Privacy: the phone asks the server for a coarse ~30 km box rounded to 0.1°, never its exact position. Matching
happens on the phone. Records are cached in the encrypted app state for offline use.

## Rules (`packages/core/src/nearby-alerts.ts`)

- Expired or not-yet-started bulletins, reports older than 30 days, and non-safety report kinds are dropped.
- A fix worse than 100 m, or older than 2 min, never places her inside an area. District bulletins still apply.
- Records downloaded more than 24 h ago are marked "may be out of date (offline)". If they were never downloaded it
  says so.
- Sensitivity: low = only when inside; normal = 300 m ring; high = 800 m ring.
- Enter / approach / leave fire once each, with a 50 m hysteresis ring at the edge and a 30 min re-entry cooldown.
  On entering, a warning haptic plays and the screen reader announces it. A bad fix never counts as leaving.

## Status

| Feature | Category |
|---|---|
| Rules: enter, approach, leave, expired, stale, poor GPS, old fix, offline, sensitivity, district | **Implemented and tested** (7 unit tests) |
| Home card with real data from staging | **Implemented but not fully verified**: staging has **0 live bulletins and 0 approved reports** (checked 16 Dec 2026), so only the empty state was seen (Android emulator) |
| Background geofence alerts (app closed) | **Not implemented**: alerts run while the app is open |
| Official police data feed | **Not implemented**. No source is integrated, and none is claimed. |

## Test entries

| Date | Platform | Device | Case | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| 16 Dec 2026 | Node / vitest | Mac | inside a reviewed report | trigger inside, source user-reported-reviewed, 40 m, 1 day, stay alert | as expected | Pass | `packages/core/tests/nearby-alerts.test.ts` |
| 16 Dec 2026 | same | Mac | approaching at 350 m: normal / low / high sensitivity | approaching / nothing / approaching at 750 m | as expected | Pass | same |
| 16 Dec 2026 | same | Mac | expired bulletin, future bulletin, 31-day report, "well lit" report | all dropped | as expected | Pass | same |
| 16 Dec 2026 | same | Mac | accuracy 400 m; fix 2 min old | no point alert (`poor_gps`, `old_location`); district bulletin still shown | as expected | Pass | same |
| 16 Dec 2026 | same | Mac | offline with data from yesterday; never downloaded; no location | stale flag; `no_data`; `no_location` | as expected | Pass | same |
| 16 Dec 2026 | same | Mac | bulletin for another district | not shown | as expected | Pass | same |
| 16 Dec 2026 | same | Mac | walk in, jitter at the edge, walk out, come back in 1 min and in 40 min | enter once, no flap, leave once, no repeat in cooldown, alert after cooldown | as expected | Pass | same |
| 16 Dec 2026 | Staging REST | — | count of live bulletins / approved route reports | real numbers | 0 / 0 | Info | console run |
| 16 Dec 2026 | Android 16, staging Release | Pixel emulator, demo location | Home → "Near you now" | fetch from staging succeeds, nothing invented | "No alerts near you." + "Demo location" pill (the empty-data and never-downloaded states read differently) | Pass | `docs/evidence/nearby/android-home-near-you-now-empty.png` |

## To verify with real data

A district admin (with MFA) publishes one clearly marked **test** bulletin for `vsp` in the admin console, and a moderator
approves one test route report. Open Home with the demo location in Visakhapatnam: expect both entries with their labels.
Then unpublish or hide them. Do this on staging only, never in production.
