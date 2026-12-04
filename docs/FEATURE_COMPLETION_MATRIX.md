# Feature completion matrix — MOTHER:001 (26 Nov 2026)

**Labels:**
- **COMPLETE:** all ten rules below hold for what the feature needs.
- **PARTIAL:** works, with a stated gap.
- **PLATFORM LIMITED:** an OS rule, or not built for that OS yet.
- **BLOCKED:** needs credentials, approval or an external service.
- **NOT IMPLEMENTED.**

**Rules for "complete":**
1. The screen exists.
2. Navigation works.
3. Its buttons work.
4. Its forms validate.
5. Its data persists.
6. Backend works where required.
7. Permissions are handled.
8. Errors are handled.
9. Offline is considered.
10. Tests pass.

**Why most features are local-first:** no hosted Supabase project is connected yet (see "Backend" below). Synced data
therefore stays on the phone, and every feature whose *core* needs a server is marked PARTIAL or BLOCKED, never COMPLETE.

**Platform columns:**
- **iOS:** verified on the iPhone 18 Pro Max simulator.
- **Android:** verified on the Pixel 8 / Android 16 emulator.
- **Web:** the PWA.
- **Physical devices:** none tested.

## Core safety
| Feature | iOS | Android | Web | Notes |
|---|---|---|---|---|
| Hold SOS → countdown → plan → PIN cancel → history | COMPLETE | COMPLETE | COMPLETE | Shared coordinator (core tests 200/200). Android run verified end to end in demo. |
| Silent SOS / duress PIN | COMPLETE | COMPLETE | COMPLETE | Duress shows nothing on screen. |
| Medical SOS | COMPLETE | COMPLETE | COMPLETE | |
| Escalation ladder + contact "on my way" | PARTIAL | PARTIAL | PARTIAL | Logic tested. Contact replies need the tracking page on a server (works against the local dev API). |
| SMS to contacts | PLATFORM LIMITED | PLATFORM LIMITED | PLATFORM LIMITED | Composer, one tap on every platform. Silent SMS needs a DLT-registered server provider (**BLOCKED**). |
| Live tracking link | PARTIAL | PARTIAL | PARTIAL | Works with the local dev API. Hosted project not deployed. |
| Offline outbox / retry | COMPLETE | COMPLETE | COMPLETE | Incidents are never lost offline (sync tests). |
| Walk With Me / arrival timer / missed check-in | COMPLETE | COMPLETE (foreground) | COMPLETE | Android background location declared but **not tested** with the screen off. |
| Fake call, quick exit, disguise + decoy PIN | COMPLETE | PARTIAL | COMPLETE | Android disguise not exercised. |
| Shake / fall triggers | PARTIAL | PARTIAL | PARTIAL | Heuristic. No Apple fall entitlement. |
| Safe Mode sound detection | PARTIAL | PLATFORM LIMITED | PARTIAL | iOS: app open only. Android: classifiers not built (motion only, says so). Real-audio accuracy unknown. |
| Voice SOS / code word | PARTIAL | PLATFORM LIMITED | PARTIAL | Synthetic-voice keyword model. Android not built. |
| Apple Watch | PARTIAL | — | — | Round trip verified on simulators earlier. |
| Trusted contacts | COMPLETE | COMPLETE | COMPLETE | Local. Invitations and acknowledgements need a server. |
| Medical ID | COMPLETE | COMPLETE | COMPLETE | |
| Helplines | COMPLETE | COMPLETE | COMPLETE | Demo never dials. |

## Navigation and UI
| Feature | iOS | Android | Web | Notes |
|---|---|---|---|---|
| Five tabs (Home · Protect · Map · Sakhi · More) | COMPLETE | COMPLETE | — | iOS native Liquid Glass bar. Android custom glass bar. |
| ☰ drawer, 55 items, search | COMPLETE | COMPLETE | COMPLETE (sidebar) | Deep-link test 55/55 on both. |
| Onboarding (quick + full, resumable) | COMPLETE | COMPLETE | COMPLETE | Android quick path run end to end. |
| Light / dark / system, Reduce Motion, Telugu / Hindi fonts | COMPLETE | COMPLETE | COMPLETE | |
| Accessibility (VoiceOver / TalkBack walkthrough) | NOT TESTED | NOT TESTED | PARTIAL | Labels are set on all controls. |

## Locate
| Feature | iOS | Android | Notes |
|---|---|---|---|
| Safe Map, help points, safety score | COMPLETE | COMPLETE | Map renders on Android. Unverified pins are labelled. |
| Offline map packs | COMPLETE | NOT TESTED | |
| Incident reports | PARTIAL | PARTIAL | Saved on the phone. Server sharing not live. |
| Safer routes | PARTIAL | PARTIAL | Straight-line check. No routing server. |
| Trips / cab log | PARTIAL | PARTIAL | No live cab feed. |
| Disaster alerts | BLOCKED | BLOCKED | No IMD / APSDMA feed. Nothing is invented. |
| Child QR | PARTIAL | PARTIAL | QR works. Scan alerts need the server. |

## Nurture and empower
| Feature | iOS | Android | Notes |
|---|---|---|---|
| Pregnancy, danger signs, vaccines, nutrition, Manasu, children, kids mode | COMPLETE | COMPLETE | Local. Medical content follows the MCP card, never a diagnosis. |
| ASHA Connect | PARTIAL | PARTIAL | Manual share. Server link not live. |
| Sakhi (on-device AI, no cloud) | COMPLETE | COMPLETE (typing) | First-run held-out 60–73 %. See `AI_EVALUATION_REPORT.md`. Android has no voice input yet. |
| Scam check, complaint drafter, legal library, safety plan, vault, journal | COMPLETE | COMPLETE | Legal = needs lawyer review. |
| Schemes + applications | PARTIAL | PARTIAL | Local tracking. Statuses are "reported by you". |
| Missing child, online harm | COMPLETE | COMPLETE | Guidance + vault + complaint. |
| Tracker scan | PLATFORM LIMITED | PLATFORM LIMITED | Guidance to the OS's own tracker alerts. |

## Backend, accounts, admin
| Feature | Status | Notes |
|---|---|---|
| Supabase schema 0001–0010, RLS, seed, Edge Functions | COMPLETE (staging) | Deployed to the staging project (Tokyo). Local 108 + live 34 tests pass. Production (Mumbai) not created. |
| Realtime (incidents, acks, tracking) | PARTIAL | Configured in migrations. Not exercised live. |
| Accounts on mobile (email + password) | PARTIAL | Built and verified live by harness (register, login, restore, refresh, backup, deletion request). OTP / magic link / Apple not on mobile. |
| Push notifications | NOT IMPLEMENTED | Local notifications only. |
| Admin portal (RBAC, TOTP, AI ops, evaluation) | PARTIAL | Admin tests 20/20. Live sign-in untested. |
| Data export / account deletion | PARTIAL | Local wipe works. Server-side functions not deployed. |

## Builds
| Build | Status |
|---|---|
| iOS Release (simulator) | COMPLETE: `npm run sim` |
| iOS TestFlight | BLOCKED: needs the Apple Developer team and signing |
| Android release APK (debug-signed) | COMPLETE: `npm run android -w @mother/mobile`, 55 MB |
| Android AAB for Play | PARTIAL: `--aab` builds it. Needs an upload key and Play Console declarations. |
| Physical iPhone / Android phone | NOT TESTED |
