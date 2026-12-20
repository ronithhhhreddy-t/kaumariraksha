# Production readiness

**Verdict: ready for a supervised demo, not for public release.**

| Area | Status |
|---|---|
| Automatic SMS, PIN, countdown | PARTIAL: works; delivery on the other phone is unconfirmed |
| WhatsApp, 112 and helplines without a tap | BLOCKED |
| Audio evidence to the admin portal | PARTIAL: proven on staging with the emulator |
| Sakhi | PARTIAL: content needs legal and medical review |
| Location and nearby places | PASS |
| Server | Staging only. Migration 0018 is not applied |
| Code | Not committed |

**Before release**
1. Confirm SMS delivery on the contacts' phones, on more than one network and phone model.
2. Test on the phone: 5 taps, power button, screen-off words, fake call, disguise, offline use.
3. Have the law and health text reviewed, with real check dates recorded.
4. Set up the WhatsApp Cloud API, a public address for tracking links, and a production server.
5. Look into processor use: about 55% of one core for drawing while the app is on screen.
6. Read Google Play's rules for apps that send SMS and use the microphone in the background.
