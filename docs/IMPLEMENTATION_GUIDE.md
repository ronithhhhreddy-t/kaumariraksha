# MOTHER:001 — Implementation Guide

**For whoever builds next (a person or a new Claude session).** This guide explains how to rebuild the MOTHER:001 app
with the new dashboard-style UI and how to build every feature in the product. Read sections 0–4 first, then build in
the order of section 13.

Companion documents in this folder:

| File | What it is |
|---|---|
| `MOTHER001_Project_Document.pdf` / `.html` | The product document: all 49 features, what each is and why it exists |
| `design/ui-reference-dashboard.png` | **The look to copy** for the whole app UI |
| `../film/` | The demo film project (see section 15) |

---

## 0. Ground rules for the rebuild

1. **Change the UI, not the content.** Keep every text, label, feature name, helpline and flow described in the project
   document. Only the visual design, layout and code structure change.
2. **Every feature must be reachable from the menu.** No hidden pages. The menu (section 4) lists every page.
3. **Every page must work end to end.** Where a feature needs native Android or a paid service, build the web version
   **plus a clearly labelled demo mode** so it still works on stage (see "Demo mode" in each feature).
4. **Never call real emergency numbers during development or demos.** A global `DEMO_MODE` switch routes 112/108/181
   calls and SMS to a test number (section 5.9).
5. **Offline first.** Anything used in an emergency must work with no internet.
6. **Telugu, Hindi, English** for every screen and every voice prompt.
7. **No secrets in the browser.** API keys (LLM, WhatsApp, SMS) live only in n8n or Supabase Edge Functions.

---

## 1. Where the project stands today

### 1.1 Files

| File | Role | Keep? |
|---|---|---|
| `index.html` | Single page with 5 sections: `home`, `microjournal`, `heatmap`, `assistant`, `sos`, and a bottom nav | Replace with the new app shell |
| `script.js` (~3,150 lines) | All logic: journal, heatmap, assistant, Safe Mode audio detection, SOS, n8n calls | Split into modules (section 2.3); keep the logic |
| `styles.css`, `mother001-styles.css`, `wireframe-styles.css`, `soft-palette.css`, `image-silhouette.css`, `modern-microjournal.css`, `enhanced-heatmap.css` | 7 stylesheets stacked on top of each other | Replace with the design system (section 3) |
| `classical-palette.css`, `new-color-palette.css`, `vibrant-palette.css` | Unused palettes | Delete |
| `test-safe-mode.html` | Safe Mode test page | Move to `/dev/` |
| `sw.js` | Empty service worker | Replace with Workbox (section 2) |
| `public/girl-silhouette.png` | Home illustration | Optional |
| `film/` | Demo film built in code | Separate; see section 15 |

### 1.2 What already works (keep the logic)

| Feature | Where in `script.js` |
|---|---|
| Microjournal: text and voice entry, mood, severity, AI sentiment, anonymous mode, local storage (`mother001_journal_entries`) | `initializeMicrojournal`, `saveJournalEntry`, `analyzeAdvancedSentiment` |
| Heatmap with Leaflet, filters, time decay, sample data | `initializeHeatmap`, `initializeEnhancedHeatmap`, `updateMapMarkers` |
| Assistant chat through the n8n webhook, intent and emotion detection, voice input | `initializeAssistant`, `processUserMessage`, `sendUserMessageToN8N` |
| Safe Mode: microphone analysis for screams, gunshots, loud noises, aggressive speech; calibration; threat log (`mother001_threat_logs`) | `activateSafeMode`, `analyzeAudioForThreats`, `detectScreams`, `calibrateAudio` |
| SOS: press-and-hold, silent SOS (decoy PIN), voice SOS ("Help me"), contact notification, n8n emergency webhook | `initializeSOS`, `triggerSOS`, `contactTrustedContacts`, `sendEmergencyToN8N` |
| Theme toggle, demo triggers for scream, gunshot and aggressive speech | `toggleTheme`, `triggerDemoScream`, ... |

### 1.3 Known bugs to fix first

| Bug | Where | Fix |
|---|---|---|
| SOS page renders blank on phones | `#sos` section + stacked CSS | Goes away with the new shell; test at 390×844 |
| Heatmap opens on Bengaluru, not Visakhapatnam | `script.js:1059` and sample data at lines 1076–1080, 1121+ | Centre on Visakhapatnam (17.6868, 83.2185), zoom 13; move sample data to `data/demo-reports.json` with Vizag coordinates |
| Assistant greeting shows twice | Assistant init adds the welcome message again | Add the greeting once, from one place |
| n8n webhook URL hard-coded in client code | `script.js:795` | Move to `config.js` built from env (`VITE_N8N_URL`); add a shared secret header checked in n8n |
| Fonts, icons and Leaflet load from CDNs | `index.html` | Self-host them so the app works offline |

---

## 2. Tech stack

### 2.1 Choices

| Layer | Tool | Why | Used for |
|---|---|---|---|
| Build | **Vite** | Fast dev server, ES modules, env variables, PWA plugin | Whole app |
| UI code | **Vanilla JavaScript (ES modules) + Web Components where useful** | Current code is vanilla; no framework rewrite needed | Pages, components |
| Routing | Small hash router (`#/shield/sos`) | Works offline and from a file host | Section 4 |
| Styling | **CSS custom properties (design tokens)**, one stylesheet system | Section 3; replaces 10 CSS files | Everything |
| Fonts | **Plus Jakarta Sans** (UI), **Inter Tight** (big numbers, headings), **Noto Sans Telugu**, **Noto Sans Devanagari** — self-hosted with `@fontsource` | Clean dashboard look; Indic scripts render properly offline | Everything |
| Icons | **Lucide** (SVG, self-hosted) | Thin, consistent, matches the reference | Everything |
| Maps | **Leaflet 1.9** + OpenStreetMap tiles; **Leaflet.heat** for the heatmap | Already used; free | Safe Map |
| Offline storage | **IndexedDB via Dexie.js** | Structured, large, works offline | All data |
| Encryption | **Web Crypto API**: AES-GCM, key from PIN via PBKDF2 (≥ 200,000 iterations) | No extra library | Vault, journal |
| Hashing | Web Crypto `SHA-256` | Tamper-proof evidence | Vault |
| PWA / offline | **Workbox** (`vite-plugin-pwa`) | Precache app, cache map tiles and data | Offline mode |
| Voice | **Web Speech API**: `SpeechRecognition` (`te-IN`, `hi-IN`, `en-IN`) and `speechSynthesis` | Built into Chrome on Android | Voice SOS, Walk With Me, triage |
| Sound AI | **TensorFlow.js + YAMNet** in a Web Worker, audio from an `AudioWorklet` | On-device, 521 sound classes including Screaming, Gunshot, Television | Scream detection, false-alarm filter |
| OCR | **Tesseract.js** with `eng`, `tel`, `hin` language data (self-hosted) | On-device | MCP card, documents, number plates |
| QR | `qrcode` (make) + `BarcodeDetector` API with `html5-qrcode` fallback (scan) | | Lost-child QR, check-post pass |
| PDF | **pdf-lib** | Fill and create PDFs in the browser | Scheme forms, evidence dossier, complaint |
| Backend | **Supabase**: Postgres, Auth (phone OTP), Storage, Realtime, **pgvector**, Edge Functions | One service for data, files, search | Sync, reports, Sakhi RAG |
| Automation | **n8n** (already in use) | Visual workflows, timers, retries | SOS dispatch, escalation, summaries |
| LLM | **Claude API** called only from n8n or Edge Functions: `claude-sonnet-5-5` for Sakhi answers and incident summaries, `claude-haiku-5-5` for fast classification (scam check, triage wording) | Quality + speed; key never in the browser | Sakhi, summaries, scam check, Walk With Me replies |
| Embeddings | A multilingual embedding model (for example multilingual-e5) stored in pgvector | Telugu/Hindi/English search | Sakhi RAG |
| Messaging | Demo: `wa.me` links and `sms:` / `tel:` URIs. Production: WhatsApp Business Cloud API and an Indian SMS provider (MSG91 or Twilio) | Commercial SMS in India needs TRAI **DLT registration** of sender ID and templates | SOS alerts |
| Android | **Capacitor** + plugins (background geolocation, Bluetooth LE, foreground service) | Features the web cannot do (section 5.10) | Phase 4 |
| Testing | **Vitest** (logic), **Playwright** (pages, offline mode, phone viewport), Lighthouse (PWA) | | Section 14 |

