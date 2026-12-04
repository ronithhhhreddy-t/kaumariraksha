# Mobile navigation test — Android run 2026-11-27 09:35

Device: sdk_gphone64_arm64 (Android 16, emulator-5554) · method: deep link per menu item, check the mounted path the app reports and that the process is alive.

| # | Group | Item | Route | Expected path | Mounted | Result |
|---|---|---|---|---|---|---|
| 1 | dashboard | Dashboard | `mother001://home` | `/home` | `/home` | PASS |
| 2 | protect | Safety Shield | `mother001://protect` | `/protect` | `/protect` | PASS |
| 3 | protect | Emergency SOS | `mother001://protect/sos` | `/protect/sos` | `/protect/sos` | PASS |
| 4 | protect | Silent SOS | `mother001://protect/silent` | `/protect/silent` | `/protect/silent` | PASS |
| 5 | protect | Voice Safety | `mother001://protect/voice` | `/protect/voice` | `/protect/voice` | PASS |
| 6 | protect | Safe Mode | `mother001://protect/safe-mode` | `/protect/safe-mode` | `/protect/safe-mode` | PASS |
| 7 | protect | Walk With Me | `mother001://protect/walk` | `/protect/walk` | `/protect/walk` | PASS |
| 8 | protect | Arrival Timer | `mother001://protect/walk?mode=arrival` | `/protect/walk` | `/protect/walk` | PASS |
| 9 | protect | Fake Call | `mother001://fake-call` | `/fake-call` | `/fake-call` | PASS |
| 10 | protect | Trusted Contacts | `mother001://protect/contacts` | `/protect/contacts` | `/protect/contacts` | PASS |
| 11 | protect | Helplines | `mother001://sakhi/helplines` | `/sakhi/helplines` | `/sakhi/helplines` | PASS |
| 12 | protect | SOS History | `mother001://protect/history` | `/protect/history` | `/protect/history` | PASS |
| 13 | protect | Offline Safety | `mother001://protect/offline` | `/protect/offline` | `/protect/offline` | PASS |
| 14 | protect | Night Drop | `mother001://protect/night-drop` | `/protect/night-drop` | `/protect/night-drop` | PASS |
| 15 | protect | Safety Triggers | `mother001://protect/triggers` | `/protect/triggers` | `/protect/triggers` | PASS |
| 16 | protect | Accessibility | `mother001://protect/accessibility` | `/protect/accessibility` | `/protect/accessibility` | PASS |
| 17 | locate | Safe Map | `mother001://map` | `/map` | `/map` | PASS |
| 18 | locate | Report an Incident | `mother001://map/report` | `/map/report` | `/map/report` | PASS |
| 19 | locate | Safer Routes | `mother001://map/route` | `/map/route` | `/map/route` | PASS |
| 20 | locate | Live Trips | `mother001://map/trips` | `/map/trips` | `/map/trips` | PASS |
| 21 | locate | Cab Tracking | `mother001://map/trips?mode=cab` | `/map/trips` | `/map/trips` | PASS |
| 22 | locate | Safe Spaces | `mother001://map/places?type=safe` | `/map/places` | `/map/places` | PASS |
| 23 | locate | Nearby Help Points | `mother001://map/places` | `/map/places` | `/map/places` | PASS |
| 24 | locate | Disaster Alerts | `mother001://map/disaster` | `/map/disaster` | `/map/disaster` | PASS |
| 25 | locate | Child Safety QR | `mother001://map/child-qr` | `/map/child-qr` | `/map/child-qr` | PASS |
| 26 | nurture | Maternal Dashboard | `mother001://more/mother` | `/more/mother` | `/more/mother` | PASS |
| 27 | nurture | Pregnancy Tracker | `mother001://more/nurture/pregnancy` | `/more/nurture/pregnancy` | `/more/nurture/pregnancy` | PASS |
| 28 | nurture | Medical ID | `mother001://protect/medical` | `/protect/medical` | `/protect/medical` | PASS |
| 29 | nurture | Danger Signs | `mother001://more/mother/danger` | `/more/mother/danger` | `/more/mother/danger` | PASS |
| 30 | nurture | Vaccination Calendar | `mother001://more/mother/vaccines` | `/more/mother/vaccines` | `/more/mother/vaccines` | PASS |
| 31 | nurture | Nutrition / Poshan Thali | `mother001://more/nurture/nutrition` | `/more/nurture/nutrition` | `/more/nurture/nutrition` | PASS |
| 32 | nurture | Mental Wellness / Manasu | `mother001://more/mother/manasu` | `/more/mother/manasu` | `/more/mother/manasu` | PASS |
| 33 | nurture | ASHA Connect | `mother001://more/nurture/asha` | `/more/nurture/asha` | `/more/nurture/asha` | PASS |
| 34 | nurture | Children Profiles | `mother001://more/nurture/children` | `/more/nurture/children` | `/more/nurture/children` | PASS |
| 35 | nurture | Kids' Safety Mode | `mother001://more/nurture/kids` | `/more/nurture/kids` | `/more/nurture/kids` | PASS |
| 36 | empower | Sakhi AI Assistant | `mother001://sakhi` | `/sakhi` | `/sakhi` | PASS |
| 37 | empower | Scam Detection | `mother001://sakhi/scam` | `/sakhi/scam` | `/sakhi/scam` | PASS |
| 38 | empower | Missing Child Assistance | `mother001://more/empower/missing-child` | `/more/empower/missing-child` | `/more/empower/missing-child` | PASS |
| 39 | empower | Online Abuse Protection | `mother001://more/empower/online-harm` | `/more/empower/online-harm` | `/more/empower/online-harm` | PASS |
| 40 | empower | Tracker Scan | `mother001://more/empower/tracker-scan` | `/more/empower/tracker-scan` | `/more/empower/tracker-scan` | PASS |
| 41 | empower | Safety Planning | `mother001://sakhi/vault?plan=1` | `/sakhi/vault` | `/sakhi/vault` | PASS |
| 42 | empower | Legal Library | `mother001://sakhi/legal` | `/sakhi/legal` | `/sakhi/legal` | PASS |
| 43 | empower | Complaint Generator | `mother001://sakhi/complaint` | `/sakhi/complaint` | `/sakhi/complaint` | PASS |
| 44 | empower | Government Schemes | `mother001://more/yojana` | `/more/yojana` | `/more/yojana` | PASS |
| 45 | empower | Scheme Applications | `mother001://more/empower/applications` | `/more/empower/applications` | `/more/empower/applications` | PASS |
| 46 | empower | Encrypted Safety Vault | `mother001://sakhi/vault` | `/sakhi/vault` | `/sakhi/vault` | PASS |
| 47 | empower | Safety Journal | `mother001://sakhi/vault?journal=1` | `/sakhi/vault` | `/sakhi/vault` | PASS |
| 48 | account | Notifications | `mother001://more/account/notifications` | `/more/account/notifications` | `/more/account/notifications` | PASS |
| 49 | account | Privacy & Security | `mother001://more/account/privacy` | `/more/account/privacy` | `/more/account/privacy` | PASS |
| 50 | account | Permissions | `mother001://more/account/permissions` | `/more/account/permissions` | `/more/account/permissions` | PASS |
| 51 | account | Offline Downloads | `mother001://more/account/downloads` | `/more/account/downloads` | `/more/account/downloads` | PASS |
| 52 | account | Settings | `mother001://settings` | `/settings` | `/settings` | PASS |
| 53 | account | Demo Mode | `mother001://more/account/demo` | `/more/account/demo` | `/more/account/demo` | PASS |
| 54 | account | About | `mother001://settings/about` | `/settings/about` | `/settings/about` | PASS |
| 55 | account | Help Centre | `mother001://more/account/help` | `/more/account/help` | `/more/account/help` | PASS |

**55 passed, 0 failed of 55.**
