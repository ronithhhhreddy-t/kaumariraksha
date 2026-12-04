# Protected journeys on the Safe Map — 27 Nov 2026

**Start:** Safe Map → a place → **Protected journey** (or Directions with "Protect this journey" on) → choose the
route → GO.

**Engine:** `packages/core/src/journey.ts` (unchanged rules, already tested) plus the screen.

- **Plan:** her travel mode (walk / cab / own / bus), the chosen route's line, the destination, the start time, the
  route ETA, and `answerMs` (1, 2 or 5 minutes, which she chooses).
- **Every fix → `tickJourney`.** A fix counts as off the route when it is outside the mode's corridor:

  | Mode | Corridor | Must stay off for |
  |---|---|---|
  | walk | 60 m | 90 s |
  | cab / own | 150 m | 60 s |
  | bus | 220 m | 120 s |

  - it must also be off for at least 3 fixes in a row;
  - fixes worse than 100 m are ignored;
  - the GPS error is subtracted (GPS drift and urban canyons).
- **Legitimate detours:**
  - "I'm safe" or "This is an expected detour" quietens the check for 10 minutes and re-plans the route from where she
    is;
  - provider re-routing updates the plan line.

## The question

> "Your vehicle appears to have moved away from the planned route. Are you safe?"
> (On foot or by bicycle: "You appear to have moved away…")

| Answer | What happens |
|---|---|
| **I'm safe** | 10-minute quiet period; the route is re-planned from her position |
| **This is an expected detour** | Same as "I'm safe" |
| **Contact my trusted person** | Opens a text to her first trusted contact with her position link. **Demo mode: nothing is sent**; a note explains it |
| **I need help** | A deliberate press, so it goes to the **SOS coordinator** (`trigger('button')`, the same path as the SOS button). Demo mode never dials or texts real numbers |
| *(no answer within her chosen window)* | `startCheckin(…, 'countdown', reason, 'safety', 'checkin-missed')`: the coordinator's normal check-in. She can still cancel; it is never an instant SOS |

**Never:** an SOS caused only by a route deviation. Escalation always goes through the existing authorised
coordinator.

**Watch:** while the question is open, the watch home shows "Are you safe? Check phone".

## Trusted-contact sharing during the journey

Not added in this pass. Live sharing already exists (Share live location / Walk With Me with `/track/:token`). The
Safe Map journey does not yet create a share link by itself; this is the next step.

## Verification

- **Unit tests:** `packages/core/tests/journey.test.ts` (existing) and the navigation tests in `maps-global.test.ts`.
- **iPhone simulator:**
  - demo journey: GO with protection on, then "Demo: take a wrong turn" moves the simulated position 400 m to the
    side of the road;
  - after the cab threshold (60 s) the question appeared ("about 390 m for 1 min");
  - "This is an expected detour" re-planned from her position, and the trip ended with "You have arrived · Protected
    journey ended";
  - screenshots `ios-10-rerouted-after-detour.png` and `ios-11-arrived.png`.
  - screenshot `docs/screenshots/maps-v3/ios-09-deviation-check.png`.
- **Not tested:** a real drive on a physical phone.

## Recovery after restart

Not implemented for the Safe Map journey. If the app is killed, navigation and the check stop; the SOS coordinator's
own state is unaffected. Next step: persist the plan and journey state in the encrypted store and resume on launch.
