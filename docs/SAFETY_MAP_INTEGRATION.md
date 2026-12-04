# Safety layer on the Safe Map — 27 Nov 2026

## Data the map really has (nothing else is drawn)

| Source | What | Fields | Status |
|---|---|---|---|
| **Help-point list** (`packages/core/src/data`) | Police, One Stop Centres, 24×7 hospitals and pharmacies, shelters (Visakhapatnam pilot) | name (en/te/hi), type, position, staffed 24×7, phone, `verified` (true, or a note), source | Works offline. Most pins are marked **"Not yet verified"** until a field check |
| **Her own reports** | Places she reported | category, severity, time | On the phone only |
| **Demo reports** | Synthetic reports used to show the layer | same | **Demo mode only**, labelled "Reports (demo: synthetic)" in Layers |
| **Apple's traffic layer** (iPhone) | Apple's own traffic colouring | — | Shown as Apple's layer; we don't interpret it |
| **Official advisories or verified incident feeds** | — | — | **Not connected.** No licensed source is in hand. No crime data is invented |

**Missing from the record format:**

- For reports: a server-side verification status, expiry and confidence on the phone. The backend has
  `crowd_reports` (with `trust` and a `status` that starts as 'pending', migration 0001) and `safe_route_reports`
  (migration 0006), but the phone does not yet download moderated public reports into the map.
- For a whole area: nothing labels an entire area unsafe. Only scores at points and along routes are shown.

## Assessment (explainable)

**`computeScore`** (existing): time of day + reports near the point (recency- and severity-weighted) + distance to
staffed help (+ battery, signal and off-route when known). It returns a score and **reasons**, which the place card
lists, along with "Not a guarantee, and separate from any venue rating".

**`assessRoute`** (new, `packages/core/src/navigation.ts`):

- samples the route every ~250 m (max 40 points);
- gives the lowest and the average score;
- counts 24×7 help within 600 m (and how many are verified) and moderated reports within 300 m;
- sets **`limitedData`** when no reports are near the route, so the card says "limited data" instead of implying the
  way is known to be safe.

**Route cards** show "Safety check N/100 lowest on the way · k 24×7 help near · limited data" next to the time.

- She compares speed and safety information herself.
- The app never labels a route "safe", and never auto-picks a "safest" route.

## Progressive alerts during navigation

- **`tickZone`** (`packages/core/src/zones.ts`) runs on every navigation fix, using her **sensitivity** setting (low /
  normal / high band edges).
- **It alerts only when the band gets worse.** It waits 10 minutes between alerts and needs a 150 m move, so GPS
  jitter never repeats it.
- **The alert** is a banner ("Conditions here are less safe" / "This area needs extra care now") with a haptic. Tap
  it for **why**: the reasons and the confidence ("Few verified reports here, so this is a rough estimate").
- **Custom numeric threshold:** not implemented. Only the three presets exist.

## Next steps (need data or decisions)

1. Download moderated public reports, with expiry and verification status, from the backend into the map layer.
2. Connect an official advisory source once one is licensed (owner decision).
3. Extend the help-point list beyond the pilot city, or show provider police and hospital places (Apple / TomTom)
   with "not verified by MOTHER:001".