### 2.2 Folder structure

```
MOTHER001/
  index.html                 app shell only
  vite.config.js
  .env.example               VITE_N8N_URL, VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_DEMO_MODE
  public/
    fonts/  icons/  models/yamnet/  tesseract/  data/
  src/
    main.js                  boot: load settings, i18n, router, service worker
    router.js                hash router + route table (section 4.3)
    config.js                env + DEMO_MODE
    styles/
      tokens.css  base.css  components.css  pages/*.css
    i18n/  en.json te.json hi.json
    core/                    shared services (section 5)
      storage.js  crypto.js  location.js  contacts.js  voice.js  notify.js
      alerts.js   offline-pack.js  n8n.js  supabase.js  permissions.js  settings.js
    ai/
      sound-worker.js  fusion.js  safety-score.js  ocr.js  scam-rules.js
    components/              ui building blocks (section 3.4)
    pages/
      home/  shield/  map/  mother/  yojana/  sakhi/  settings/
    data/                    JSON packs (section 11)
  docs/
  film/
```

### 2.3 How to split today's `script.js`

| New module | Move these functions |
|---|---|
| `pages/sakhi/journal.js` | `initializeMicrojournal`, `saveJournalEntry`, `loadJournalEntries`, `updateJournalHistory`, `analyzeSentiment`, `analyzeAdvancedSentiment` |
| `pages/map/heatmap.js` | `initializeHeatmap`, `initializeEnhancedHeatmap`, `addSafetyMarker`, `updateMapMarkers`, `updateMapStats`, `setupHeatmapControls`, `searchLocation` |
| `pages/sakhi/assistant.js` | `initializeAssistant`, `processUserMessage`, `generate*Response`, `detectIntent`, `detectEmotion` |
| `core/n8n.js` | `sendToN8NWebhook`, `sendUserMessageToN8N`, `sendEmergencyToN8N`, `sendThreatDetectionToN8N`, `sendSystemStatusToN8N`, `sendVoiceInputToN8N` |
| `ai/sound-worker.js` + `pages/shield/safe-mode.js` | `activateSafeMode`, `analyzeAudioForThreats`, `detectScreams`, `detectGunshots`, `detectLoudNoises`, `detectAggressiveSpeech`, `calibrateAudio`, `processAudio` |
| `core/alerts.js` + `pages/shield/sos.js` | `initializeSOS`, `triggerSOS`, `activateSOS`, `triggerAutomaticSOS`, `contactTrustedContacts`, `showEmergencyOptions`, `dismissEmergency` |
| `core/voice.js` | `initializeSpeechRecognition`, `startVoiceInput`, `stopVoiceInput`, `setSpeechLanguage` |
| `core/location.js` | `getCurrentLocation`, `getCurrentLocationForContext` |

---

## 3. Design system (copy the reference dashboard)

Open `design/ui-reference-dashboard.png`. Its look: a warm off-white page, white rounded cards with hairline borders, a
raspberry-red accent used sparingly, black pill controls, round avatars in pills, very large numbers with grey
decimals, hatched (striped) bars, and a left sidebar tree.

### 3.1 Tokens (`src/styles/tokens.css`)

```css
:root {
  /* colour */
  --bg: #f4f3f1;            /* page */
  --surface: #ffffff;       /* cards */
  --surface-2: #f7f7f6;     /* inner panels, inputs */
  --ink: #141414;           /* main text, black controls */
  --ink-2: #4a4a4f;         /* secondary text */
  --muted: #9b9ba1;         /* labels, decimals */
  --line: #ececec;          /* hairline borders */
  --accent: #e0245e;        /* raspberry: SOS, badges, active nav */
  --accent-soft: #fde8ee;
  --success: #18a473;  --success-soft: #e4f5ee;
  --warning: #f5a524;  --warning-soft: #fdf2dc;
  --info: #6e56cf;     --info-soft: #eeebfb;
  --dark-card: #141414;     /* highlight card, like "Best deal" */

  /* type */
  --font-ui: "Plus Jakarta Sans", "Noto Sans Telugu", "Noto Sans Devanagari", system-ui, sans-serif;
  --font-num: "Inter Tight", "Plus Jakarta Sans", sans-serif;
  --fs-xs: 12px; --fs-sm: 14px; --fs-md: 16px; --fs-lg: 20px; --fs-xl: 28px; --fs-2xl: 40px; --fs-hero: 56px;

  /* shape */
  --r-sm: 10px; --r-md: 16px; --r-lg: 24px; --r-xl: 32px; --r-pill: 999px;
  --shadow-card: 0 1px 0 rgba(0,0,0,.02), 0 8px 24px rgba(20,20,20,.05);
  --shadow-pop: 0 16px 40px rgba(20,20,20,.12);

  /* space (4-pt grid) */
  --s1: 4px; --s2: 8px; --s3: 12px; --s4: 16px; --s5: 24px; --s6: 32px; --s7: 48px;

  /* motion (from the motion-design skill) */
  --ease-out: cubic-bezier(.165, .84, .44, 1);     /* enter/exit */
  --ease-in-out: cubic-bezier(.645, .045, .355, 1); /* move/morph */
  --dur-1: 120ms; --dur-2: 180ms; --dur-3: 240ms; --dur-4: 300ms;
}
[data-theme="dark"] { --bg:#0f0f11; --surface:#17171a; --surface-2:#1e1e22; --ink:#f4f4f5; --ink-2:#c4c4ca; --muted:#7b7b84; --line:#26262b; }
@media (prefers-reduced-motion: reduce) { :root { --dur-1:0ms; --dur-2:0ms; --dur-3:0ms; --dur-4:0ms; } }
```

