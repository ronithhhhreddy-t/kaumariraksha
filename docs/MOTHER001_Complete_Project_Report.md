# MOTHER:001 — Complete Project Report

**Safety, maternal-care and welfare companion for women and children · Pilot: Visakhapatnam, Andhra Pradesh**
**Protect · Locate · Nurture · Empower** — Telugu, Hindi and English, voice-first, works offline.

| | |
|---|---|
| Report date | 24 November 2026 |
| App version | 2.0.0 (`package.json`) |
| Project folder | `MOTHER001/` (not a git repository: there is no version history) |
| What this report is for | Hand the whole project (problem, solution, what is built, what is not, the evidence) to a person or an AI agent who decides what to do next |
| Built from | The source code, a fresh test run and build today, `README.md`, `docs/IMPLEMENTATION_GUIDE.md`, `MOTHER001_Feature_Document.md`, `docs/MOTHER001_Project_Document`, `docs/DATA_VERIFICATION.md`, the project memory, and all three earlier Claude sessions on this project |

> **How to read the status labels.** **BUILT** = works today in the web app. **SIMULATED** = works on stage through a clearly labelled simulator (the real version needs a phone app, a server or a paid service). **PARTIAL** = some of it works. **NOT BUILT** = designed only. Every claim below was checked against the code.

---

## 1. One-page summary

MOTHER:001 is a Progressive Web App (installable, works offline) that brings together three things women and children in India need, so the app gets used every day and is already set up when an emergency happens:

1. **Emergency help that works where other panic apps fail**: voice SOS in Telugu, Hindi and English, sound detection with a false-alarm filter, a five-layer zero-signal mode, a duress PIN and a calculator disguise.
2. **Daily care for mothers and babies**: danger-sign checks, a vaccination timeline with reminders, a postpartum mood check-in, local budget meals, a link to the ASHA worker.
3. **Rights and welfare**: a scheme finder with eligibility rules, document checklists, sourced legal answers, complaint drafts and a scam checker.

**Where it stands today (24 Nov 2026)**

| Item | State |
|---|---|
| App | Rebuilt on 24 Nov 2026 as a Vite + vanilla JavaScript PWA. 47 routes: 44 pages in the menu, plus 3 hidden pages (scheme detail, calculator disguise, the lost-child finder page) |
| Page status (from `src/routes.js`) | 38 pages **work today**, 5 work with a **labelled simulator**, 1 **needs the Android app** |
| Tests | **28 of 28 unit tests pass** (Vitest, run today) |
| Production build | **Builds cleanly** today (`vite build`, 0.8 s, main bundle 236 kB / 72 kB gzipped) |
| Browser check (rebuild session) | Every page loaded with no console errors; SOS, false-alarm filter, calculator disguise, map and scheme finder tested by hand; no sideways scrolling on a phone |
| Security review | Done in the rebuild session; 4 problems found and fixed (section 11) |
| Data verification | Two passes against official government pages only. All 7 helplines and 26 of 27 law entries are confirmed. Schemes: 9 of 16 fully confirmed, 7 partly. Help points: 1 of 32 fully confirmed. Danger signs: checked against the official MCP card (section 12) |
| Backend | **None running.** The app runs fully on the phone. It can call one n8n webhook if `VITE_N8N_URL` is set, but the n8n workflows themselves are not in this project |
| Demo safety | Demo mode is on by default: 112, 108 and 181 are never dialled |

**Biggest gaps** (section 14 lists all of them): no server (Supabase, n8n workflows, accounts, sync); no real AI model (sound detection is frequency rules, Sakhi uses a 27-entry local legal library, not an LLM); no Android app; no OCR; most page text is English only (the menus, titles and emergency strings are translated); most map help points are unverified; no git history.

---

## 2. Problem statement

Women and children in India don't lack helplines or schemes; there are many. What fails is the path between a person in trouble and the help that already exists. Three gaps stay open:

### 2.1 Emergency gap
- **Panic apps fail exactly when they are needed.** They need internet, an unlocked phone, a free hand and a calm mind. On the Araku / Ananthagiri ghat roads near Visakhapatnam, mobile signal disappears for long stretches.
- **False alarms kill trust.** An app that fires an SOS every time a TV serial has a scream scene soon gets ignored by the family, or switched off.
- **Safety apps are forgotten.** People install them, never open them, and can't find them in a crisis.
- **Coercion.** An attacker can force a woman to cancel an alert or unlock her phone.

### 2.2 Care gap
- Mothers and families miss danger signs in pregnancy and in newborns (bleeding, fits, a baby who stops feeding) that need help within hours.
- Vaccination dates are missed.
- Postpartum stress and depression are rarely talked about.

### 2.3 Rights gap
- A family entitled to maternity benefit, free legal aid or a child-sponsorship scheme often doesn't know it, doesn't know which documents to bring, or can't fill an English form.
- New threats keep appearing: "digital arrest" scam calls, morphed photos online, hidden Bluetooth trackers, and cab rides that go off route.

---

## 3. The solution

One app, four pillars, five tabs. Each tab handles one part of a woman's life and links to the others when needed.

| Pillar | Tab | What it does |
|---|---|---|
| Protect | **Shield** | Hold, voice, code-word, sound, shake and duress-PIN SOS that tells real danger from TV noise, works with no signal, and keeps escalating until someone responds |
| Locate | **Safe Map** | "Am I safe here?" score, Visakhapatnam heatmap, help points, safety check-ins, cab watch, safer route, lost-child QR |
| Nurture | **Mother** | Pregnancy and newborn danger signs with one-tap 108, vaccination timeline and reminders, Manasu mood check-in, Poshan Thali meals, ASHA link, kids' safety mode |
| Empower | **Yojana** | Scheme finder with eligibility rules, document checklist, bilingual printable application |
| Empower / Rights | **Sakhi & Vault** | Sourced legal and scheme answers, encrypted journal, complaint drafter, scam checker, missing-child pack, online-harassment help, DV safety plan, hidden evidence vault with SHA-256 hashes |

### 3.1 What makes it different
1. **Smart false-alarm filter.** An automatic SOS needs 2 of 3 independent signals (sound, motion, context), ignores speaker audio and movie-like repeating screams, and gives a 10-second cancel window.
2. **Zero-signal failover in five layers.** Arrival timer, offline compass to the nearest staffed help point, SMS queue with retries, Bluetooth relay (Android), and a check-post QR pass.
3. **Daily use keeps it ready.** Mother and Yojana features are used every day, so the safety features are already installed, set up and trusted.
4. **Coercion-proof.** A duress PIN looks like a normal cancel or unlock but silently sends an SOS; the app can disguise itself as a working calculator.
5. **Indic and voice-first.** Voice keywords "Kapadandi" (Telugu), "Bachao" (Hindi) and "Help me", a code-word sentence such as "Amma, perugu teesukuravali", and Telugu / Devanagari fonts bundled for offline use.
6. **Connects to existing government services** (112, 181, 1098, 1930, 108, 14416, 15100, One Stop Centres, Anganwadis) instead of building parallel ones.

---

## 4. Users and roles

There are **no user accounts or logins** in the app today. All data lives on one phone. "Roles" are the people the app serves, plus the access levels the PINs create.

### 4.1 People the app serves

| Role | How they use MOTHER:001 | Built today? |
|---|---|---|
| **Primary user** (woman travelling, studying or working) | SOS, Safe Map, check-ins, Walk With Me, cab watch, scam checker | BUILT (single-device) |
| **Pregnant woman / new mother** | Danger signs, vaccines, Manasu, Poshan Thali, PMMVY and other schemes | BUILT |
| **Parent of young children** | Lost-child QR, missing-child pack, kids' safety mode | BUILT |
| **Woman facing abuse at home** | Calculator disguise, vault, DV safety plan, silent SOS, duress PIN, complaint drafts | BUILT |
| **Child** | Kids' safety mode: 5 read-aloud stories, safe adults, a big SOS button | BUILT |
| **Trusted contacts** (family, friends; demo: Lakshmi "Amma", Ravi "Anna", Priya "Friend") | Receive WhatsApp / SMS alerts with location, are called in ladder order, tap "I'm on it" | PARTIAL: messages open on the user's phone (wa.me / sms: links) or go to n8n; the "I'm on it" button is a demo button on the same phone |
| **Finder of a lost child** (any passer-by) | Scans the QR, opens `#/found/<token>`, shares location and notifies the parent, can call 1098 / 112 | PARTIAL: the page works; without a server the "notify parent" only records the scan on the same device |
| **ASHA / Anganwadi worker** | Receives the mother's status by WhatsApp / SMS; an ASHA dashboard is planned | PARTIAL: sharing works; dashboard NOT BUILT (shown as "Planned") |
| **Police, One Stop Centre, 112 responders** | Receive a short factual incident summary | PARTIAL: a local template summary is built; the LLM summary needs n8n |
| **Shop owner (24×7 safe space)** | Signs up to be a walk-in safe space | PARTIAL: the form works; approval is an "admin demo" button |
| **Admin / district partner** | Approves safe spaces, posts cyclone bulletins | SIMULATED: "admin demo" controls on the same phone; no real admin console |
| **Attacker / coercer** (threat model) | May force her to cancel the SOS or unlock the phone | Handled: duress PIN → decoy screen + silent SOS |

