# MOTHER:001: UI/UX redesign report (27 Nov 2026)

The phone app (iOS and Android), web app, admin portal and Apple Watch app were redesigned as one visual system,
built from the nine supplied reference images. The architecture, SOS coordinator, assistant gate, demo-mode
guarantees, Supabase integration and on-device Sakhi are unchanged. **Nothing is committed.**

Screenshots: `docs/screenshots/redesign/` (real captures from the iPhone 18 Pro Max simulator, the Apple Watch
Series 12 simulator, the Android emulator and desktop/mobile browsers).

## 1. Initial audit (before)

| Area | Problem |
|---|---|
| Active SOS | Disconnected cards, raw tool names ("open sms composer", "record audio"), internal states ("simulated", "queued") as grey tags, a developer-style timeline |
| Home | Generic dashboard: dusk card, ring, 6 equal tiles, list card; no hierarchy |
| Map | Flat 2D map, plain white controls, dots only, a long sheet of cards |
| Sakhi | Violet hero card, plain chips, bubbles inside bordered cards |
| Secondary screens | Hairline-bordered cards everywhere, square icon tiles, small radii |
| Watch | Pink gradient background, SOS ring like a phone button, plain bordered buttons |
| Web | Monospace hero titles, accent-coloured active nav, dark "dusk" heroes |
| Admin | Hairline cards, grey active nav, no visual priority for key numbers |

## 2. Visual direction (what was taken from each reference)

| Reference | Principle taken | Where it is used |
|---|---|---|
| Blue wellness app (images 1–3) | Atmospheric blue gradient with soft glows, glass progress **orb**, **week strip**, white sheet rising over colour, **serif-italic** accent words, **dashed pill chips**, black pill CTA | Home, Sakhi intro, web hero, onboarding language |
| Orange data app (image 4) | Rich gradient header with controlled colour, big numbers with dimmed digits, compact grouped metrics | Active SOS (alarm gradient, `00:22` timer, three metric tiles) |
| Watch app (image 5) | Black OLED background, one big glanceable number, coloured rings, large targets | Watch home (readiness ring + SOS disc), Watch SOS, Watch quick tiles |
| Monochrome app (image 6) | Black/white contrast, black active state, dark profile card, calm grouped lists | Protect readiness card, grouped rows, web sidebar, admin sidebar and key-metric card |
| Immersive map (images 7–9) | Full-screen tilted map, **glass category chips with counts**, **glass speech-bubble markers**, avatar "You" pin, round glass compass/locate buttons, white place card | Safe Map |

Not copied: unrelated brands, text, people, photos or business features. The satellite imagery in the map
reference is **not** used: no imagery source with an app licence is connected. The redesign uses OpenStreetMap
vector tiles (OpenFreeMap), tilted at 58°, with 3D building extrusions.

## 3. Design system

`packages/ui-tokens/src/index.ts` (shared):

- **New gradients:** `ocean` (wellness blue + mint glow) and `alarm` (SOS wine → red → orange).
- **Surfaces:** glass and dark-nav values and a sheet radius.
- **Status semantics:** completed / in progress / waiting / needs you / unavailable / failed / simulated.
- **Fonts:** serif tokens (`InstrumentSerif` regular + italic, OFL licence) alongside Plus Jakarta Sans, Inter Tight,
  Noto Sans Telugu and Noto Sans Devanagari.
- **Type sizes:** `display` and `metric`.
- **Palette:** brand colours unchanged; SOS red `#E5254F` keeps one meaning.

Mobile kit `apps/mobile/src/ui/premium.tsx` (new):

| Group | Components |
|---|---|
| Typography | `Serif`, `Headline` |
| Atmosphere and progress | `Atmosphere`, `Orb`, `WeekStrip`, `Sheet` |
| Chips | `DashedChip`, `GlassChip` |
| Glass | `Glass`, `GlassButton` |
| Lists | `Group`, `GroupRow` |
| Status and actions | `StatusChip`, `Timeline`, `PillButton`, `Eyebrow` |

The serif is used for Latin text only; Telugu and Devanagari fall back to the Noto fonts.

Existing kit (`src/ui/index.tsx`, `src/nav/kit.tsx`) restyled, so all ~50 secondary screens change with it:

- cards: borderless, 24-pt radius, soft depth
- buttons: 54-pt black pills
- circular icon tiles
- dashed notes and step numbers
- pill banners
- a larger page intro

Glass is used only where something floats over content (map controls, tab bar, SOS facts). Telugu and Hindi text
never uses the serif face.

## 4. Mobile (iOS + Android)

| Screen | Change |
|---|---|
| **Active SOS** (`app/sos.tsx`, rewritten) | Alarm gradient header: "SOS active" pill, demo pill ("nothing real is sent"), 84-pt timer, *"Help is on its way."*, three glass facts (Location · Your circle n/N · Next step in s). Then the I'm OK / Need help pills, "End SOS with PIN" and Medical SOS, **above** the growing lists. Emergency activity in plain words with an honest status chip each (Done / Opened · tap Send / Simulated / Waiting for signal / Needs your tap / Needs permission / Unavailable / Failed). Circle ladder with per-person status. Nearest staffed help marked "straight-line estimate, not live directions" and "unverified" where true. Timeline with times and coloured dots. No tool names or internal states |
| **Home** (rewritten) | Blue atmosphere with glass menu/settings buttons and Hold-to-SOS; the greeting; a glass orb with readiness 0–100, a serif caption and a mint progress arc; the week strip (dots = days with SOS activity); a white sheet with the date, serif rows for circle / Safe Mode (inline start/stop) / Medical ID / practice, dashed quick-action tiles, circle and recent activity as grouped lists |
| **Safe Map** (rewritten) | Full-screen MapLibre tilted 58° with 3D buildings; glass category chips with real counts (Open 24×7 25, Police 9, Health, One Stop, Safe places, All); glass speech-bubble markers for the 3 nearest help points in the chosen category, each with distance, 24×7 and "unverified" where true; a "You" avatar pin, labelled "demo location" in demo; round glass compass / locate / 2D-3D buttons; a dark glass bar with the safety score and nearest help; a white place card with distance, 24×7 and verification chips plus a Call button (demo mode never dials); a search panel holding the score dial, time of day, reports layer, help list and offline packs. No contact locations are drawn: none are shared with her in this build |
| **Sakhi** | Blue atmosphere intro with the orb and *"Hi, I'm Sakhi"* in serif, dashed suggestion chips, a borderless answer bubble with a Sakhi label, 26-pt user bubbles, a floating rounded composer, tools as a grouped list |
| **Protect** | Black readiness card (monochrome reference), mint ring, Hold-to-SOS; status rows unchanged in content |
| **Tab bar** | iOS: native Liquid Glass bar, monochrome tint (black instead of pink). Android: dark floating pill with a white active pill (reference style) |
| Secondary screens | Inherit the restyled kit (cards, rows, pills, notes, banners, buttons) |

## 5. Web (`apps/web/src/styles/redesign.css`, loaded last; all routes kept)

- **Headlines:** editorial page headlines up to 3.6rem; `.soft` and `em` parts render in serif italic.
- **Hero titles:** serif italic instead of monospace (e.g. *"Am I safe here?"*).
- **Hero surfaces:** the dusk and sky gradients now use the ocean atmosphere.
- **Cards and buttons:** borderless 28-px cards; black pill buttons (white in dark theme).
- **Chips:** dashed chips; serif chips for suggestions.
- **Sidebar:** monochrome, with a black active item.
- **Tab bar (phone widths):** dark pill with a white puck.
- **Map:** glass Leaflet controls, rounded map frame.
- **Sakhi:** bubbles and floating composer.
- **Fonts:** `@fontsource/instrument-serif` (Latin subset only).
- **Reduced motion:** press transforms are switched off.

## 6. Admin

Kept information-dense (no glass, no gradients on working screens):

- **Navigation:** monochrome sidebar with a black active pill.
- **Top bar:** sticky, frosted, with a pill search.
- **Surfaces:** borderless cards; the first metric card is dark (Active SOS).
- **Numbers and type:** Inter Tight numbers; Plus Jakarta Sans now actually loaded (it was only named before).
- **Tables:** sticky uppercase headers.
- **Detail panel:** rounded.

## 7. Apple Watch (SwiftUI)