### 3.2 Typography rules

- Page title: `--fs-2xl`, weight 600, colour `--muted` (like "New report" in the reference).
- Big numbers: `--font-num`, `--fs-hero`, weight 700; decimals or units in `--muted` (`82` then `/100` in grey).
- Card labels: `--fs-sm`, `--ink-2`. Body: `--fs-md`. Never smaller than 12 px.
- Telugu and Hindi text needs about 1.15× line height; test every screen in `te`.

### 3.3 Motion rules

- Enter: opacity 0→1, `translateY(8px)`→0, scale .98→1, `--dur-3`, `--ease-out`. Exit is faster (`--dur-2`).
- Bottom sheets: slide up `--dur-4`. Toasts: `--dur-2`.
- No bounce on normal UI. The only exceptions are the SOS confirmation and "Reached safely".
- Respect `prefers-reduced-motion`.

### 3.4 Components (`src/components/`)

| Component | Looks like (reference) | Spec |
|---|---|---|
| `AppShell` | Whole frame | Desktop ≥1024px: icon rail (64px) + sidebar tree (260px) + content. Phone: top bar + content + bottom tab bar + menu drawer |
| `IconRail` | Round icons on the far left; active one is a raspberry circle | 48px circles, active = `--accent` with white icon |
| `SidebarTree` | "Dashboard › Shared with me › …" tree with + buttons and red count badges | Sections, collapsible groups, items, count badge (raspberry, white text) |
| `TopBar` | "+" button and avatar pills | Page title, trusted-contact avatar pills, language switch, SOS shortcut |
| `Card` | White, `--r-lg`, hairline border, `--shadow-card` | Padding 20px; header row (title + optional "Filters" pill) |
| `DarkCard` | "Best deal" black card | `--dark-card`, white text, star or arrow button |
| `StatNumber` | "$528,976.82" | Big number + grey part + delta badge (`+7.9%` in raspberry pill) |
| `Pill` / `AvatarPill` | "Armin A." pills | Height 40, `--r-pill`, border `--line`; avatar 28px circle with initials |
| `Badge` | Red "2", "7", "$27,335.09" | Raspberry filled, white text, `--fs-xs`, weight 700 |
| `Segmented` | "Revenue / Leads / W/L" | Black active pill with white text, others plain |
| `Toggle` | "Timeframe" black toggle | 44×24, black when on |
| `ListRow` | "Dribbble $227,459 43%" rows | Icon, label, value, grey % chip; 56px tall; whole row tappable |
| `HatchedBar` | Striped bars in the charts | CSS `repeating-linear-gradient(135deg, …)` for "planned / projected" values |
| `Sparkline` | "Sales dynamic" line | SVG polyline with a gradient under it |
| `BottomSheet`, `Modal`, `Toast` | Popups | White, `--r-xl` top corners, `--shadow-pop` |
| `Timeline` | Vaccination and escalation steps | Dots + lines + status badges |
| `ChatBubble` | Assistant and Walk With Me | User: `--ink` bubble, white text. App: `--surface-2` |
| `StatusTag` | Feature status | "Works today" / "Demo" / "Planned" (only in settings → About) |
| `EmptyState`, `Skeleton` | Loading/empty | Every list has both |

### 3.5 How each screen should look

Every page follows the reference layout:
1. Grey page title + one-line description.
2. A **hero row**: one big `StatNumber` or status, a delta `Badge`, and 2–3 small cards on the right (one may be a `DarkCard`).
3. A **pill row** (contacts, filters or categories, like the avatar pills with percentages).
4. A **grid of cards**: lists on the left, chart or map in the middle, a ranked list on the right (on phones these stack).

---

## 4. Navigation: every page is in the menu

### 4.1 Phone

- **Bottom tab bar** (5 tabs): Shield · Safe Map · Mother · Yojana · Sakhi. A floating raspberry **SOS** button sits
  above the bar on every screen (hold 3 s).
- **Menu drawer** (top-left button): the full sidebar tree below, so every page is one tap away.
- Each tab opens its overview page; the sub-pages appear as cards on the overview and in the drawer.

### 4.2 Desktop / tablet (≥1024 px)

Icon rail + sidebar tree exactly like the reference. "Starred" and "Recent" at the top hold the user's pinned and
recently used pages. Red badges show counts (missed check-ins, due vaccines, missing documents).

### 4.3 Route table (complete)

| Menu group | Page | Route | Features on the page |
|---|---|---|---|
| — | Home (dashboard) | `#/home` | Safety score, trusted contacts, today's reminders, quick actions, "Working today" status |
| **Shield** | Shield overview | `#/shield` | Cards for every Shield page, Safe Mode state |
| | SOS | `#/shield/sos` | Hold-to-SOS, agentic SOS, quick status of what was sent |
| | Voice SOS & code word | `#/shield/voice` | Voice SOS (te/hi/en), code-word setup and test |
| | Safe Mode (sound detection) | `#/shield/safe-mode` | Scream/danger detection, false-alarm filter, calibration, threat log |
| | Walk With Me | `#/shield/walk` | AI escort call, check-ins during the walk |
| | Fake call | `#/shield/fake-call` | Schedule or trigger a fake incoming call |
| | Trusted contacts & escalation | `#/shield/contacts` | Contacts, order of the escalation ladder, test alert |
| | Quick dial | `#/shield/helplines` | 112, 181, 1098, 1930, 108, 14416, 15100 |
| | Zero-signal mode | `#/shield/offline` | Trip timer, offline compass, SMS queue, Bluetooth relay, check-post QR pass |
| | Night drop & shelter | `#/shield/night-drop` | Request a safe drop or shelter bed |
| | Triggers | `#/shield/triggers` | Shake SOS, power-button SOS (Android), battery last-gasp, silent tap replies |
| | Accessibility | `#/shield/accessibility` | Deaf-friendly and blind-friendly SOS modes |
| **Safe Map** | Map | `#/map` | Heatmap, help-point layers, "Am I safe here?" score |
| | Report an incident | `#/map/report` | Text/voice report, category, severity |
| | Trips & cab watch | `#/map/trip` | Plate scan, route watch, deviation alerts, reached-safely |
| | Safer route | `#/map/route` | Route options ranked by safety |
| | Safe spaces | `#/map/safe-spaces` | 24×7 shops/pharmacies, sign-up form for shops |
| | Cyclone & flood | `#/map/disaster` | Alerts, relief shelters, priority list |
| | Lost-child QR | `#/map/child-qr` | Make the QR tag, scan page, scan history |
| **Mother** | Mother overview | `#/mother` | Child profile, next vaccine, mood, today's meal |
| | MatruKavach danger signs | `#/mother/danger-signs` | Voice/tap triage, 108 hand-off |
| | MCP card & vaccines | `#/mother/vaccines` | Card scan, timeline, reminders |
| | Manasu check-in | `#/mother/manasu` | Mood questions, Tele-MANAS hand-off |
| | Poshan Thali | `#/mother/nutrition` | Local budget meals |
| | ASHA link | `#/mother/asha` | Share status with ASHA worker |
| | Kids' safety mode | `#/mother/kids` | Safe-touch stories, safe adults, child SOS |
| **Yojana** | Scheme finder | `#/yojana` | Eligibility questions, results |
| | Scheme detail | `#/yojana/:id` | Benefits, documents checklist, how to apply, official link |
| | My applications | `#/yojana/applications` | Filled forms (PDF), status |
| **Sakhi & Vault** | Sakhi assistant | `#/sakhi` | Chat with sourced legal/scheme answers (the current assistant) |
| | Safety journal | `#/sakhi/journal` | The current microjournal |
| | Complaint drafter | `#/sakhi/complaint` | Drafts for police, OSC, POSH, PWDVA |
| | Scam checker | `#/sakhi/scam` | Describe or paste a message, get a verdict |
| | Missing-child pack | `#/sakhi/missing-child` | One-tap pack for police and 1098 |
| | Online harassment help | `#/sakhi/online-harm` | Morphed photos, takedown steps |
| | Tracker scan | `#/sakhi/tracker-scan` | Unknown Bluetooth tracker scan (Android) |
| | DV safety plan | `#/sakhi/safety-plan` | Escape checklist, Protection Officer, shelters |
| | Vault | `#/vault` | Hidden vault, evidence, dossier export |
| **Settings** | Profile & language | `#/settings` | Name, language, medical info, theme |
| | PINs & disguise | `#/settings/security` | Real PIN, duress PIN, calculator disguise on/off |
| | Offline pack | `#/settings/offline` | Download district pack, last update |
| | Permissions | `#/settings/permissions` | Mic, location, notifications, motion |
| | Demo mode | `#/settings/demo` | Test number, simulators |
| | About & feature status | `#/settings/about` | Every feature with its status |
| (hidden entry) | Calculator disguise | `#/calc` | Only when disguise is on; the real app opens after the PIN |

