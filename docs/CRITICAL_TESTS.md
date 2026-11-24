# Critical-situation test scripts (manual, simulator / device)

Results go into TEST_REPORT.md §4. Run in demo mode with a test number set (Settings → Demo mode).

1. **Ghat road, weak signal**: Simulator → Network Link Conditioner “Very Bad Network” (or airplane mode on the
   device). Hold SOS → plan says “location every 30 s”, SMS queued, compass to nearest staffed help. Turn the
   network back → “Re-planned … retry now”.
2. **No signal at all**: airplane mode → SMS queued; watch shows “Queued”. Restore → one incident, delivered.
3. **Battery ≤ 15 %**: `xcrun simctl status_bar booted override --batteryLevel 12` (device: real battery) →
   location every 60 s. ≤ 5 % → recording skipped, last-gasp notification.
4. **App killed mid-SOS**: start SOS, `xcrun simctl terminate booted in.mother001.app`, relaunch → “Resumed”.
5. **Coercer forces cancel**: SOS → Cancel → 9999 → “SOS cancelled” shown; Shield → history shows it active.
6. **Disguise**: Settings → Disguise Calc+ → Lock now. `9999 =` → calculator result + silent SOS. `1234 =` → app.
7. **Brute force**: wrong PIN 5× → 30 s lock; during the lock 9999 still triggers the silent SOS.
8. **Fall**: shake the device hard then leave it still 30 s (device) → “Are you okay?” → no answer → medical SOS.
9. **TV / festival**: Shield → Safe Mode → scene buttons (TV scream, crackers, baby) → no SOS.
10. **Watch, phone unreachable**: shut down the iPhone simulator, hold SOS on the watch → queued + call buttons;
    boot the phone, open the app → exactly one incident.
11. **Telugu-only**: Settings → తెలుగు; walk every tab; check no clipped text.
12. **Can't speak**: during SOS use the tap replies; in a check-in tap once (OK) / twice (help).
