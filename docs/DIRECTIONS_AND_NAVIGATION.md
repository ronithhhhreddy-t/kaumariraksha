# Directions and navigation — 27 Nov 2026

## Directions sheet (Safe Map → a place → Directions)

**Modes:** Drive / cab / auto, Walk, Cycle, Two-wheeler and Public transport. Only the modes that some provider routes
for this place are shown:

| Device | Modes shown today |
|---|---|
| iPhone | Apple: drive, walk, cycle, transit |
| Android on staging | OSM: drive, walk, cycle |
| With TomTom or Mappls keys | also two-wheeler |

**Stops:**

- She starts from her location (labelled "(demo)" when the demo location is in use).
- Add Stop opens the search sheet; the place she picks is inserted before the destination.
- Each stop can be removed. Tapping the handle moves it up one place. ⇅ swaps start and destination.
- How many stops depends on the provider:
  - Apple and OSM: up to 8, with Apple's chained leg by leg;
  - TomTom and Mappls: via points;
  - no stops for transit.

**Now ⌄** (only when the provider takes times):

| Choice | Provider support |
|---|---|
| Leave now | always |
| Leave in 15 / 30 / 60 / 120 min | Apple `departureDate`, TomTom `departAt` |
| Arrive within 30 / 60 / 120 min | Apple `arrivalDate`, TomTom `arriveAt` |

The pill is hidden on OSM and Mappls.

**Avoid ⌄:** only the options the provider applies:

| Provider | Avoid options |
|---|---|
| Apple | tolls, highways |
| TomTom | tolls, highways, ferries |
| Mappls | tolls, highways, ferries (`exclude`) |
| OSM | none (its server rejects them) |

**Route alternatives:**

- Only the provider's own alternatives (Apple, TomTom, Mappls or OSRM). Nothing is generated.
- Each card shows:
  - time;
  - arrival time;
  - distance;
  - traffic delay (TomTom);
  - route name;
  - what the time is based on;
  - the route safety check;
  - tolls and advisories (Apple).
- Tapping a card or its time bubble on the map selects that route.

**Protect this journey:**

- The switch is on by default from "Protected journey" and from Directions.
- "Wait for my answer" can be 1, 2 or 5 minutes (see `JOURNEY_PROTECTION.md`).

## GO → navigation

1. **Checks:**
   - the route has a line, and is not "time only";
   - location permission is asked if needed. With a real location, nothing starts without it.
2. **Fixes:**
   - real location: GPS fixes every second (`watchFixes`);
   - demo location: a **simulated** position moves along the route, sped up, and the footer says "Demo: simulated
     movement".
3. **Each fix:** `navProgress` (`packages/core/src/navigation.ts`) gives:
   - distance off the route;
   - distance done and left;
   - time left (scaled from the route's time);
   - the next manoeuvre and the distance to it;
   - arrival (within 40 m of the end).
4. **Screen:**
   - green banner: manoeuvre icon, distance, instruction;
   - bottom bar: arrival time, time left, distance left, **End**.
5. **Re-routing:** `rerouteCheck` asks the provider for a new route only after 3 accurate fixes in a row off the
   route. The threshold depends on the mode (walk 45 m, drive 70 m, plus a share of the GPS error), with at most one
   new route every 20 s.
   - Fixes worse than 65 m are ignored (tunnels, indoors). Small GPS jitter never triggers it.
   - With protection on, the app asks first, and re-plans only after "I'm safe" or "This is an expected detour".
6. **Arrival:** within 40 m. Navigation ends, she gets a haptic and an "You have arrived" message, and the protected
   journey ends.
7. **Watch:** the watch home shows "12 min · ETA 21:50" (and the place name only if watch details are on), or "Are
   you safe? Check phone" while the question is open.

**Not built:**

- spoken turn-by-turn;
- lane guidance;
- live-traffic ETA updates during the trip (they need a live-traffic provider key; re-routing then picks up new
  times).

**Provider notes:**

- **Apple** step texts come from Apple.
- **OSM** step texts are built from OSRM manoeuvres ("Turn left onto Beach Road").
- **TomTom** gives its own guidance messages (`instructionsType=text`).
- **Mappls** steps are OSRM-shaped.