---

## 5. Shared services (`src/core/`) — build these before the pages

### 5.1 `storage.js` (Dexie / IndexedDB)

Stores: `settings`, `contacts`, `journal` (encrypted), `reports`, `incidents`, `trips`, `checkins`, `helpPoints`,
`schemes`, `applications`, `children`, `vaccines`, `moods`, `vault` (encrypted), `smsQueue`, `threatLog`.
Migrate the two existing localStorage keys (`mother001_journal_entries`, `mother001_threat_logs`) on first run.

### 5.2 `crypto.js`

`deriveKey(pin, salt)` with PBKDF2-SHA-256 → AES-GCM key; `encrypt(obj)` / `decrypt(blob)`; `sha256(file)`.
The key lives only in memory while the vault is unlocked. The duress PIN derives a different key that opens a decoy
store and calls `alerts.silent()`.

### 5.3 `location.js`

One GPS service for every page: `watch()` with `enableHighAccuracy`, the last fix cached in memory and IndexedDB,
`distanceTo(point)` (haversine), `bearingTo(point)`, and `onChange(cb)`. GPS works without internet. While an SOS is
active it streams a fix every 5 s to n8n (or queues it).

### 5.4 `contacts.js`

Trusted contacts with order (ladder), relation, phone, WhatsApp yes/no, and a test-alert button.

### 5.5 `voice.js`

`listen({lang, keywords, onMatch})` with `SpeechRecognition` (continuous; restart when it ends) and `speak(text, lang)`
with `speechSynthesis` (choose a `te-IN` / `hi-IN` voice if installed). Keyword matching is fuzzy: lowercase,
transliteration-tolerant (for example "kapadandi", "kaapaadandi", "కాపాడండి"). Note: Chrome's recognition needs
internet; offline it falls back to sound detection and buttons.

### 5.6 `alerts.js` — the SOS engine

```
trigger({source, silent=false})
  1. create incident {id, startedAt, source, location}
  2. start recording (MediaRecorder: audio, plus video if allowed), upload in 5-second chunks (5.7)
  3. notify contacts: WhatsApp (wa.me link / API), SMS (sms: URI / API) — message ≤ 140 chars + map link
  4. call 112 (tel: link; in DEMO_MODE the test number)
  5. stream location every 5 s
  6. POST to n8n /sos with the incident; n8n runs the escalation ladder and the AI summary (section 8)
  7. if offline: put the SMS in smsQueue and start offline mode (5.8)
silent: no screen change, no sound, same steps
cancel(pin): real PIN cancels; duress PIN looks like cancel but keeps going
```

### 5.7 Evidence upload

`MediaRecorder` with `timeslice: 5000`; every chunk is hashed (SHA-256), saved in the vault, and uploaded to Supabase
Storage when online. The hash list is stored with the incident.

### 5.8 `offline-pack.js`

Downloads the district pack: help points JSON, helplines, schemes, danger signs, map tiles for the city centre and the
Araku road at zoom 12–15 (keep the tile count small and respect the OpenStreetMap tile policy, or use a tile provider
that allows offline caching). Shows "last updated" in Settings.

### 5.9 `config.js` and Demo mode

`DEMO_MODE` (from env and a Settings switch). When on: every `tel:`/`sms:`/WhatsApp goes to `DEMO_PHONE`, a banner
"Demo mode" shows at the top, and simulators (offline, BLE relay, cab deviation, check-post scan) are enabled.

### 5.10 Web vs Android (be honest in the UI)

| Capability | Web (PWA) | Needs Android (Capacitor) |
|---|---|---|
| GPS, compass bearing, maps offline | Yes | — |
| Microphone sound detection | Yes, while the app is open | Background / screen-off listening (foreground service, type `microphone`) |
| Shake detection | Yes (`DeviceMotionEvent`) | — |
| Battery level | Yes in Chrome (`navigator.getBattery`) | — |
| Send SMS silently | No (opens SMS app) | Yes, but Google Play only allows SMS permission for default SMS apps; use a server SMS API instead |
| Auto-call 112 | No (opens dialer) | Opens dialer too; real auto-call needs special permission |
| Power-button presses | No | Yes (screen on/off broadcasts in a foreground service) |
| Bluetooth relay (advertise) | No | Yes (BLE advertising plugin) |
| Tracker scan | No | Yes (BLE scan) |
| Background geofencing | No | Yes (background geolocation plugin) |
| Detect fake GPS | Heuristics only | `Location.isMock()` |

---

## 6. Feature build specs — Shield

Each feature: **Page**, **What the user sees**, **How to build**, **Data**, **Demo mode**, **Done when**.