### 4.2 Access levels inside the app

| Level | How you get it | What you see |
|---|---|---|
| Open (no PIN set) | Default after install | Every page. Journal and recordings are still encrypted at rest with a device key |
| Real PIN unlocked | Enter the real PIN (demo: **1234**) | Vault, journal, recordings, DV safety plan, PIN-encrypted notes |
| Duress / decoy | Enter the duress PIN (demo: **9999**) | "SOS cancelled", or a plain "Files" screen with no app menu. A silent SOS starts. The decoy can never reach the real app |
| Disguised | Settings → PINs & disguise → calculator on | The app opens as a working calculator (`#/calc`) with its own name and icon; PIN then `=` opens the vault |
| Locked out | 5 wrong PINs | Wait 30 s, doubling each time, up to 1 hour |

---

## 5. Project history (from all sessions and files)

| When | What happened | Evidence |
|---|---|---|
| Before Nov 2026 | Single-page prototype: Microjournal, Leaflet heatmap (wrongly centred on Bengaluru), n8n chat assistant, Safe Mode sound detection, SOS with decoy PIN, ~3,150-line `script.js`, 10 stacked CSS files, empty service worker | `legacy/` |
| 23 Nov 2026 | Session 1: the prototype was run with `live-server` on port 3000 | session `0cc7ccac` |
| 23 Nov 2026 | Product documents written: Feature Document (49 features), Project Document, demo film (3:15 full, 90 s cut) built in code with three.js and a synthesised score | `MOTHER001_Feature_Document.md`, `docs/MOTHER001_Project_Document.pdf`, `film/` |
| 23 Nov 2026 | Implementation Guide written (tech stack, design system, every route, build specs, backend, build order) with the dashboard UI reference image | `docs/IMPLEMENTATION_GUIDE.md/.pdf`, `docs/design/ui-reference-dashboard.png` |
| 24 Nov 2026 | Session 2: full rebuild from the guide into a Vite PWA. Three more reference images merged into the look (gradient hero cards, tick bar, dials, ring calendar, flower avatars). Apple-style spring motion. Security review with 4 fixes. 24 tests | `src/`, `tests/`, `README.md`, memory |
| 24 Nov 2026 | Session 3 (data verification, two passes): helplines, laws, schemes, vaccines and help points checked against official pages; 4 state schemes added; 2 One Stop Centres added; tests grew to 27 | `docs/DATA_VERIFICATION.md` |
| 24 Nov 2026 | The official MCP card PDF (14.5 MB, nhm.gov.in) downloaded with the user's approval; danger signs aligned with it; tests grew to 28 | `src/data/health.js` |
| 24 Nov 2026 | This report. Tests and build re-run: 28/28 pass, build clean | this file |

---

## 6. Tech stack

### 6.1 What is actually used

