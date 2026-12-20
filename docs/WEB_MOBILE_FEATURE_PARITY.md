# Web ↔ mobile feature parity

_16 Dec 2026. Menus: phone `apps/mobile/src/nav/config.ts`, web `apps/web/src/nav.js`. Enforced by
`apps/mobile/tests/web-parity.test.ts` (same 30 `group:id` items on both; no phone item `blocked`)._

Status is the phone's honest label: **ready** = works on this phone; **partial** = works with the limit shown.
"Same core" means the logic lives in `packages/core` and both apps call it.

| Group | Feature | Phone | Web | Notes |
|---|---|---|---|---|
| Home | Home | ready | yes | Readiness + hold-to-SOS |
| Emergency | SOS | ready | yes | Same core coordinator; web cannot place calls itself (opens `tel:`) |
| | Trusted Contacts | ready | yes | Invites via server when configured |
| | Walk With Me | ready | yes | Same core journey monitor |
| | Fake Call | ready | yes | Bundled voice clips |
| | Scream & Voice Alert | **partial** — works while the app is open | yes (browser mic) | iPhone uses SoundAnalysis + KWS; web uses its own detector |
| | Medical ID | ready | yes | |
| | Helplines | ready | yes | Verified list, dates shown |
| | SOS History | ready | yes | |
| Travel Safe | Safe Map | ready | yes | Apple Maps on iPhone; provider chain on web |
| | Safer Routes | **partial** — road routes need the maps service | yes | |
| | Nearby Help | ready | yes | Bundled help points work offline |
| | Trips & Cab Log | **partial** — logs the vehicle; no live cab feed | yes | No cab-company integration exists |
| | Report Unsafe Spot | **partial** — saved on this phone | yes | No shared, moderated report feed yet |
| Stay Private | Tracker Scan | **partial** — scans while the app is open | guide only | Browsers cannot scan for trackers; web explains how to look |
| | Phone Privacy Check | ready | yes | |
| | Hidden Camera Check | **partial** — helps you look; not a guarantee | guide only | No magnetometer on web; no CV (COMPUTER_VISION_EVALUATION.md) |
| | Scam Check | ready | yes | Same core model + rules |
| | Online Abuse Help | ready | yes | |
| Help & Rights | Ask Sakhi | ready | yes | Same core brain; citations show "checked <date>" / "review due" on both |
| | Know Your Rights | ready | yes | |
| | Draft a Complaint | ready | yes | |
| | Safety Vault | ready | yes | Encrypted on device |
| Account | My Account | ready | yes | Both have phone OTP + email; both blocked by SMS provider not configured |
| | Settings | ready | yes | |
| | Privacy & Permissions | ready | yes | |
| | Notifications | ready | yes | |
| | Offline & Sync | ready | yes | Same core outbox |
| | Demo Mode | ready | yes | Never dials real numbers |
| | Help & About | ready | yes | |

## Known differences (not parity bugs)

- Onboarding: phone has the v6 steps (Welcome, Meet Sakhi, Account, Offline, Preferences, honest Summary); web keeps
  its v4 12-step `/welcome`. **Gap:** port Summary wording and Meet Sakhi to web.
- Voice input: iPhone Apple Speech (on-device where supported); Android none; web browser service (cloud).
- Apple Watch app is iPhone-only by nature.

## Not verified

Android screens were not run in this pass. Web was built (`vite build` OK) and unit-tested, not clicked through.