### 6.1 Hold-to-SOS (works today)
- **Page:** floating SOS button everywhere; `#/shield/sos`.
- **User sees:** a raspberry ring fills for 3 s while held; then the SOS status sheet lists each action with a tick.
- **Build:** pointerdown starts a 3 s timer with a CSS ring (`conic-gradient`); pointerup before 3 s cancels; then
  `alerts.trigger({source:'button'})`. Haptic `navigator.vibrate([60,40,60])`.
- **Done when:** a quick tap does nothing; a 3 s hold shows the status sheet; DEMO_MODE contacts receive the message.

### 6.2 Voice SOS in Telugu, Hindi, English (English works today)
- **Page:** `#/shield/voice`.
- **Build:** `voice.listen({lang, keywords:{te:['kapadandi','కాపాడండి'], hi:['bachao','बचाओ'], en:['help me']}})`.
  Require the keyword twice within 4 s **or** once plus a scream from the sound model (avoids false triggers).
- **Done when:** saying the keyword in each language triggers SOS; normal talk does not.

### 6.3 Silent decoy PIN (works today)
- **Page:** `#/settings/security`; used in the cancel dialog and on the calculator.
- **Build:** see 5.2/5.6. The duress PIN shows "SOS cancelled" but calls `alerts.trigger({silent:true})`.

### 6.4 One trigger, many actions (agentic SOS)
- **Page:** the SOS status sheet.
- **Build:** 5.6. The sheet shows five rows (WhatsApp, SMS, 112, Recording, Live location) that tick as each step
  resolves; failures show a retry button.
- **Done when:** all five rows tick in DEMO_MODE; with the network off, SMS shows "Queued".

### 6.5 Scream and danger-sound detection (Safe Mode) (works today, upgrade)
- **Page:** `#/shield/safe-mode`.
- **Build:** keep today's frequency logic as the fallback. Add YAMNet in `ai/sound-worker.js`: `AudioWorklet` → 16 kHz
  mono frames of 0.975 s → model → class scores. Watch the classes named "Screaming", "Shout", "Yell", "Crying,
  sobbing", "Gunshot, gunfire", "Glass", "Shatter" (look them up by name in `yamnet_class_map.csv`).
- **Done when:** the live meter reacts; a scream recording sets "Sound" to true.

### 6.6 Smart false-alarm filter
- **Page:** inside Safe Mode; explained on a card.
- **Build (`ai/fusion.js`):**
  ```
  sound  = max(scream classes) ≥ 0.5 for 2 of the last 3 frames
  speakerPenalty = YAMNet "Television" or "Radio" or "Music" score ≥ 0.3, or the phone itself is playing media
  repeated = more than 3 scream events in 5 min at similar loudness  → likely a movie
  motion = accelerometer magnitude spike > 2.5 g, or running cadence, or phone falling (free-fall < 0.3 g then impact)
  context = night (21:00–05:00) or safety score < 45 or off planned route or away from home
  signals = sound(and not speakerPenalty and not repeated) + motion + context
  if signals ≥ 2 → 10-second countdown (vibrate, full-screen) → SOS unless real PIN entered
  ```
  Optional voice enrolment: store an average MFCC profile of the user's voice; a scream that matches adds weight.
  Calibration (existing `calibrateAudio`) learns home noise. Festival mode: during Diwali/Sankranti dates, "Gunshot" alone never counts.
- **Done when:** a TV scream with the phone still at home → "Ignored: speaker audio"; a scream + shaking phone at night → countdown.

### 6.7 Code-word SOS
- **Page:** `#/shield/voice` (set the sentence, test it).
- **Build:** the user records/types a sentence; `voice.listen` matches it fuzzily (≥ 80 % token match). Match →
  `alerts.trigger({silent:true, source:'codeword'})`. Nothing changes on screen.
- **Done when:** saying the sentence sends a silent SOS; the screen stays unchanged.

### 6.8 Fake incoming call
- **Page:** `#/shield/fake-call`; also a quick action on Home.
- **Build:** a full-screen "incoming call" page styled like the phone's dialer (name, photo, Accept/Decline),
  ringtone audio, vibration pattern. On Accept, play a pre-recorded Telugu voice track (record 3 versions:
  Amma, Anna, office) and show a call timer. Trigger now or after 10 s / 30 s / 1 min.
- **Done when:** the call rings on time and the voice plays after Accept.

### 6.9 AI escort call — Walk With Me
- **Page:** `#/shield/walk`.
- **Build:** start → choose destination (or home) → the app speaks a short line every 45–90 s
  (`voice.speak`) and listens for a reply (`voice.listen`). Lines come from n8n (LLM, short and calm, in the chosen
  language) with a local fallback list. No reply → "Sravani?" → "Are you okay? Say 'I'm fine'" → two missed → alert
  family via the escalation ladder. Code word works during the walk. Earbuds recommended.
- **Done when:** a full walk can be simulated; staying silent for two prompts sends the alert.

### 6.10 Contact escalation ladder
- **Page:** `#/shield/contacts`.
- **Build:** n8n workflow `sos-escalation`: send to contact 1 with an "I'm on it" link (a Supabase row update);
  Wait 2 min; if not acknowledged → contact 2 → contact 3 → 112 (production: through an approved service; demo: test
  number). The app shows the ladder live (Supabase Realtime on `incidents`).
- **Done when:** with nobody tapping "I'm on it", the alert moves down the ladder every 2 minutes.

### 6.11 Silent tap replies
- **Page:** inside the SOS status sheet ("Answer questions silently").
- **Build:** a full-screen tap area; questions come from responders (n8n → Realtime) or a fixed list; 1 tap = yes,
  2 taps within 600 ms = no; the phone vibrates once for yes, twice for no; answers are added to the incident.

### 6.12 Snatch-proof evidence
- See 5.7. The status sheet shows "Evidence: 12 chunks saved".

### 6.13 Quick-dial helplines
- **Page:** `#/shield/helplines`.
- **Data:** `data/helplines.json`: 112 Emergency, 181 Women Helpline, 1098 Childline, 1930 Cyber Crime, 108 Ambulance,
  14416 Tele-MANAS, 15100 NALSA legal aid. Each row: name, number, what it is for, languages. `tel:` links.

### 6.14 Shake / power-button SOS
- **Page:** `#/shield/triggers`.
- **Build:** web: `DeviceMotionEvent`, 3 shakes > 2.5 g within 1.5 s → countdown. Android: power button 5× in 3 s.

### 6.15 Battery last-gasp
- **Build:** `navigator.getBattery()`; at ≤ 5 % (once per charge cycle) send the last location and route to contacts.

### 6.16 Night drop & safe-shelter request
- **Page:** `#/shield/night-drop`.
- **Build:** form (where are you, where to, people, need a bed?) → nearest open shelter from help points → request goes
  to n8n (to a partner phone number or email in production). The trip is logged before it starts (6.17 / 7.3).