- **Home:** black, a readiness ring top-left, "Protected" or "SOS active" status, "iPhone connected" line, and a
  large **SOS disc** (wine-to-black radial fill, rose ring track, orange-red progress while holding, count-down
  digits). The 3-second hold is unchanged.
- **Active SOS:** wine-to-black background, red "SOS active", a 44-pt rounded timer, the five latest steps in one
  translucent panel with status glyphs, Call buttons (demo-safe), and "Cancel SOS" with a lock icon behind the PIN pad.
- **Quick actions:** two-column tiles with coloured glyph circles on black.
- **Mother card:** dark green fade.
- **Complications:** unchanged; they show no personal data.

## 8. Wording fixed at the source

The core coordinator wrote timeline lines like `open sms composer to Amma — simulated`. The phone timeline, the
Watch and the server all showed this text. `stepLabel()` / `stateWord()` in `packages/core/src/agent/coordinator.ts`
now write `Message to Amma — opened, tap Send` and `… — simulated (demo, nothing sent)`. Regression test:
`agent.test.ts` › "user-facing timeline wording".

## 9. Motion and accessibility

- **Motion:** existing Reanimated springs (critically damped, from the shared tokens). Press-scale only, no
  bouncing, no pulsing. SOS actions are not delayed by any animation. Reduce Motion is respected (`useTheme().reduceMotion`, CSS
  `prefers-reduced-motion`).
- **Status:** status chips always carry a word and an icon (never colour alone).
- **VoiceOver / TalkBack:** labels on all new controls (glass buttons, chips with counts, markers, switch roles).
- **Text and targets:** large text scales through the existing `T` component; touch targets ≥ 44 pt.

## 10. Verification

| Check | Result |
|---|---|
| iOS Release build (phone + watch) | ✅ exit 0, installed and run on the simulators |
| Android release build | ✅ exit 0, installed on the emulator; Home and Map checked in Hindi |
| Web production build / admin build | ✅ |
| Core / web / admin / mobile tests | 296 / 20 / 20 / 22 ✅ (the icon test caught a missing Android icon, fixed) |
| Typecheck core / mobile / admin | ✅ |
| Screens inspected on device | iOS: Home, active SOS (top, activity, circle, PIN, ended with PIN), 3D Map. Android: Home (Hindi), 3D Map (Hindi), tab bar. Watch: home, SOS. Web desktop: home, map. Web mobile: home. Admin: overview |
| Physical devices | **NOT TESTED** (none connected) |

Problems found while inspecting and fixed:

- the Home gradient started below the status bar (doubled inset)
- the map stayed flat (pitch is now applied when the map loads; camera moves now pass a center)
- marker bubbles were covered by the floating buttons (buttons moved down)
- the web hero used monospace
- an Android icon mapping was missing
- raw tool names showed on the Watch (fixed in the core coordinator, see §8)
- every saved audio chunk added a new timeline line, which flooded the list; the phone timeline now shows each step once, at its latest state (the rule the Watch already used)
- a demo SOS started by an earlier Watch test was still running (about 4 hours, demo mode, nothing real sent); it was ended with the demo PIN

## 11. Remaining limitations

- **No satellite or photo-real 3D imagery:** it needs a licensed imagery provider. The 3D look comes from OSM building
  extrusions.
- **Trusted contacts are not shown on the map:** the invitation backend allows it, but this build has no live
  contact-location feed. It was not invented.
- **Older layouts in places:** many secondary screens use the restyled kit but keep their old layouts (e.g.
  Settings, Legal library, scheme details). They match the new look through the shared components but were not
  individually re-composed.
- **Android blur:** Android has no real blur behind map overlays (translucent surface instead; blur needs Android 12+
  RenderEffect and does not apply over MapLibre's surface view).
- **Watch layout sizes:** checked on the 46 mm simulator only. The 41 mm layout and Always-On dimming were not
  checked.
- **Dark mode:** the mobile kit supports it but it was not reviewed screen by screen this pass.

## 12. Final builds

The last iOS (phone + watch) and Android release builds include every change in this report. Run them with:

```bash
npm run sim -- --rebuild
```

```bash
zsh scripts/android.sh
```

Browser previews: `npm run web` and `npm run admin` (admin demo data: `VITE_ENV=demo`).
