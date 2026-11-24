# Apple Watch — critical tests (simulator + real device)

Simulator pair: iPhone 18 Pro Max ↔ Apple Watch Series 12 (46mm). Demo mode on. Results → TEST_REPORT.md.
On the simulator, the hold gesture can be replaced by the demo-only launch hook (same `SosController` code):

```bash
xcrun simctl launch "Apple Watch Series 12 (46mm)" in.mother001.app.watchkitapp -motherWatchTest sos
```

Watch the watch's own log while testing:

```bash
xcrun simctl spawn "Apple Watch Series 12 (46mm)" log stream --predicate 'subsystem == "in.mother001.watch"'
```

| # | Situation | Steps | Expected |
|---|---|---|---|
| 1 | Phone in bag, SOS from the wrist | iPhone app open; hold the watch ring 3 s (or `-motherWatchTest sos`) | iPhone shows the SOS sheet within 5 s; watch shows “Sent to your iPhone” and the steps |
| 2 | Phone off / snatched | `xcrun simctl shutdown "iPhone 18 Pro Max"`; trigger on the watch | “Queued — will send when connected”, call buttons; with a backend: “Sent through the server” |
| 3 | No signal anywhere | as 2, no backend | haptic, local log, queued delivery, siren if enabled |
| 4 | Coercer demands cancel | during an SOS: PIN 9999 (`-motherWatchCancelPin 9999 -motherWatchCancelAfter 15`) | watch “SOS cancelled”; phone incident stays active, silent |
| 5 | Fall, no response | needs the fall entitlement (Simulator → Features → Simulate Fall) | check-in → medical SOS after 30 s |
| 6 | Jogging, high HR | Walk Home + simulated workout | no SOS (FusionEngine vectors) |
| 7 | Panic attack while seated | high HR, no steps | check-in only |
| 8 | Scream + HR spike at night | Walk Home at night | countdown → SOS unless normal PIN |
| 9 | Can't speak / look | hold + haptics | distinct haptic per stage |
| 10 | Deaf user | Settings → haptic-only | no audio needed |
| 11 | Telugu-only user | phone language తెలుగు | every watch screen in Telugu |
| 12 | Watch battery 10 % | — | sessions end, SOS still works |
| 13 | Reconnect after queued SOS | boot the phone, open the app | exactly one incident (ids de-duplicated) |
| 14 | Watch opened mid-SOS | start the SOS on the iPhone, then open the watch app | the running SOS shows within a few seconds (3.4 s on the simulator) |

Simulator results (24 Nov 2026, details in TEST_REPORT.md §2b): 1 ✅ · 2 ✅ (queued + call buttons; no backend
set) · 3 ✅ except the siren (not checked) · 4 ✅ · 11 ✅ (step texts from the iPhone stay English) · 13 ✅ · 14 ✅ ·
5–10, 12 ⏳ (need the fall entitlement, workout heart rate or a real device).
Cancel-only hook (cancel an SOS the iPhone started): `-motherWatchCancelPin 1234 -motherWatchCancelAfter 3` —
it waits until the watch has the SOS status before cancelling.