### 6.17 Zero-signal failover (five layers)
- **Page:** `#/shield/offline`.
- **Build:**
  1. **Arrival timer:** before the trip set expected arrival; the server (n8n Wait node) alerts contacts if no
     check-in by ETA + 10 min. Works even if the phone is offline, because the timer runs on the server.
  2. **Offline compass:** nearest staffed help point from the offline pack; distance + bearing (5.3) and the device
     heading (`deviceorientationabsolute`) → an arrow.
  3. **SMS retries:** a 140-character SOS (name, lat/long, time, "SOS") in `smsQueue`; retry when `online` event or
     every 30 s (Android sends directly; web opens the SMS app).
  4. **Bluetooth relay:** Android only; web shows a simulator in Demo mode.
  5. **Check-post QR pass:** a QR with trip details (name, vehicle, from/to, ETA, contact) that check-post staff scan.
- **Done when:** with network off, the compass points correctly and the SMS waits in the queue, then sends when back online.

### 6.18 Accessibility SOS
- **Page:** `#/shield/accessibility`.
- **Build:** deaf mode: flashing screen + vibration alerts, text-only SOS with a typed message; blind mode: all
  screens readable with screen readers (labels on every control), voice-guided SOS, large hit targets.

---

## 7. Feature build specs — Safe Map

### 7.1 Safety heatmap (works today, fix the city)
- **Page:** `#/map`.
- **Build:** Leaflet + Leaflet.heat. Weight of a report = severity × e^(−age_hours / 72). Reports older than 30 days are
  hidden. Filters as pills (All, Safe, Unsafe, Danger, Last 24 h). Data from Supabase `reports` + local reports.

### 7.2 Help-point layers (offline)
- **Build:** layer toggles as pills: One Stop Centre, police, night shelters, 24×7 PHCs, Anganwadis, check-posts,
  safe spaces. Data from the offline pack (`data/help-points-vizag.json`, section 11).

### 7.3 "Am I safe here?" score
- **Build (`ai/safety-score.js`):**
  ```
  score = 100
        − 25 × night(t)                       // 1 between 21:00 and 05:00, ramps at the edges
        − min(30, 6 × Σ recentReportWeight within 500 m)
        − min(20, 8 × km to nearest staffed help point)
        − 10 × isolated                        // > 150 m from a main road (offline road data) or no reports/users around
        − 10 × (signal weak or battery < 15 %)
        − 25 × offRoute
  clamp 0..100;  ≥ 65 green, 45–64 amber, < 45 red
  ```
  Show the number big (`StatNumber`) with the reasons listed under it. Red → start check-ins (7.4) and raise Safe Mode sensitivity.

### 7.4 Safety check-ins
- **Build:** every 3 min in red zones: notification + in-app sheet "Are you okay?" with a big "I'm fine" button and voice
  reply. Two missed → escalation ladder (6.10) with a 10 s audio clip.

### 7.5 AI incident summary for police
- **Build:** n8n receives the incident (location trail, missed check-ins, sound events, route) → Claude
  (`claude-sonnet-5-5`) with a fixed template:
  ```
  Write a factual incident summary for emergency responders in <=8 short lines.
  Fields: Who, Where (place name + lat/long), When, What was detected, Route, Last check-in, Shared with.
  Use only the data given. If a field is unknown write "unknown". No guesses, no advice.
  ```
  The summary is attached to every alert and shown on the incident page.

### 7.6 Reached-safely alerts and unusual stops
- **Build:** geofences around home/work/college (radius 100 m). Entering home after a trip → "Reached home safely"
  to contacts. Stationary > 15 min at an unknown place between 22:00 and 05:00 → check-in. Web: while the app is open;
  Android: background.

### 7.7 Cab and auto watch
- **Page:** `#/map/trip`.
- **Build:** scan the plate with the camera → Tesseract.js → clean the text → validate with
  `^[A-Z]{2}\s?\d{1,2}\s?[A-Z]{1,3}\s?\d{4}$` (or BH series `^\d{2}\s?BH\s?\d{4}\s?[A-Z]{1,2}$`); allow manual edit.
  Save trip (plate, from, to, planned route from OSRM or a routing API, ETA). Watch: distance from the planned
  polyline > 300 m for 2 fixes, or stopped > 2 min outside traffic → check-in; no answer → escalation. Share trip link with contacts.

### 7.8 Safer route
- **Build:** get 2–3 alternative routes (OSRM / GraphHopper), score each segment with the safety score inputs
  (reports, help points nearby, main road); show "Safer" and "Fastest" with minutes difference.

### 7.9 24×7 safe spaces
- **Build:** a sign-up form for shops (name, address, hours, phone, photo); admin approval in Supabase; shown as a layer.

### 7.10 Cyclone and flood mode
- **Build:** a cyclone alert feed (from official IMD/APSDMA bulletins entered by an admin or a feed if available) →
  banner + nearest relief shelters; pregnant women and newborns registered in the Mother tab are flagged "priority" in the
  shared list (only with consent).

### 7.11 Lost-child QR (BalaSuraksha)
- **Page:** `#/map/child-qr`.
- **Build:** a QR with a link `https://<app>/found/<random-id>` (no personal data in the QR). The scan page asks the
  finder to share location and press "Notify parent" → push/SMS to the parent with the scan location.

### 7.12 Fake report and fake GPS checks
- **Build:** a report counts only if the reporter's last GPS fix was within 300 m in the last 30 min; an area turns red only
  with reports from ≥ 2 different users; rate limit 5 reports/day/user; trust score per user. Fake GPS: on web flag
  impossible speeds (> 200 km/h between fixes) and constant accuracy values; Android uses `isMock()`.

---

## 8. Feature build specs — Mother

### 8.1 MatruKavach danger-sign check
- **Page:** `#/mother/danger-signs`.
- **Data (`data/danger-signs.json`, have a health professional review it):** pregnancy — heavy bleeding, severe headache
  or blurred vision, fits, high fever, severe belly pain, baby moving less, swelling of face/hands; newborn — not feeding,
  fits, fast breathing, chest drawing in, fever or very cold, very sleepy/floppy, yellow palms/soles.
- **Build:** checklist by tap or voice (match spoken words to signs with a keyword list per language). Any sign → red
  card "Danger sign · see a doctor now" + **Call 108** + nearest 24×7 PHC from help points. Always show: "This is not a diagnosis."

### 8.2 MCP card scan and vaccination timeline
- **Page:** `#/mother/vaccines`.
- **Build:** camera → Tesseract (`eng+tel`) → find the child's date of birth and filled vaccine dates; the user confirms.
  Build the timeline from the National Immunization Schedule (`data/vaccines.json`; verify against the current MoHFW
  schedule): birth (BCG, OPV-0, Hep-B birth dose), 6 weeks, 10 weeks, 14 weeks, 9–12 months, 16–24 months, 5–6 years.
  Reminders 2 days and on the day (notification + voice in the chosen language). Hatched bars for upcoming doses.

