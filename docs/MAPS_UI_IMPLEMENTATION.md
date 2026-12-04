# Safe Map UI (Apple Maps iOS 26 direction) — 27 Nov 2026

## References studied

- **Figma community file "Apple Maps iOS26"** (Andrei A). I read it from its public cover image, because the Figma
  connector was not signed in. It has four screens:
  - full-screen map: weather chip top-left, glass control stack on the right (Look Around, location), floating
    "Search Maps" pill with mic and avatar;
  - medium sheet: Siri Suggestions, Places (Home / Work / Add);
  - expanded sheet: Recents with orange icons and "…", Your Guides;
  - place card: share · name · category · close; a blue time button, Call, Website; Hours / Ratings / Accepts /
    Distance; photos.
- **Supplied screenshots:**
  - Local Lists photo collection;
  - Directions sheet: modes, Your Location / Work / Add Stop with drag handles, Now ⌄ / Avoid ⌄, a route card with
    time · ETA · distance and a green GO; route time bubbles on the map; floating layers and location controls.

## What was built (original drawing, no Apple artwork or assets)

| Reference element | MOTHER:001 version | File |
|---|---|---|
| Full-screen map | iPhone: **Apple Maps itself** (MapKit through Expo's `expo-maps`, realistic 3D elevation). Android: MapLibre / OSM | `src/map/canvas.ios.tsx`, `src/map/canvas.tsx` |
| Weather chip, top-left | **Safety check where she is** (score + colour dot, tap for the reasons). We have no weather data and don't invent it | `CornerChip` in `src/map/ui.tsx` |
| Right-hand glass stack | Look Around (iPhone), Map layers, My location. It rides just above the sheet | `ControlStack` |
| Layers | Traffic (Apple's layer, iPhone only), 3D, 24×7 help points, Reports. Android says it has no traffic layer | `index.tsx` |
| Search pill + avatar | "Search Maps", mic, initials; the avatar opens the app menu | `SearchPill` |
| Floating sheet with three detents | Drag, velocity-projected spring, interruptible; VoiceOver adjustable | `MapSheet` |
| Category chips | 24×7 help, Police, Hospitals, Pharmacies, Cafés, Restaurants, Cinemas, Transit, Parks. One kind at a time, at most 25 pins (no clutter) | `BrowsePanel` |
| Places row | Home / Work (from her profile; "Not set" otherwise) / nearest 24×7 help | `RoundAction` |
| Recents with "…" | Places she opened or saved, stored on the phone only (max 8); "…" removes one | `settings.mapRecents` |
| Place card | Share · name · category · close. **Directions** (filled, shows the real drive time once fetched), Call, Website (or Look Around / Save). Stats: Hours · Distance · **Safety check** · Source. Address, the safety reasons, the nearest 24×7 help, and **Protected journey** | `PlacePanel` |
| Ratings and photos | **Not shown.** None of our sources gives them to apps; the card says so | — |
| Directions sheet | Mode segmented control (only modes a provider routes there); stops with drag handles (tap to move up), remove and Add Stop; swap; **Now ⌄** and **Avoid ⌄** only when the provider applies them | `DirectionsPanel` |
| Route cards + GO | Time, ETA · distance (+ traffic delay when the provider gives it), route name · traffic kind, safety line, tolls and advisories; green **GO** | `RouteCard` |
| Route bubbles on the map | "12 min" labels on each alternative; tap to select. The selected route is darker and wider | `bubbles` / `lines` |
| Navigation | Green manoeuvre banner (icon, distance, instruction); bottom glass bar with arrival time, time left, distance, End | `NavBanner`, `NavFooter` |
| Deviation check | Full-screen question with four answers (see `JOURNEY_PROTECTION.md`) | `DeviationPrompt` |

**Accessibility:**

- every control has a role and a label;
- touch targets are at least 44 pt;
- chips, the switch and the modes expose their selected or checked state;
- the navigation banner is a polite live region;
- colour is never the only signal (scores carry numbers and words; pins carry icons);
- English, Telugu and Hindi for the app's own labels.

**Not built:**

- Local Lists / Guides photo collections: there is no licensed photo source;
- dragging stops by the handle: tapping the handle moves a stop up, which is the accessible equivalent;
- a date-and-time picker: we offer fixed choices instead (leave in 15 / 30 / 60 / 120 min; arrive within 30 / 60 /
  120 min).

## Screenshots

`docs/screenshots/maps-v3/` (iPhone 18 Pro Max simulator and Android emulator; **not a physical device**).
