# Mobile navigation test — Android run 2026-12-16 19:38

Device: sdk_gphone64_arm64 (Android 16, emulator-5554) · method: deep link per menu item, check the mounted path the app reports and that the process is alive.

| # | Group | Item | Route | Expected path | Mounted | Result |
|---|---|---|---|---|---|---|
| 1 | dashboard | Home | `mother001://home` | `/home` | `/home` | PASS |
| 2 | emergency | SOS | `mother001://protect/sos` | `/protect/sos` | `/protect/sos` | PASS |
| 3 | emergency | Trusted Contacts | `mother001://protect/contacts` | `/protect/contacts` | `/protect/contacts` | PASS |
| 4 | emergency | Walk With Me | `mother001://protect/walk` | `/protect/walk` | `/protect/walk` | PASS |
| 5 | emergency | Fake Call | `mother001://fake-call` | `/fake-call` | `/fake-call` | PASS |
| 6 | emergency | Scream & Voice Alert | `mother001://protect/safe-mode` | `/protect/safe-mode` | `/protect/safe-mode` | PASS |
| 7 | emergency | Medical ID | `mother001://protect/medical` | `/protect/medical` | `/protect/medical` | PASS |
| 8 | emergency | Helplines | `mother001://sakhi/helplines` | `/sakhi/helplines` | `/sakhi/helplines` | PASS |
| 9 | emergency | SOS History | `mother001://protect/history` | `/protect/history` | `/protect/history` | PASS |
| 10 | travel | Safe Map | `mother001://map` | `/map` | `/map` | PASS |
| 11 | travel | Safer Routes | `mother001://map/route` | `/map/route` | `/map/route` | PASS |
| 12 | travel | Nearby Help | `mother001://map/places` | `/map/places` | `/map/places` | PASS |
| 13 | travel | Trips & Cab Log | `mother001://map/trips` | `/map/trips` | `/map/trips` | PASS |
| 14 | travel | Report Unsafe Spot | `mother001://map/report` | `/map/report` | `/map/report` | PASS |
| 15 | private | Tracker Scan | `mother001://more/private/tracker-scan` | `/more/private/tracker-scan` | `/more/private/tracker-scan` | PASS |
| 16 | private | Phone Privacy Check | `mother001://more/private/privacy-check` | `/more/private/privacy-check` | `/more/private/privacy-check` | PASS |
| 17 | private | Hidden Camera Check | `mother001://more/private/camera-check` | `/more/private/camera-check` | `/more/private/camera-check` | PASS |
| 18 | private | Scam Check | `mother001://sakhi/scam` | `/sakhi/scam` | `/sakhi/scam` | PASS |
| 19 | private | Online Abuse Help | `mother001://more/empower/online-harm` | `/more/empower/online-harm` | `/more/empower/online-harm` | PASS |
| 20 | support | Ask Sakhi | `mother001://sakhi` | `/sakhi` | `/sakhi` | PASS |
| 21 | support | Know Your Rights | `mother001://sakhi/legal` | `/sakhi/legal` | `/sakhi/legal` | PASS |
| 22 | support | Draft a Complaint | `mother001://sakhi/complaint` | `/sakhi/complaint` | `/sakhi/complaint` | PASS |
| 23 | support | Safety Vault | `mother001://sakhi/vault` | `/sakhi/vault` | `/sakhi/vault` | PASS |
| 24 | account | My Account | `mother001://more/account` | `/more/account` | `/more/account` | PASS |
| 25 | account | Settings | `mother001://settings` | `/settings` | `/settings` | PASS |
| 26 | account | Privacy & Permissions | `mother001://more/account/privacy` | `/more/account/privacy` | `/more/account/privacy` | PASS |
| 27 | account | Notifications | `mother001://more/account/notifications` | `/more/account/notifications` | `/more/account/notifications` | PASS |
| 28 | account | Offline & Sync | `mother001://protect/offline` | `/protect/offline` | `/protect/offline` | PASS |
| 29 | account | Demo Mode | `mother001://more/account/demo` | `/more/account/demo` | `/more/account/demo` | PASS |
| 30 | account | Help & About | `mother001://more/account/help` | `/more/account/help` | `/more/account/help` | PASS |
| 31 | extra | More tab | `mother001://more` | `/more` | `/more` | PASS |
| 32 | extra | Protect tab | `mother001://protect` | `/protect` | `/protect` | PASS |
| 33 | extra | Offline downloads | `mother001://more/account/downloads` | `/more/account/downloads` | `/more/account/downloads` | PASS |
| 34 | extra | Permissions | `mother001://more/account/permissions` | `/more/account/permissions` | `/more/account/permissions` | PASS |
| 35 | extra | Accessibility | `mother001://protect/accessibility` | `/protect/accessibility` | `/protect/accessibility` | PASS |
| 36 | extra | Invitations | `mother001://protect/invites` | `/protect/invites` | `/protect/invites` | PASS |
| 37 | extra | Other ways to start SOS | `mother001://protect/triggers` | `/protect/triggers` | `/protect/triggers` | PASS |
| 38 | extra | Voice trigger | `mother001://protect/voice` | `/protect/voice` | `/protect/voice` | PASS |
| 39 | extra | Apple Watch | `mother001://protect/watch` | `/protect/watch` | `/protect/watch` | PASS |
| 40 | extra | About | `mother001://settings/about` | `/settings/about` | `/settings/about` | PASS |
| 41 | extra | Disguise launcher | `mother001://disguise` | `/disguise` | `/disguise` | PASS |
| 42 | extra | Invite link (fake token) | `mother001://invite/not-a-real-token` | `/invite/not-a-real-token` | `/invite/not-a-real-token` | PASS |

**42 passed, 0 failed of 42.**