### 8.3 Manasu — postpartum mood check-in
- **Build:** a short weekly questionnaire (use a validated screening tool such as EPDS with the publisher's terms in mind)
  shown as friendly cards; high score or a self-harm answer → immediate Tele-MANAS 14416 button and a trusted contact.

### 8.4 Poshan Thali
- **Build:** `data/meals.json` with local AP/Telangana meals for pregnancy and breastfeeding (budget per day, ingredients,
  iron/protein sources). Weekly plan; mark eaten.

### 8.5 ASHA link
- **Build:** the mother saves her ASHA worker's number; "Share status" sends next due vaccine, last danger-sign check
  and due date by WhatsApp/SMS. Later: ASHA dashboard (section 12).

### 8.6 Kids' safety mode
- **Build:** a child-safe area: 5 short voice stories (safe/unsafe touch, saying no, telling a safe adult) in te/hi/en,
  a "my safe adults" list with photos, and one big SOS button that alerts the parent.

---

## 9. Feature build specs — Yojana

### 9.1 Scheme finder
- **Page:** `#/yojana`.
- **Data (`data/schemes.json`):** each scheme: id, name (te/hi/en), level (central/state), who qualifies (rules), benefits,
  documents, how to apply, official link, last verified date. Start with PMMVY, Janani Suraksha Yojana, Sukanya Samriddhi
  Yojana, Mission Vatsalya, Mission Shakti (One Stop Centre, 181), NALSA free legal aid; add Andhra Pradesh and Telangana
  schemes **only from official government pages**, with the link stored.
- **Build:** questions one per card (pregnant? child's age and gender? income? state? BPL card?); a rule engine evaluates
  each scheme's `eligibility` (JSON logic); results sorted "Eligible", "Maybe", "Not eligible" with reasons.

### 9.2 Document checklist
- **Build:** per scheme, the list of documents; the user ticks what she has or scans it (stored in the vault); missing
  ones in raspberry. A red badge on the menu counts missing documents.

### 9.3 Application form filler
- **Build:** official forms as PDFs in `public/forms/`; field mapping JSON per form; values from the profile + OCR;
  pdf-lib fills and saves a PDF to the vault. Telugu labels on a separate helper sheet if the form is English-only.

---

## 10. Feature build specs — Sakhi & Vault

### 10.1 Safety journal (works today)
- **Page:** `#/sakhi/journal`. Restyle only; keep logic. Entries encrypted at rest (5.2); each entry gets a SHA-256 hash.

### 10.2 Sakhi assistant with sources (chat works today)
- **Page:** `#/sakhi`.
- **Build:** keep the n8n chat. Add RAG: corpus of official texts (PWDVA 2005, POSH Act 2013, POCSO 2012, the relevant
  parts of BNS 2023 and BNSS 2023, Dowry Prohibition Act 1961, Prohibition of Child Marriage Act 2006, IT Act sections on
  privacy and obscene content, BSA 2023 section 63, and the scheme pages) → chunks of ~500 tokens with section numbers →
  embeddings in pgvector. n8n: embed question → top 6 chunks → Claude with the rule "answer only from these sources;
  cite the act and section; if the sources do not answer, say so and suggest 181/15100". Show each source as a chip.
- **Done when:** every answer has at least one source chip, or says it does not know.

### 10.3 Complaint drafter
- **Page:** `#/sakhi/complaint`.
- **Build:** pick type (police complaint, One Stop Centre, POSH internal committee, PWDVA application to the Protection
  Officer) → guided questions → Claude drafts in Telugu and English from the answers and selected journal entries →
  editable → PDF (pdf-lib) → share. Label: "Draft — check before submitting."

### 10.4 Scam / "digital arrest" call checker
- **Page:** `#/sakhi/scam`.
- **Build:** first local rules (`ai/scam-rules.js`): mentions of CBI/police/customs/courier + arrest + payment/UPI/gift
  card/stay on video call/secrecy → "Scam" with reasons. Then optional `claude-haiku-5-5` check via n8n for unclear
  cases. Result card: verdict, the red flags found, buttons "Call 1930" and "Report on cybercrime.gov.in".

### 10.5 Missing-child first-hour pack
- **Build:** child profiles (photo, age, height, marks) stored ahead of time; one tap → pick clothes today → last known
  location → a shareable card image + text for police/1098 + WhatsApp share.

### 10.6 Online harassment and morphed-photo help
- **Build:** step-by-step page: save evidence (screenshots → vault with hash), report on cybercrime.gov.in and 1930,
  platform takedown links, StopNCII guidance for intimate images, and emotional support (14416).

### 10.7 Hidden tracker scan (Android)
- **Build:** BLE scan for known tracker advertisement patterns; a device seen at 3+ different places over 30 min → alert
  with "how to find it". Web shows an explanation and a link to the Android app.

### 10.8 Domestic violence safety plan
- **Build:** checklist (documents, money, medicines, phone charger, spare keys), safe contacts, local Protection Officer and
  shelter numbers (help points), code word with a neighbour. Stored only inside the vault.

### 10.9 Calculator-disguised vault
- **Page:** `#/calc` and `#/vault`.
- **Build:** Settings switch "Disguise as calculator" changes the PWA icon/name (separate manifest) and opens `#/calc`. A
  working calculator; typing the real PIN followed by `=` opens the vault; the duress PIN opens the decoy and sends a
  silent SOS. Vault lists journal entries, recordings, scans, forms with their hashes. Auto-lock after 60 s in background.

### 10.10 Tamper-proof evidence dossier
- **Build:** select items → PDF with a cover page (owner, date range), each item's date, time, location and SHA-256, the
  hash of the whole bundle, and a blank template for the electronic-evidence certificate under BSA 2023 section 63
  (to be completed and signed by the person producing it). Files attached in a ZIP.

---

## 11. Data packs to prepare (`src/data/`)

| File | Fields | Source / rule |
|---|---|---|
| `help-points-vizag.json` | id, type, name (te/en), lat, lng, phone, hours, staffed24x7, source, verified_on | **Verify every entry** with the official site or by phone; nothing unverified ships |
| `helplines.json` | number, name, purpose, languages | Official helpline lists |
| `schemes.json` | see 9.1 | Official scheme pages only, with link and date |
| `danger-signs.json` | id, group (pregnancy/newborn), text te/hi/en, keywords te/hi/en | MCP card / health expert review |
| `vaccines.json` | dose, age_days_min, age_days_max, notes | MoHFW National Immunization Schedule (current version) |
| `meals.json` | name, ingredients, cost, nutrients, stage | Nutritionist review |
| `scam-patterns.json` | pattern, words, explanation | Cyber-crime advisories |
| `legal-corpus/` | act, section, text, language | Official gazette / India Code |
| `demo-reports.json` | lat, lng, category, severity, time | Clearly marked synthetic, Visakhapatnam coordinates |

---

## 12. Backend (Supabase + n8n)

### 12.1 Tables (all with Row Level Security: a user sees only her rows; contacts see only incidents shared with them)

```
profiles(id, name, phone, language, medical_notes, created_at)
contacts(id, user_id, name, phone, relation, order, whatsapp)
incidents(id, user_id, started_at, source, status, summary, last_lat, last_lng, ack_by, ack_at)
incident_events(id, incident_id, t, kind, data)          -- location, sound, checkin, tap_reply, chunk_hash
trips(id, user_id, plate, from, to, route_geojson, eta, status)
checkins(id, user_id, due_at, answered_at, trip_id)
reports(id, user_id, lat, lng, category, severity, text, created_at, trust)
help_points(id, type, name, lat, lng, phone, hours, staffed24x7, source, verified_on)
safe_spaces(id, owner_phone, name, lat, lng, hours, approved)
children(id, user_id, name, dob, gender)
vaccine_doses(id, child_id, dose, due_on, given_on)
applications(id, user_id, scheme_id, status, pdf_path)
child_qr(id, user_id, child_id, token)  qr_scans(id, token, lat, lng, at)
legal_chunks(id, act, section, lang, text, embedding vector)
```

### 12.2 n8n workflows

| Workflow | Trigger | Steps |
|---|---|---|
| `sos-dispatch` | POST `/sos` | Validate shared secret → write incident → WhatsApp/SMS to contact 1 → start `sos-escalation` → AI summary |
| `sos-escalation` | sub-workflow | Wait 2 min → if not `ack_by` → next contact → … → 112 (production: approved service) |
| `incident-summary` | on new events | Claude summary (7.5) → update `incidents.summary` → send to acknowledged contact |
| `trip-watch` | POST `/trip/start` | Wait until ETA + 10 min → if no check-in → alert |
| `checkin-timeout` | POST `/checkin/due` | Wait 3 min → if unanswered twice → escalate |
| `assistant` | existing `imahere` webhook | Add RAG (10.2) |
| `walk-with-me` | POST `/walk/line` | Claude short line in the chosen language; fallback list |
| `scam-check` | POST `/scam` | Haiku classification with reasons |

---

## 13. Build order (each phase ends with everything working)

| Phase | Work | Done when |
|---|---|---|
| **0. Clean-up** | Vite project, move code into modules (2.3), self-host fonts/icons/Leaflet, fix bugs (1.3), DEMO_MODE | App runs from `npm run dev`; old features still work |
| **1. Design system + shell** | Tokens, components (3.4), AppShell, bottom tabs, menu drawer, desktop sidebar, router with **all routes** (4.3) — pages may start as styled placeholders with their real content | Every menu item opens a styled page; phone and desktop layouts match the reference |
| **2. Core services** | storage, crypto, location, contacts, voice, alerts, offline pack, n8n, settings | SOS works end to end in DEMO_MODE; data survives reload |
| **3. Shield** | 6.1–6.18 (web parts + simulators) | Each Shield page passes its "Done when" |
| **4. Safe Map** | 7.1–7.12 | Map centred on Visakhapatnam; score, check-ins, trip watch work |
| **5. Mother + Yojana** | 8.x, 9.x with reviewed data | Triage, timeline, schemes, PDF work |
| **6. Sakhi & Vault** | 10.x | Vault, disguise, RAG answers with sources |
| **7. Backend + n8n** | 12.x | Escalation ladder and summaries run on the server |
| **8. Android (Capacitor)** | Background mic, power button, BLE, geofences | Native-only features work on a real phone |
| **9. Polish** | Telugu/Hindi everywhere, accessibility, Lighthouse PWA ≥ 90 | Section 14 checklist passes |

---

## 14. Testing checklist

- [ ] Every route in 4.3 opens from the menu on phone (390×844) and desktop (1440×900).
- [ ] Every page in `te`, `hi`, `en` — no clipped Telugu text.
- [ ] DevTools → Offline: SOS queues SMS, compass works, help points and map tiles load, vault opens.
- [ ] Microphone and location permissions denied → clear message and a working fallback.
- [ ] HTTPS (required for mic, motion, camera) — test with `npm run dev -- --https` or a tunnel.
- [ ] DEMO_MODE on: no real emergency number is ever opened.
- [ ] False-alarm test: TV scream → ignored; scream + shake at night → countdown.
- [ ] Escalation test: nobody acknowledges → ladder advances every 2 min.
- [ ] Vault: real PIN opens; duress PIN opens decoy and sends silent SOS; auto-lock.
- [ ] Sakhi: 10 test questions each show a source chip or "I don't know".
- [ ] Lighthouse: PWA, accessibility ≥ 90; tap targets ≥ 44 px; contrast AA.
- [ ] Unit tests (Vitest) for fusion.js, safety-score.js, scam-rules.js, plate regex, crypto round-trip.

## 15. Demo film (`film/`)

- Full film: `film/out/MOTHER001_full_film.mp4` (3:15, all features). 90-second cut: `film/out/MOTHER001_film_90s.mp4`.
- How it is built and re-rendered: `film/README.md`.
- **Pending (not done yet):** restyle the film to this design system and shorten it to about 2:15. Measured problems:
  in most 2D scenes the frame stands still for 60–80 % of the scene, and every cut dips to black, which reads as lag.
  Planned fixes: constant slow camera/parallax motion in every scene, 0.4 s crossfades instead of black dips, shorter
  scenes, the app screens redrawn in the dashboard style, nicer 3D people and phone (bloom, studio lighting, rounded phone
  model; the add-ons are already copied into `film/lib/addons/`, fonts into `film/assets/fonts/`), and real CC0 sound
  effects (already decoded into `film/build/sfx/`; credits in the skills pack `sound-effects/TOP-PICKS.md`).
- Skills pack used for the film: `C:\Users\cherr\Downloads\skills.zip` (motion-design, apple-launch-film, sound-effects).

## 16. Privacy, safety and legal notes

- Collect the minimum: location only during SOS, trips, missed check-ins. Say this on the permission screens.
- Health features give guidance, not diagnosis; always point to a doctor or 108.
- Legal answers cite sources and say "This is information, not legal advice"; offer 15100 / NALSA.
- Commercial SMS in India needs DLT registration; WhatsApp alerts need approved templates.
- Help points, schemes and helplines must carry a "last verified" date; re-verify before any public launch.
- Children's data: no personal details in QR codes; the parent controls all child data.
- Never ship demo data as real; label it "Demo data" on screen.

## 17. Glossary

| Term | Meaning |
|---|---|
| OSC | One Stop Centre (Sakhi) for women affected by violence |
| MCP card | Mother & Child Protection card given at registration of pregnancy |
| ASHA | Accredited Social Health Activist (village health worker) |
| PMMVY | Pradhan Mantri Matru Vandana Yojana (maternity benefit) |
| PWDVA | Protection of Women from Domestic Violence Act, 2005 |
| BNS / BNSS / BSA | Bharatiya Nyaya Sanhita / Nagarik Suraksha Sanhita / Sakshya Adhiniyam, 2023 |
| YAMNet | A pre-trained sound classification model (521 classes) |
| RAG | Retrieval-augmented generation: answer using retrieved source text |
| DLT | TRAI's registration system for commercial SMS in India |
| PWA | Progressive Web App: installable, works offline |