| Layer | Technology (version) | Used for |
|---|---|---|
| Build / dev server | **Vite 6.4** (`npm run dev` → http://127.0.0.1:5173) | Dev server, production build, env variables, a custom CSP plugin |
| Language / UI | **Vanilla JavaScript ES modules**, no framework; HTML built with an escaping tagged template (`html```) | All pages and components |
| Routing | Hand-written **hash router** (`#/shield/sos`) with lazy-loaded page modules | 47 routes |
| Styling | **CSS custom properties** (design tokens) in 4 files: `tokens.css` 144 lines, `base.css` 352, `components.css` 716, `pages.css` 154 | Whole UI, light and dark themes |
| Fonts (self-hosted, `@fontsource-variable`) | **Plus Jakarta Sans** (UI), **Inter Tight** (numbers), **Noto Sans Telugu**, **Noto Sans Devanagari** | Works offline; Indic scripts render properly |
| Icons | **Lucide 0.460** (SVG, bundled) | Everywhere |
| Maps | **Leaflet 1.9.4** + OpenStreetMap tiles, **leaflet.heat 0.2** | Safe Map, heatmap, help points |
| QR codes | **qrcode 1.5.4** | Lost-child tag, check-post pass |
| Storage | **IndexedDB** directly (stores `kv`, `blobs`, keys), mirrored in memory for instant reads | All app data, recordings, CryptoKeys |
| Encryption | **Web Crypto API**: PBKDF2-SHA-256 (250,000 rounds) → AES-GCM 256; a non-extractable device key | PINs, vault, journal, recordings |
| Hashing | Web Crypto **SHA-256** | Evidence items and the dossier bundle hash |
| Offline | Hand-written **service worker** (`public/sw.js`): cache-first app shell, network-first navigation, OSM tile cache capped at 600 | Offline mode |
| Voice | **Web Speech API**: `SpeechRecognition` (te-IN, hi-IN, en-IN) and `speechSynthesis` | Voice SOS, code word, Walk With Me, read-aloud |
| Sound | **Web Audio API** frequency-band analysis (ported from the prototype) | Safe Mode scream / bang detection, speaker-likeness |
| Sensors | `DeviceMotionEvent`, `deviceorientationabsolute`, `navigator.getBattery`, `navigator.vibrate`, Geolocation, MediaRecorder | Shake SOS, compass, last-gasp, haptics, GPS, evidence recording |
| PDF output | Browser **print → "Save as PDF"** (`core/print.js`) | Complaint drafts, application forms, evidence dossier |
| Automation (optional) | **n8n** webhook client (`core/n8n.js`), one URL from `VITE_N8N_URL` | Sakhi, SOS dispatch, incident summary, walk lines, scam check, trip timer |
| Tests | **Vitest 3.2** (node environment) | 28 logic tests |
| Demo film | three.js r185, headless Chrome renderer, custom H.264/AAC MP4 muxer, Python-synthesised score | `film/` |

### 6.2 Planned in the guide but not used yet

| Planned | Today instead | Status |
|---|---|---|
| Dexie.js for IndexedDB | Raw IndexedDB wrapper (`core/store.js`) | Replaced (works) |
| Workbox / vite-plugin-pwa | Hand-written `sw.js` | Replaced (works) |
| TensorFlow.js + YAMNet in a Web Worker | Frequency-band rules in `ai/sound.js` | NOT BUILT |
| Tesseract.js OCR (eng / tel / hin) | Photo saved to the vault; dates and plates typed by hand | NOT BUILT |
| pdf-lib filling official PDF forms | Printable bilingual HTML form | NOT BUILT |
| Supabase (Postgres, phone-OTP auth, Storage, Realtime, pgvector, Edge Functions) | Nothing; data stays on the phone | NOT BUILT |
| Claude API via n8n (`claude-sonnet-5-5` for Sakhi and summaries, `claude-haiku-5-5` for scam and triage) | Local rules and a local 27-entry legal library; n8n hook ready but no workflows in this project | NOT BUILT |
| Multilingual embeddings + RAG | Keyword retrieval over the local legal library (`retrieve()`) | NOT BUILT |
| OSRM / GraphHopper routing | Approximate curved demo lines | NOT BUILT |
| WhatsApp Business API, MSG91 / Twilio SMS (needs TRAI DLT registration) | `wa.me`, `sms:` and `tel:` links | NOT BUILT |
| Capacitor Android app (background mic, power button, BLE, geofences, `isMock()`) | Labelled web simulators | NOT BUILT |
| Playwright page tests, Lighthouse PWA score ≥ 90 | Vitest logic tests plus manual browser checks | NOT BUILT |

---

## 7. Architecture

### 7.1 Folder structure

```
MOTHER001/
  index.html              app shell, Content-Security-Policy, manifest link
  vite.config.js          dev server 127.0.0.1:5173, CSP plugin, Vitest config
  .env.example            VITE_N8N_URL, VITE_N8N_CLIENT_TAG, VITE_DEMO_MODE, VITE_SUPABASE_* (planned)
  package.json            v2.0.0; deps: fontsource x4, leaflet, leaflet.heat, lucide, qrcode; dev: vite, vitest
  public/                 sw.js, icon.svg, calc-icon.svg, manifest.webmanifest, calc.webmanifest, girl-silhouette.png
  src/
    main.js               boot
    config.js             env, demo default, pilot city, emergency numbers
    router.js             hash router, disguise and duress-decoy gates
    routes.js             every page with te/hi/en titles and a status (ok / demo / android)
    styles/               tokens.css, base.css, components.css, pages.css
    components/           shell.js (rail, sidebar, tab bar, drawer, floating SOS), widgets.js
    core/                 store, crypto, vault-key, settings, location, voice, alerts (SOS engine),
                          emergency-ui, triggers, arrival, n8n, i18n, reminders, reports, badges,
                          spring, icons, print, ui
    ai/                   fusion.js, safety-score.js, scam-rules.js, sound.js, text.js
    data/                 helplines, schemes, help-points, legal-kb, health, demo-reports
    pages/                home, shield-a, shield-b, map, mother, yojana, sakhi, vault, settings
  tests/logic.test.js     28 Vitest tests
  docs/                   guide, product document, data verification, this report, UI reference
  film/                   demo film project and rendered MP4s
  legacy/                 the old single-page prototype (reference only)
  dist/                   last production build
```

Source size: about 8,200 lines of JavaScript in `src/` (pages 3,880, core 2,390, data 710, components 530, ai 330, router / routes / main / config 400) plus 1,366 lines of CSS and 181 lines of tests.

### 7.2 Boot sequence (`src/main.js`)
Storage (IndexedDB into memory) → language → settings and theme → seed demo data on first run → shell → emergency UI → router → triggers (battery, shake) → arrival timer → one-time migration of the prototype's `localStorage` journal and threat log into the encrypted store → service worker. The vault and disguise auto-lock after 60 s in the background.

### 7.3 Router (`src/router.js`)
Hash routes, lazy page modules, cleanup on leave, staggered entrance motion, "Recent" pages list, focus moved to the page title for screen readers. Gates: with the disguise on, every route goes to `#/calc` until unlocked; in decoy mode only the decoy is reachable. Static routes win over parameter routes (`/yojana/applications` before `/yojana/:id`).

### 7.4 Data store (`src/core/store.js`)
Collections in memory, persisted to IndexedDB with batched writes and a flush before unload. Binary data (recordings, scans) goes to a separate `blobs` store. CryptoKeys are stored non-extractable. Collections used: `settings`, `contacts`, `incidents`, `smsQueue`, `journal`, `children`, `vaccineGiven`, `remindersShown`, `moods`, `mealsEaten`, `dangerChecks`, `reports`, `trips`, `checkins`, `checkinMissed`, `walks`, `chat`, `scamChecks`, `missingPacks`, `childQr`, `qrScans`, `safeAdults`, `safeSpaces`, `disasterAlert`, `nightRequests`, `applications`, `yojanaAnswers`, `forms`, `scans`, `vaultNotes`, `safetyPlanEnc`, `pinGuard`, `arrivalTimer`, `timeSim`, `threatLog`, `gaspLog`, `testAlerts`, `passes`, `kit`, `harmSteps`, `lastFix`. "Erase all data" in Settings wipes everything.

### 7.5 Security headers
`index.html` sets a strict Content-Security-Policy (scripts only from the app, images also from OSM tiles, no objects). The Vite plugin rewrites `connect-src` in production builds to allow only the app itself and the n8n origin. `referrer: no-referrer`.

### 7.6 n8n integration (`src/core/n8n.js`)
One POST endpoint, `VITE_N8N_URL`. Every call sends `{type, timestamp, source: "MOTHER001", demo, language, ...payload}` with an optional `X-Mother-Client` header (a filter tag, not a secret), a 9 s timeout, no credentials. Message types sent by the app: `emergency` (SOS, `sms_retry`, `battery_last_gasp`), `sos_location`, `incident_summary`, `trip_start`, `checkin`, plus chat, walk-line and scam-check requests. Replies are read from `response`, `message`, `text`, `reply`, `answer` or `output`. With no URL or no network, every feature falls back to local logic. **The n8n workflows themselves (`sos-dispatch`, `sos-escalation`, `incident-summary`, `trip-watch`, `checkin-timeout`, `assistant`, `walk-with-me`, `scam-check`) are specified in guide §12.2 but are not part of this project.** The prototype's old webhook URL is in `legacy/script.js`.

### 7.7 Offline behaviour
Service worker caches the shell and every built asset; Settings → Offline pack can open every page once so all code is cached, and asks the browser for persistent storage. Map tiles are cached only as the user views them (OSM tile policy; no bulk download). Help points, helplines, schemes, danger signs and the legal library are bundled in the code, so they work offline.

---

## 8. Design system and UX

- **Look:** warm off-white dashboard (from `docs/design/ui-reference-dashboard.png`) merged with three user reference images: a dark violet dashboard with a colour tick bar and big numbers, a peach booking app with scalloped avatars and black pills, and an orange / blue timer app with a ring calendar and a dial.
- **Tokens** (`src/styles/tokens.css`): colours, type scale, radii, shadows, 4-pt spacing, motion durations; gradient classes `g-dusk`, `g-ember`, `g-sky`, `g-peach`, `g-rose`, `g-mint`, `g-violet`; light and dark themes; text-size setting.
- **Widgets** (`src/components/widgets.js`): page header, feature tiles, big animated numbers, tick bars, dials, ring calendar, sparkline, round and flower-shaped ("bloom") avatars, floating avatar cluster, status tags, empty states.
- **Shell:** desktop icon rail + sidebar tree with Starred and Recent and red count badges; phone top bar, floating 5-tab bar with a sliding highlight, menu drawer; a floating hold-to-SOS button on every screen.
- **Motion** (`src/core/spring.js`): interruptible, velocity-aware springs (Apple's damping-ratio and response model), flick projection, rubber-banding; sheets and the drawer can be dragged or flicked closed. No bounce on normal UI. Respects "reduce motion".
- **Badges:** due vaccines, missing scheme documents, missed check-ins, queued SOS SMS.
- **Languages** (`src/core/i18n.js`): English, Telugu, Hindi. **Translated:** the shell, navigation, every page title and description, and the emergency strings (about 60 dictionary keys plus every route title). **Mostly English only:** the body text of most pages. Danger signs, help-point types and some data entries carry Telugu and Hindi text.
- **Accessibility:** labels on controls, focus moved to the page title, deaf mode (flash + vibration, typed SOS), blind mode (voice-guided SOS), large hit targets. Not yet measured with Lighthouse.

---

## 9. Feature inventory — every page

Route status in the code: **ok** = works today, **demo** = labelled simulator, **android** = needs the Android app.

### 9.1 Home — `#/home` (ok)
Greeting hero with the live safety score and location, trusted circle (flower avatars), today's reminders, quick actions (Walk With Me, share live location, send a test alert, fake call), the four pillars, and a "Working today" panel counting pages by status. **BUILT.**

### 9.2 Shield (Protect) — 12 pages

| Page | Route | Status | What is built | What is simulated or missing |
|---|---|---|---|---|
| Shield overview | `#/shield` | ok | "Protection readiness" hero, tiles for every Shield page, last SOS with recording playback / download | — |
| SOS | `#/shield/sos` | ok | Hold 3 s (ring fills; a quick tap does nothing) → status sheet with 5 actions ticking: WhatsApp, SMS, Call 112, audio recording, live location every 5 s. Silent SOS button. History. PIN-protected cancel; duress PIN looks like cancel but continues. A running SOS resumes after a page reload | In demo mode calls and messages go to the test number or are shown on screen only |
| Voice SOS & code word | `#/shield/voice` | ok | Listens in te-IN / hi-IN / en-IN for "Kapadandi / కాపాడండి", "Bachao / बचाओ", "Help me" with fuzzy, transliteration-tolerant matching. Code-word sentence (default "Amma, perugu teesukuravali") triggers a **silent** SOS when ≈80 % of its words match. Typing practice mode and a "what was heard" log | Chrome's speech recognition needs internet; Telugu / Hindi recognition **not tested** on a real Android phone |
| Safe Mode | `#/shield/safe-mode` | ok | Live microphone meter, room calibration, scream and gunshot-like scores, speaker-likeness, threat log, festival mode, sensitivity. The false-alarm filter (section 10.2) with a 10-second countdown. Demo buttons: TV scream, real scream, shake, fall, night | Uses frequency rules, **not** the YAMNet model. Microphone **not tested** in the preview browser (blocked there) |
| Walk With Me | `#/shield/walk` | ok | AI-style escort: speaks a short line every 45–90 s (shorter in fast demo), listens for a reply; no reply → "Are you okay?" → two missed → escalation. Code word still works. "I need help now" button. Conversation log | Lines come from n8n when configured, otherwise a local list |
| Fake call | `#/shield/fake-call` | ok | Full-screen incoming call (Amma / Anna / office), ringtone, vibration, now or after 10 s / 30 s / 1 min, call timer, record your own voice clip | No pre-recorded professional Telugu voice tracks |
| Trusted contacts | `#/shield/contacts` | ok | Contacts with relation, phone, WhatsApp yes/no, order; escalation ladder timeline (contact 1 → 2 → 3 → 112 every 2 min; 20 s in fast demo); test alert | "I'm on it" acknowledgement is a demo button (production: n8n / Supabase) |
| Quick dial | `#/shield/helplines` | ok | 112, 181, 1098, 1930, 108, 14416, 15100, each verified with its official source | Demo mode routes them to the test number |
| Zero-signal mode | `#/shield/offline` | **demo** | Layer 1 arrival timer (alert at ETA + 10 min; 20 s in fast demo; also posted to n8n so a server can fire it); Layer 2 offline compass to the nearest staffed help point with distance and bearing (manual heading slider if no compass); Layer 3 SMS queue retried every 30 s and on reconnect; Layer 4 Bluetooth relay **simulator**; Layer 5 check-post QR pass. "Simulate no signal" switch | Bluetooth relay and automatic ghat-road switching need Android. A browser cannot send SMS silently: with no server it marks the SMS "tap to send" |
| Night drop & shelter | `#/shield/night-drop` | **demo** | Form (where, where to, people, need a bed) → nearest shelters from the help points → request logged | No partner (shelter, cab) receives the request; help-point shelters are unverified |
| Triggers | `#/shield/triggers` | ok | Shake SOS (3 shakes > 2.5 g within 1.5 s → countdown), battery last-gasp (≤ 5 %, once per charge cycle → last location to contacts), silent tap replies (1 tap yes, 2 taps no, vibration feedback), test buttons | Power button ×5 is explained only (Android) |
| Accessibility SOS | `#/shield/accessibility` | ok | Deaf-friendly: flash + vibration alerts, typed text SOS. Blind-friendly: voice-guided SOS, screen-reader labels | Not audited with a screen reader |

### 9.3 Safe Map (Locate) — 7 pages + finder page

| Page | Route | Status | What is built | What is simulated or missing |
|---|---|---|---|---|
| Safety map | `#/map` | ok | Leaflet map centred on Visakhapatnam (17.6868, 83.2185, zoom 13); heatmap of reports weighted severity × e^(−age/72 h), hidden after 30 days; help-point layers as pills (OSC, police, night shelter, 24×7 PHC, Anganwadi, check-post, safe space, relief); "Am I safe here?" score with reasons; time-of-day slider; tap to move the simulated position; safety check-ins ("Ask me now"; every 3 min in red zones, 30 s in fast demo; two missed → escalation) | Reports and most pins are demo data; only the KGH One Stop Centre is fully verified |
| Report an incident | `#/map/report` | ok | Anonymous report: category (harassment, stalking, poor lighting, isolated, unsafe transport, theft, felt safe), severity, text or voice; fades over 30 days; your reports list | Not shared with other users (no server). Anti-spam rules from guide §7.12 (2+ users, 300 m proximity, 5/day, trust score) **not built** |
| Trips & cab watch | `#/map/trip` | **demo** | Plate typed (or photo saved) → cleaned and validated (Indian and BH-series formats, OCR-swap fixes); from / to / ETA; route watch: > 300 m off the planned line for 2 fixes → check-in; long stop → check-in; share trip; reached-safely; simulator buttons (deviation, long stop, back on route) | No OCR; planned route is an approximate curve, not a real road route; background tracking needs Android |
| Safer route | `#/map/route` | **demo** | 2–3 route options scored with the safety-score inputs, "Safer" vs "Fastest" with minutes difference | Route lines are approximate; needs OSRM / GraphHopper |
| 24×7 safe spaces | `#/map/safe-spaces` | ok | Nearby safe spaces; sign-up form for shops (name, address, hours, phone); "Approve (admin demo)" | Real admin approval needs a backend; listed pharmacies / petrol bunks are unverified demo entries |
| Cyclone & flood | `#/map/disaster` | **demo** | Alert banner, nearest relief shelters, priority list of registered pregnant women and newborns (with consent), go-bag checklist, "Post a bulletin (admin demo)" | No IMD / APSDMA feed; shelters unverified |
| Lost-child QR | `#/map/child-qr` | ok | BalaSuraksha tag: QR holds only `…/#/found/<random token>` (no personal data), save image, new code, test the finder page, scan history | — |
| Finder page (hidden) | `#/found/:token` | ok | "Found a child?" page: share location & notify parent, call 1098 / 112 | Notifying a parent on another phone needs a server |

### 9.4 Mother (Nurture) — 7 pages

| Page | Route | Status | What is built | Missing |
|---|---|---|---|---|
| Mother overview | `#/mother` | ok | Child profile (demo: "Baby Anvi", about 10 weeks old), next vaccine, pregnancy card, Manasu, today's thali; add child | — |
| MatruKavach danger signs | `#/mother/danger-signs` | ok | 10 pregnancy + 10 newborn signs (aligned with the official MCP card), tap or speak/type; any sign → red "see a doctor now" card, **Call 108**, nearest 24×7 PHC, tell my ASHA; "This is not a diagnosis" | Needs a health professional's review of 4 items and the Telugu / Hindi wording |
| MCP card & vaccines | `#/mother/vaccines` | ok | National Immunization Schedule timeline (9 visits: birth to 16 years), ring calendar, next dose, mark given, reminders 2 days before and on the day (toast + system notification), voice reminder, MCP card photo saved to the vault | Reading dates from the card photo (OCR) is **planned**; fIPV-3 and HPV decisions pending |
| Manasu check-in | `#/mother/manasu` | ok | 7 gentle weekly questions × 4 answers, history; high score or self-harm answer → Call Tele-MANAS 14416 and the first trusted contact | Not a validated screening tool (EPDS licensing not resolved); questions need clinical review |
| Poshan Thali | `#/mother/nutrition` | ok | 15 local AP / Telangana meals (₹8–₹45) for pregnancy / breastfeeding, what each plate gives, mark eaten | Needs a nutritionist's review |
| ASHA link | `#/mother/asha` | ok | Save ASHA name and phone; share next vaccine, last danger-sign check and due date by WhatsApp / SMS / copy | ASHA dashboard shown as "Planned" (not built) |
| Kids' safety mode | `#/mother/kids` | ok | 5 read-aloud stories (My body belongs to me, It's okay to say NO, No secret surprises, My five safe adults, If I get lost), safe adults list, a big child SOS button | Stories are app-written text, not recorded voice tracks |

### 9.5 Yojana (Empower) — 2 pages + detail

| Page | Route | Status | What is built | Missing |
|---|---|---|---|---|
| Scheme finder | `#/yojana` | ok | 12 questions, one per card (pregnant, infant, child number, girl under 10, child under 6, income, BPL card, government job, violence, no LPG, starting a business, state) → rule engine → "Eligible / Maybe / Not eligible" with reasons, across **16 schemes**. Example: a pregnant first-time mother with a BPL card → PMMVY and JSSK eligible | — |
| Scheme detail (hidden) | `#/yojana/:id` | ok | Benefits, documents checklist (missing ones highlighted), how to apply, official link, verification status and date, scan a document to the vault, start application | — |
| My applications | `#/yojana/applications` | ok | Applications with document ticks and status; bilingual (Telugu + English) printable form → browser "Save as PDF"; red badge counts missing documents | Does **not** fill the official government PDF forms (pdf-lib planned) |

### 9.6 Sakhi & Vault (Rights) — 9 pages + calculator

| Page | Route | Status | What is built | Missing |
|---|---|---|---|---|
| Sakhi assistant | `#/sakhi` | ok | Chat that answers from a local library of 27 legal / scheme entries; every answer shows its act and section as a source chip; unknown questions get "I don't know" plus 181 / 15100; detects urgency and offers SOS; "Try asking" examples; uses n8n when configured | No LLM and no RAG over full Acts; summaries need a lawyer's review |
| Safety journal | `#/sakhi/journal` | ok | Text or voice entries, mood, severity, sentiment / emotion detection, anonymous mode; encrypted at rest (device key, and the PIN once set); SHA-256 hash per entry; turn entries into a complaint; evidence dossier | — |
| Complaint drafter | `#/sakhi/complaint` | ok | Police complaint, One Stop Centre, POSH Internal Committee, PWDVA application to the Protection Officer; guided questions; include journal entries (after unlock); draft in **English and Telugu**; print / save PDF, copy, share, save to vault; "Draft — check before submitting" | Drafts are template-based, not LLM-written |
| Scam checker | `#/sakhi/scam` | ok | On-device rules over 8 groups of English / Telugu / Hindi warning words → "Digital arrest scam", "Sextortion", "Likely a scam", "Be careful" or "No known pattern", with red flags; Call 1930 and cybercrime.gov.in; examples | Optional Haiku check via n8n not wired to a real workflow |
| Missing-child pack | `#/sakhi/missing-child` | ok | Child profile, clothes today, last seen location → shareable card image and text for police / 1098; share, save, WhatsApp text; call 1098 / 112 | — |
| Online harassment help | `#/sakhi/online-harm` | ok | Step-by-step: save screenshots to the vault with hashes, report at cybercrime.gov.in / 1930, platform takedown links, StopNCII for intimate images, 14416 for support | — |
| Tracker scan | `#/sakhi/tracker-scan` | **android** | Explains the Android scan (a device seen at 3+ places over 30 min is flagged) and "how to find it"; "Simulate scan (demo)" | Real Bluetooth scanning needs the Android app |
| DV safety plan | `#/sakhi/safety-plan` | ok | Escape bag checklist, safe contacts, Protection Officer and shelter numbers from help points, neighbour code word; stored **only encrypted** with the PIN key; lock button | — |
| Vault | `#/vault` | ok | PIN-locked evidence: notes, photos, screenshots, documents, SOS recordings, each with a SHA-256 hash; download; auto-lock after 60 s in the background; tamper-evident dossier (cover, each item's date, time, location and hash, the bundle hash, and a blank BSA 2023 s.63 certificate template) | Files are not bundled in a ZIP; evidence is not uploaded anywhere |
| Calculator disguise (hidden) | `#/calc` | ok | A working calculator with its own manifest (name "Calculator", black icon). 4-digit PIN then `=`: real PIN → vault; duress PIN → plain "Files" decoy with no app menu + silent SOS | Changing the installed PWA's home-screen icon depends on the browser |

### 9.7 Settings — 6 pages

| Page | Route | Status | What is built |
|---|---|---|---|
| Profile & language | `#/settings` | ok | Name, language, theme (light / dark / auto), text size, home location ("use current"), medical info for responders (blood group, allergies, conditions, notes), erase all data |
| PINs & disguise | `#/settings/security` | ok | Real PIN, duress PIN (salted PBKDF2 hashes only), re-encrypts PIN-protected data when the real PIN changes, calculator disguise on / off, preview the calculator |
| Offline pack | `#/settings/offline` | ok | What is in the pack, last update, "keep data safe" (persistent storage), caches every page |
| Permissions | `#/settings/permissions` | ok | Microphone, location, notifications, motion; simulated-location switch; HTTPS note |
| Demo mode | `#/settings/demo` | ok | Demo on / off (turning off needs confirmation), test phone number, fast timers, simulated location, **Use demo PINs** (1234 / 9999), reset demo activity, the 10-scene demo script |
| About & feature status | `#/settings/about` | ok | Page count, status of every page, privacy notes, the Android-only list, credits |

### 9.8 Mapping to the 49 product features
The Feature Document lists **49 features** (plus 7 future ideas). The rebuild groups them into **44 menu pages** (several features share a page: for example agentic SOS, silent decoy PIN, escalation ladder, silent tap replies and snatch-proof evidence all live in the SOS engine and its status sheet; check-ins, the safety score and reached-safely live on the map and trip pages). The README's "49 pages" line means these 49 features; the code has 47 route entries.

---

## 10. Core logic (exact rules in the code)

### 10.1 SOS engine (`src/core/alerts.js`)
`trigger({source, silent})` creates an incident and runs in parallel:
1. **Live location** every 5 s (also posted to n8n as `sos_location`).
2. **Audio evidence recording** with MediaRecorder in chunks; each chunk encrypted with the device key and hashed with SHA-256.
3. **Notify contacts** with a ≤ 140-character message: `SOS <name>: I need help now. Loc <lat,lng> at <time>. maps.google.com/?q=…`. Order: n8n workflow if configured → otherwise WhatsApp / SMS links. Offline → the SMS goes into `smsQueue`, retried every 30 s and on reconnect.
4. **Call 112** (`tel:`; demo → test number or simulated).
5. **Escalation ladder**: contact 1 → 2 → 3 → 112, every 2 min (20 s in fast demo), until a contact acknowledges.
6. **Incident summary**: local template (Who, Where, When, What was detected, Route, Last check-in, Shared with), or the n8n LLM summary.
Sources: button, voice, code word, Safe Mode, shake, duress PIN, arrival timer, check-ins, Walk With Me, battery. Silent mode does the same with no screen change or sound. Cancel needs the real PIN; the duress PIN fakes a cancel. Active incidents resume after a reload.

### 10.2 False-alarm filter (`src/ai/fusion.js`)
- **Sound** = scream score ≥ 0.5 in 2 of the last 3 frames.
- **Speaker penalty** = speaker-likeness ≥ 0.3 in 2 of the last 3 frames, or the page itself is playing media.
- **Repeated pattern** = more than 3 scream events in 5 minutes at similar loudness (coefficient of variation < 0.25) → likely a movie.
- **Motion** = peak > 2.5 g, running (> 12 steps over 1.6 g in 3 s), or free-fall (< 0.3 g) then impact within 0.8 s.
- **Context** = night (21:00–05:00), safety score < 45, off route, or away from home.
- **Festival mode**: a gunshot-like bang alone never counts.
- **Decision**: (sound and not penalty and not repeated) + motion + context ≥ 2 → 10-second countdown (vibration, full screen) → SOS unless cancelled with the real PIN.

### 10.3 Sound analysis (`src/ai/sound.js`)
Frequency bands from the Web Audio analyser about 15 times a second. Scream = strong 1–4 kHz energy plus high-frequency content, loud versus the calibrated baseline. Gunshot-like = a sudden broadband jump. Speaker-likeness = little deep bass and very flat loudness.

### 10.4 "Am I safe here?" score (`src/ai/safety-score.js`)
Start at 100, then subtract: 25 × night factor (1 from 21:00 to 05:00, linear ramps 19–21 and 05–07); min(30, 6 × sum of report weights within 500 m), where weight = severity × e^(−age hours / 72), 0 after 30 days or for "felt safe"; min(20, 8 × km to the nearest staffed 24×7 help point); 10 if isolated (no reports within 1 km and help > 1.5 km); 10 if signal is weak or battery < 15 %; 25 if off the planned route. Clamp 0–100. **Green ≥ 65, amber 45–64, red < 45.** Red starts check-ins.

### 10.5 Scam rules (`src/ai/scam-rules.js`)
Word groups (English, Telugu, Hindi): authority, threat, payment, isolation, urgency, lure, link, sextortion. Authority + threat + (payment or isolation) → "Digital arrest" scam. Sextortion words → scam. Payment + (urgency, lure, threat or link), or lure + link → likely. Any flag → be careful.

### 10.6 Voice matching (`src/core/voice.js`)
Normalise text (NFKC, lowercase, strip punctuation, fold repeated vowels and ee→i, oo→u), Levenshtein similarity per token; keywords match fuzzily so "kapadandi", "kaapaadandi" and "కాపాడండి" all match. Code word = ≈ 80 % of its tokens found.

### 10.7 Other rules
- **Number plates**: `^[A-Z]{2}\s?\d{1,2}\s?[A-Z]{1,3}\s?\d{4}$` or BH series `^\d{2}\s?BH\s?\d{4}\s?[A-Z]{1,2}$`; fixes 0→O, 1→I, 5→S, 8→B, 2→Z in the state code.
- **Cab watch**: > 300 m from the planned line for 2 fixes, or a long stop → check-in; no answer → escalation.
- **Fake GPS (web heuristic)**: a speed above 200 km/h between two fixes flags the location as suspicious.
- **Arrival timer**: alert at ETA + 10 min (1 minute ≈ 6 s and 20 s grace in fast demo).
- **Vaccine reminders**: 2 days before, on the day, and while overdue (up to 15 days), once per dose per day.
- **Scheme rules**: each scheme has a `rule(answers)` returning eligible / maybe / no with reasons; state schemes show "no" outside their state.

---

## 11. Security and privacy

| Protection | How it works |
|---|---|
| PIN storage | Only salted PBKDF2-SHA-256 hashes (250,000 rounds) with a separate verify salt; constant-time compare; the PIN itself is never stored |
| PIN guessing | 5 free tries, then 30 s, doubling each time, capped at 1 hour; persisted across reloads |
| Data at rest | Journal and SOS recordings: AES-GCM with a non-extractable device key, and the PIN once set. Vault notes and the DV safety plan: AES-GCM with the PIN-derived key (kept only in memory) |
| Duress PIN | Shows "SOS cancelled" or a "Files" decoy with no app menu and silently sends an SOS. The decoy can never reach the real app |
| Auto-lock | Vault and disguise lock after 60 s in the background |
| Evidence | Every item has a SHA-256 hash; the dossier lists them with a bundle hash and a BSA 2023 s.63 certificate template |
| HTML | Built with an escaping template; URLs passed through `safeUrl` |
| Network | Production CSP allows connections only to the app and the n8n origin; no credentials or referrer sent |
| Secrets | None in the browser; `VITE_*` values are public. LLM / WhatsApp / SMS keys belong in n8n or Supabase Edge Functions |
| Children | No personal data in QR codes; random tokens only |
| Privacy by design | Sound analysed on the phone, nothing uploaded; location shared only during SOS, trips or missed check-ins; reports anonymous and fade in 30 days |
| Demo safety | 112 / 108 / 181 never dialled in demo mode; turning demo off needs a confirmation |

**Security review (rebuild session) — 4 problems found and fixed:**
1. After using the duress PIN, a coercer could reach the rest of the app → now only the decoy is reachable.
2. Journal and SOS recordings opened without a PIN → now they need the PIN once one is set.
3. Nothing slowed down PIN guessing → throttling added.
4. The app could connect to any website → production CSP now allows only the app and the n8n server.

**Not done:** no external penetration test; a 4-digit PIN is still a small keyspace (throttling is the main defence); data is lost if the phone is lost (no backup or sync).

---

## 12. Data packs and verification (research data)

All checks were made against **official government pages only** on 24 Nov 2026 (two passes). Many official hosts refused automated fetching, so most pages were read in a normal browser. OpenStreetMap was used only to cross-check pins and is not treated as official. Every data file now carries `verified`, `source` and `verified_on` fields, and unverified entries say why on screen. Full detail: `docs/DATA_VERIFICATION.md`.

### 12.1 Helplines (`src/data/helplines.js`) — 7 of 7 verified

| Number | Service | Official source |
|---|---|---|
| 112 | Emergency (police, fire, ambulance) | missionshakti.wcd.gov.in ("For Emergency : 112"); AP WDCW says 181 connects to 112 (ERSS) |
| 181 | Women Helpline, 24 hours | missionshakti.wcd.gov.in/about; wdcw.ap.gov.in/Schemes/Shakthi |
| 1098 | Childline | missionshakti.wcd.gov.in ("CHL : 1098") |
| 1930 | Cyber Crime Helpline | cybercrime.gov.in/home |
| 108 | Ambulance (102 for pregnant women and infants under JSSK) | PIB 6 Jun 2026 (PRID 2269699) and PIB 8 Aug 2023 (PRID 1946710) |
| 14416 | Tele-MANAS mental health (also 1-800 891 4416) | telemanas.mohfw.gov.in |
| 15100 | NALSA free legal aid | nalsa.gov.in/womens-assistance |

### 12.2 Legal library (`src/data/legal-kb.js`) — 27 entries, 26 verified, 1 partial
Section numbers and headings checked on India Code (indiacode.gov.in):

| Act | Sections checked |
|---|---|
| BNS 2023 | s.74, 75, 77, 78, 79, 80, 85, 86 |
| BNSS 2023 | s.173 (zero FIR) |
| BSA 2023 | s.63 (electronic evidence) |
| PWDVA 2005 | s.3, 9, 12, 17, 18, 19, 20 |
| POSH Act 2013 | s.2, 4, 6, 9 — **s.2(n) partial**: India Code shows s.2 is "Definitions" but not the clause letters |
| POCSO 2012 | s.19, 21 |
| IT Act 2000 | s.66C, 66D, 66E, 67, 67A |
| Dowry Prohibition Act 1961 | s.3, 4 |
| Prohibition of Child Marriage Act 2006 | s.3, 13, 16 |
| Legal Services Authorities Act 1987 | s.12 |

The plain-language summaries **still need a lawyer's review**.

### 12.3 Schemes (`src/data/schemes.js`) — 16 schemes, 9 verified, 7 partial; last reviewed 24 Nov 2026

| Scheme | Level | Status | Key confirmed facts | Still unconfirmed |
|---|---|---|---|---|
| PMMVY | Central | ✅ | ₹5,000 first child (₹3,000 + ₹2,000); ₹6,000 one-time for a second-child girl; age 18 y 7 m – 55 y; 270-day window; excludes regular central / state government or PSU employees (PIB 19 Mar 2025) | — |
| JSY | Central (NHM) | partial | AP and TS are High Performing States: BPL / SC / ST mothers; ₹700 rural, ₹600 urban | Documents; how cash is paid |
| JSSK | Central (NHM) | ✅ | Free delivery and C-section, medicines, tests, blood, diet (3 / 7 days), transport via 102 | — |
| PMSMA | Central | ✅ | Free antenatal care on the 9th of every month, 2nd / 3rd trimester; helpline 1800-180-1104 | — |
| Sukanya Samriddhi | Central | partial | One account per girl under 10; ₹250 – ₹1.5 lakh a year; matures in 21 years; tax-free | KYC document list |
| Poshan 2.0 (Anganwadi) | Central | partial | Take-home ration for pregnant women, mothers up to 6 months, children 6 m – 6 y; AP ration contents | Registration documents |
| One Stop Centre / 181 | Central | ✅ | Shelter up to 5 days, children up to 12 can stay, 24×7; Visakhapatnam OSC address | — |
| NALSA free legal aid | Central | ✅ | Every woman whatever her income, children up to 18; decision in 7 days; online at scourtapp.nic.in/lsams | — |
| Mission Vatsalya sponsorship | Central | partial | ₹4,000 per child per month; income limit ₹72,000 rural / ₹96,000 other; six categories | Documents |
| PM Ujjwala (PMUY) | Central | ✅ | Woman 18+, no LPG in the household, free first refill and stove; full document list | — |
| Stand-Up India | Central | partial | ₹10 lakh – ₹1 crore, 85 % of project cost, 7-year repayment, 18-month moratorium | Whether still open |
| Ayushman Bharat PM-JAY | Central | partial | ₹5 lakh per family per year, cashless, deprived families plus everyone 70+ (PIB) | Documents and card enrolment (pmjay.gov.in unreachable) |
| Arogya Lakshmi | Telangana | ✅ | One full meal a day at the Anganwadi, egg and milk, IFA, for pregnant and breastfeeding women | — |
| Kalyana Lakshmi / Shaadi Mubarak | Telangana | partial | One-time ₹1,00,116 at marriage; income limits | Full document list |
| Domestic Violence Cells & Protection Officers | Andhra Pradesh | ✅ | Counselling, legal aid, Domestic Incident Reports | — |
| Relief & Rehabilitation Fund for victims | Andhra Pradesh | partial | For survivors of rape, assault of a minor, trafficking, acid attack, dowry death | Whether the 2003–2015 G.O. amounts are current |

Not added because no official page was found: Thalliki Vandanam (AP, only on news sites) and Mahalakshmi (TS).

### 12.4 Health (`src/data/health.js`)
- **Vaccines (9 visits):** matched to the PIB backgrounder (17 Mar 2026) and the NHM National Immunization Schedule PDF. Birth, 6 / 10 / 14 weeks, 16–24 months, 5–6, 10 and 16 years all match; JE only in endemic districts; Vitamin A schedule matches; the 9-month label changed to "9–12 months". **Flagged for a health professional:** fIPV-3 at 9–12 months is not in either official table; the HPV vaccine for 14-year-old girls (national campaign from 28 Feb 2026) is not in the app.
- **Danger signs (20):** checked against the official **Mother and Child Protection card** (MoHFW / MWCD, NHM copy, 14,451,892 bytes, last modified 31 Jul 2020; pages 4, 5 and 28). Four card signs were added (severe anaemia, labour > 12 hours, baby unable to cry, blood in stool) and three reworded (any bleeding in pregnancy, fever up to a month after delivery, swelling all over the body). **Flagged:** severe belly pain and baby moving less are not card danger signs; the "60 breaths a minute" threshold is not on the card; chest drawing-in and cord redness are ANM checks on the card; the Telugu / Hindi wording of new and changed signs is a machine-written translation.
- **Manasu questions (7), meals (15), kids' stories (5):** app-written, **not reviewed** by a clinician or nutritionist.

### 12.5 Help points (`src/data/help-points.js`) — 32 entries, 1 fully verified

| Entries | Status | Notes |
|---|---|---|
| Sakhi One Stop Centre, KGH (Maharanipeta, Visakhapatnam 530002) | ✅ name, address, 24×7 hours | Mission Shakti directory and booking page; pin inside the KGH campus |
| OSC Paderu, OSC Anakapalli (new) | ❌ pin | From the Mission Shakti directory; pins are OpenStreetMap hospital locations, not checked against the addresses |
| Police: Dwaraka, Gajuwaka, Airport, Araku | ❌ pin | Names confirmed on the official AP Police list (32 Visakhapatnam Commissionerate stations); no addresses on the list; Gajuwaka pin moved to its OSM location |
| Police: MVP Colony area, Madhurawada area | ❌ | No station on the official list is named for these areas; demo pins |
| GVMC night shelters, women's shelter | ❌ | No shelter list found on gvmc.gov.in |
| Hospitals, UHCs, CHC, area hospital | ❌ | No official facility list with addresses found |
| Anganwadis | ❌ | Generic entries, no specific centre |
| Check-posts (Ananthagiri, Tyda, Kothavalasa) | ❌ | No official list found |
| Safe spaces (pharmacies, petrol bunks) | ❌ | Private businesses; cannot be verified from government sources |
| Relief / cyclone shelters | ❌ | No official list found |

The map shows each entry's verification status and reason in its popup. Demo crowd reports are synthetic, seeded, and labelled.

### 12.6 What still needs people, not code
1. A **health professional**: the flagged danger signs, their Telugu / Hindi wording, fIPV-3, HPV, the Manasu questions.
2. **Help-point pins**: phone the offices, or get lists from the district police and GVMC; find which stations cover MVP Colony and Madhurawada; locate the Mahila UPS (women's police station).
3. **PM-JAY**: documents and card enrolment once pmjay.gov.in is reachable.
4. **POSH s.2(n)**: confirm the clause letter from the Act's full text.
5. A **lawyer**: review the 27 legal summaries and the complaint templates.
6. A **nutritionist**: review the 15 meals.

---

## 13. Testing and verification evidence

### 13.1 Unit tests — `npm test` (run today, 24 Nov 2026): **28 passed, 0 failed** (113 ms)

| Area | Tests |
|---|---|
| False-alarm filter | needs 2 of the last 3 frames; TV scream with the phone still at home is ignored as speaker audio; scream + shaking phone at night starts the countdown; repeated steady screams look like a movie; festival mode ignores a lone bang; the phone playing media counts as speaker audio |
| Safety score | ≈ 100 at midday next to staffed help; drops at night and turns red with recent danger reports; night factor ramps; report weight decays and ignores old reports |
| Scam rules | flags a digital-arrest call; lottery + payment is "likely"; normal messages left alone |
| Number plates | cleans and validates Indian plates; fixes OCR swaps in the state code |
| Voice matching | transliteration tolerant; MCP-card danger signs found from typed text; code word needs ≈ 80 % of its words |
| Schemes and legal retrieval | pregnant first-time BPL mother eligible for PMMVY and JSSK; second-child boy not eligible for PMMVY; government / PSU job excludes PMMVY; state schemes only in their state; every scheme has an official link and a date; answers carry an act and section; unknown questions return nothing |
| Crypto | PIN records verify only the right PIN; encrypt / decrypt round-trip; SHA-256 matches the known vector |

### 13.2 Production build — `npm run build` (run today): success in 0.8 s
Main bundle 236 kB (72 kB gzip), CSS 86 kB (23 kB gzip), Leaflet 150 kB, page chunks 10–56 kB each, fonts bundled. One harmless warning: `ui.js` and `vault-key.js` are both statically and dynamically imported.

### 13.3 Browser checks (rebuild session, 24 Nov 2026)
- Every page loaded with no console errors; no sideways scrolling at phone width.
- **SOS:** hold starts all five actions and each ticks; the ladder advances on time; cancel works; an active SOS resumes after reload.
- **False-alarm filter:** TV scream ignored; scream + shake at night → 10-second countdown → SOS.
- **Calculator:** sums work; 1234 then `=` opens the vault; 9999 then `=` opens the "Files" decoy with no menu and sends a silent SOS.
- **Map:** heatmap, help points and score shown. **Scheme finder:** 7 of 12 schemes eligible for a pregnant first-time BPL mother (before the data pass added 4 state schemes).
- After the data passes: danger-signs, helplines, schemes, map, vaccines, Mother and Sakhi pages load with the new data and no errors.

### 13.4 Not tested yet
- Microphone (blocked in the preview window) and Telugu / Hindi speech recognition on a real Android phone in Chrome.
- HTTPS on a real phone (needed for mic, motion, camera), install as a PWA, real offline use in the field.
- Every page in Telugu and Hindi for clipped text.
- Playwright end-to-end tests, Lighthouse (PWA, accessibility ≥ 90, contrast), screen-reader audit.
- Real SMS / WhatsApp / 112 flows (deliberately never done).
- Load, battery drain of Safe Mode, older or low-end phones.

---

## 14. What is NOT built (complete gap list)

**Backend and accounts**
1. No Supabase: no phone-OTP login, no database, no sync, no backup, no Realtime, no file storage (tables are designed in guide §12.1).
2. No n8n workflows in the project; only the client. Escalation, the trip timer, check-in timeouts and the "I'm on it" acknowledgement don't run on a server.
3. Crowd reports, safe-space sign-ups, child-QR scans and cyclone bulletins stay on one phone; there is no multi-user data.
4. No admin console (approvals and bulletins are "admin demo" buttons).
5. No ASHA / Anganwadi dashboard, no police insights dashboard.

**AI**
6. No YAMNet model; sound detection is frequency rules.
7. No LLM anywhere in the running app; Sakhi is keyword retrieval over 27 entries; the incident summary is a template; Walk With Me uses a fixed line list; complaints are templates.
8. No RAG over full legal texts; no embeddings.
9. No OCR (MCP card dates, number plates, documents).
10. No voice-enrolment / speaker matching for the false-alarm filter.

**Native (Android / Capacitor)**
11. Power-button SOS, background / screen-off listening, Bluetooth relay, tracker scan, silent SMS, background geofences, mock-location check, automatic ghat-road zero-signal switching.

**Integrations**
12. No WhatsApp Business API or SMS provider (TRAI DLT registration needed); no automatic 112 call.
13. No real routing (OSRM / GraphHopper); route lines are approximate.
14. No IMD / APSDMA cyclone feed.
15. No filling of official PDF forms (pdf-lib); printable bilingual HTML instead. Dossier files are not zipped.

**Content and data**
16. Most page body text is English only (shell, titles and emergency strings are translated).
17. 31 of 32 help points unverified; demo crowd reports are synthetic.
18. Clinical, legal and nutrition review not done (section 12.6).
19. No recorded Telugu voice tracks for the fake call and kids' stories.
20. Anti-fake-report rules (2+ users, 300 m, 5 a day, trust score) not built.

**Engineering**
21. **No git repository**: no history and no backup of the code.
22. No Playwright, Lighthouse or accessibility audit; no CI.
23. Demo film not restyled to the new UI and not shortened to about 2:15 (guide §15); it shows the old prototype screens.
24. On this Mac, `/usr/bin/python3` fails until `sudo xcodebuild -license` is accepted (the film's music script needs Python).

---

## 15. Demo mode and how to run

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm test           # 28 unit tests
npm run build      # production build in dist/
```

- Demo mode is **on by default** (`VITE_DEMO_MODE=true`): 112, 108 and 181 are never dialled; calls, SMS and WhatsApp go to the test number set in Settings → Demo mode, or are simulated on screen.
- Location is simulated in Visakhapatnam (home: Dwaraka Nagar, 17.7231, 83.3012); tap the map to move.
- Settings → Demo mode → **Use demo PINs**: real **1234**, duress **9999**.
- **Fast timers**: escalation every 20 s, check-ins every 30 s, arrival timer 1 min ≈ 6 s.
- Seeded demo data: contacts Lakshmi (Amma), Ravi (Anna), Priya (Friend) with +91 90000 0000x numbers; "Baby Anvi", about 10 weeks old, with birth and 6-week doses given; user name "Sravani". All marked demo.
- Mic, camera and motion need HTTPS or localhost; use Chrome on Android for Telugu / Hindi voice.

**10-scene demo script (Settings → Demo mode):**

| # | Scene | Page | What to do |
|---|---|---|---|
| 1 | Voice SOS | `#/shield/voice` | Type "kapadandi kapadandi" in practice mode |
| 2 | False-alarm filter | `#/shield/safe-mode` | TV scream → ignored; scream + shake at night → countdown |
| 3 | Safe Map + score | `#/map` | Switch time to 10 pm, tap the map, start check-ins |
| 4 | Zero-signal mode | `#/shield/offline` | Simulate no signal, compass, queued SMS, relay |
| 5 | Mother tab | `#/mother/danger-signs` | Tick "Baby not feeding" → 108 |
| 6 | Vaccines | `#/mother/vaccines` | Timeline, ring calendar, mark given |
| 7 | Scheme finder | `#/yojana` | Answer the cards → eligible schemes |
| 8 | Scam checker | `#/sakhi/scam` | Try the "digital arrest" example |
| 9 | Calculator disguise | `#/calc` | Type 1234 then = |
| 10 | Hold-to-SOS | `#/shield/sos` | Hold 3 s → all five actions tick |

**Environment variables** (`.env.local`, all public): `VITE_N8N_URL` (empty = fully on-device), `VITE_N8N_CLIENT_TAG` (filter header), `VITE_DEMO_MODE` (default true), `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (planned, unused).

**Demo film** (`film/out/`): `MOTHER001_full_film.mp4` (3:15, 1920×1080, 60 fps, 131 MB), `MOTHER001_film_90s.mp4` and `MOTHER001_film.mp4` (73 MB each). Story: Sravani walks home at night. Built in code (three.js + 2D layer + synthesised score). It shows the **old prototype screens**.

---

## 16. Impact

- **Women**: faster help, fewer false alarms, help even with zero signal, protection under coercion.
- **Mothers**: early danger-sign detection, no missed vaccinations, mental-health support.
- **Children**: lost-child QR, missing-child first-hour pack, 1098, safe-touch stories.
- **Families**: access to benefits they are already entitled to.
- **Government partners**: the app connects users to 112, 181, 1098, 1930, 108, 14416, 15100, One Stop Centres and Anganwadis instead of building parallel systems.

## 17. Future ideas (from the Feature Document)

| Idea | Why |
|---|---|
| Missed-call SOS for feature phones | Women without smartphones give a missed call; contacts get an SMS |
| Sakhi volunteer network | Verified women volunteers within 500 m get an alert and can reach first |
| Low-literacy mode | Icon and voice only, no reading needed |
| Smartwatch / earbud trigger | Triple-tap to SOS without touching the phone |
| ASHA / Anganwadi dashboard | Health workers see high-risk mothers who need a visit |
| Women-safety insights for police | Anonymised hotspot trends to plan patrols, never personal data |
| Child-marriage / dowry reporting | Anonymous reports routed to 1098 or the Child Marriage Prohibition Officer |

---

## 18. Options for what to do next

These are the main directions; which one comes first depends on the event or goal.

| Option | Work | Why it matters | Rough size |
|---|---|---|---|
| A. Protect the work | `git init`, first commit, push to a private GitHub repository | Nothing is under version control today | Minutes |
| B. Demo hardening | Run every page in Telugu and Hindi; test mic and voice on a real Android phone over HTTPS; a Playwright smoke test of the 10 demo scenes; Lighthouse pass | Judges see demo mode; voice and mic are untested on a phone | 1–2 days |
| C. Real AI | n8n `assistant` workflow with Claude + RAG over the Acts; `incident-summary`; `scam-check` (Haiku); `walk-with-me` lines | The pitch says "AI"; today it's rules and templates | 2–4 days |
| D. Server backbone | Supabase auth (phone OTP), `incidents` + Realtime for the escalation ladder and "I'm on it", shared crowd reports, QR scans reaching the parent | Turns single-phone demos into multi-person flows | 3–5 days |
| E. On-device sound model | YAMNet in a Web Worker feeding `fusion.js` | Stronger false-alarm story | 1–2 days |
| F. OCR | Tesseract.js for plates and the MCP card | Two "planned" labels go away | 1–2 days |
| G. Android app | Capacitor shell: background mic, power button, BLE relay and tracker scan, geofences | Completes the zero-signal and tracker features | 1–2 weeks |
| H. Data and reviews | Phone the help points; health-professional, lawyer and nutritionist reviews; full Telugu / Hindi page text | Required before any public launch | People time |
| I. Film refresh | Re-capture the new UI, crossfades instead of black dips, cut to ≈ 2:15 | The film shows old screens | 1 day |

---

## 19. Appendix

### 19.1 Other documents in the project

| File | What it is |
|---|---|
| `README.md` | How to run, configure, test; security notes; launch checklist |
| `MOTHER001_Feature_Document.md` | Product feature list (49 features), false-alarm filter design, safety score design, demo video script, build priority |
| `docs/MOTHER001_Project_Document.pdf / .html` | Product document (problem, solution, users, every feature with why it exists) |
| `docs/IMPLEMENTATION_GUIDE.md / .pdf / .html` | Build guide: stack, design system, routes, build specs, backend tables and workflows, build order, testing checklist |
| `docs/DATA_VERIFICATION.md` | Full verification log with every source link |
| `docs/design/ui-reference-dashboard.png` | The UI reference image |
| `film/README.md` | How the demo film is built and re-rendered |
| `legacy/` | The old prototype (`index.html`, `script.js`, CSS files, `README.old.md`) |

### 19.2 Source files (lines)

| File | Lines | File | Lines |
|---|---|---|---|
| pages/shield-a.js | 727 | core/alerts.js | 333 |
| pages/map.js | 634 | core/emergency-ui.js | 314 |
| pages/sakhi.js | 607 | core/ui.js | 494 |
| pages/mother.js | 467 | core/store.js | 171 |
| pages/shield-b.js | 438 | core/voice.js | 127 |
| pages/settings.js | 379 | core/crypto.js | 118 |
| pages/vault.js | 244 | core/i18n.js | 114 |
| pages/yojana.js | 216 | core/location.js | 108 |
| pages/home.js | 168 | core/triggers.js | 97 |
| components/shell.js | 337 | core/settings.js | 96 |
| components/widgets.js | 193 | core/vault-key.js | 85 |
| routes.js | 206 | core/spring.js | 76 |
| router.js | 93 | ai/sound.js | 112 |
| main.js | 85 | ai/fusion.js | 66 |
| data/schemes.js | 283 | ai/safety-score.js | 54 |
| data/health.js | 138 | ai/text.js | 53 |
| data/legal-kb.js | 122 | ai/scam-rules.js | 46 |
| data/help-points.js | 95 | tests/logic.test.js | 181 |

### 19.3 Glossary

| Term | Meaning |
|---|---|
| OSC | One Stop Centre (Sakhi) for women affected by violence |
| MCP card | Mother & Child Protection card given when a pregnancy is registered |
| ASHA | Accredited Social Health Activist (village health worker) |
| ANM | Auxiliary Nurse Midwife |
| PMMVY | Pradhan Mantri Matru Vandana Yojana (maternity benefit) |
| PWDVA | Protection of Women from Domestic Violence Act, 2005 |
| POSH | Sexual Harassment of Women at Workplace Act, 2013 |
| BNS / BNSS / BSA | Bharatiya Nyaya Sanhita / Nagarik Suraksha Sanhita / Sakshya Adhiniyam, 2023 |
| ERSS | Emergency Response Support System (112) |
| YAMNet | A pre-trained sound classification model (521 classes) |
| RAG | Answering from retrieved source text |
| DLT | TRAI's registration system for commercial SMS in India |
| PWA | Progressive Web App: installable, works offline |
| Duress PIN | A second PIN that looks like a normal cancel / unlock but silently sends an SOS |
