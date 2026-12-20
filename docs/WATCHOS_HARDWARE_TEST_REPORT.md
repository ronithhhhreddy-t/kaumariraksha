# watchOS hardware test report

_16 Dec 2026 · **No physical Apple Watch was used in any pass.** Simulator results and the critical-test list:
`WATCH_CRITICAL_TESTS.md`. Earlier simulator report: `WATCHOS_DEVICE_TEST_REPORT.md`._

## Status

| Feature | Category |
|---|---|
| Watch app builds with the iPhone app (staging Release) | **Implemented and tested** (see `FINAL_PLATFORM_BUILD_MATRIX.md`) |
| Hold-for-SOS, SOS to the phone, queued when the phone is away, coercion PIN, Telugu screens, reconnect without duplicates | **Implemented and tested in the simulator** (24 Nov 2026; tests 1–4, 11, 13, 14) |
| Haptics per stage, wrist detection, battery behaviour, real pairing and background delivery | **Requires physical hardware** |
| Fall detection | **Blocked by OS**: needs Apple's fall-detection entitlement (not granted). Apple's own SOS runs first. |
| Heart-rate-based triggers | **Not implemented** (live heart rate needs an active workout session) |
| Standalone cellular watch SOS without the iPhone | **Not implemented** |
| SMS from the watch | **Blocked by OS**: the phone or server sends |

## Simulator entries (latest)

| Date | Platform | Device | Case | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|---|---|
| 24 Nov 2026 | watchOS 26 sim | Apple Watch Series 12 (46mm) + iPhone 18 Pro Max sim | SOS from the wrist, phone app open | phone SOS sheet within 5 s | as expected | Pass | `TEST_REPORT.md` §2b |
| 24 Nov 2026 | same | same, phone shut down | SOS from the wrist | "Queued — will send when connected" + call buttons | as expected | Pass | same |
| 24 Nov 2026 | same | same | coercion PIN 9999 during SOS | watch shows cancelled; phone SOS continues silently | as expected | Pass | same |
| 24 Nov 2026 | same | same | Telugu phone language | watch screens in Telugu | as expected (step texts from the iPhone stay English) | Pass with note | same |
| 24 Nov 2026 | same | same | reconnect after a queued SOS | exactly one incident | as expected | Pass | same |
| 16 Dec 2026 | Xcode 26 | Mac | watch target in the staging Release build | builds | see build matrix | — | `FINAL_PLATFORM_BUILD_MATRIX.md` |

## Physical watch checklist

Use a paired iPhone + Apple Watch, an Apple developer team ID set (`APPLE_TEAM_ID`), a staging build, and demo mode
**on** (nothing reaches 112 or real contacts). Record: date, watch model / watchOS, iPhone model / iOS, result, and
evidence (screen recording without location).

1. Install: the iPhone app installs the watch app. It opens; Home shows "Hold for SOS" and the iPhone status.
2. Hold 3 s, phone in a bag in another room (Bluetooth range): the phone SOS starts within 5 s, and the watch shows the steps. Note the delay.
3. Phone switched off: hold. Expect "Queued", call buttons, and a haptic. Turn the phone on → exactly one incident.
4. Haptics: each stage (countdown, sent, contact answered) has a distinct tap. Check them with the eyes closed.
5. Coercion PIN on the watch: shows cancelled; phone incident stays active, silent.
6. Wrist off during a session: the watch locks; the SOS button still works after unlocking.
7. Telugu and Hindi: every watch screen in the language; read-aloud off by default.
8. Battery: a 1 h Walk Home session; record the watch battery drop. At 10 %, sessions end but SOS still works.
9. Background: lower the wrist for 5 min during a Walk Home; does the watch still deliver an SOS hold to the phone?
10. Distance: phone 10 m, 25 m and 50 m away, then out of range (watch on Wi-Fi only). Record delivery for each.
11. Contact answers "on my way": the watch shows it.
12. Complications: show status only, no location or names unless "detail" is on.

Do **not** test fall detection by falling. It needs Apple's entitlement first, and then Apple's own fall test procedure.
