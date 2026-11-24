# MOTHER:001 — Feature Document
**AI-powered safety, maternal-care and welfare companion for women and children in Bharat**
*Pilot region: Visakhapatnam (incl. Araku/ghat forest corridors), Andhra Pradesh & Telangana*

---

## 1. Problem & Vision

Women and children in India face three gaps that no single app closes today:

1. **Emergency gap** – Panic apps fail in dead zones (forest/ghat roads), go off by mistake (false alarms), and are forgotten because they are opened only during an emergency.
2. **Care gap** – Mothers miss danger signs during pregnancy and after delivery, miss vaccination dates, and struggle alone with postpartum stress.
3. **Rights gap** – Families do not know which government schemes, legal rights and helplines they are entitled to, or how to apply.

**MOTHER:001** is one app with four pillars — **Protect, Locate, Nurture, Empower** — in Telugu, Hindi and English, voice-first, and usable offline.

> Daily-use features (Mother + Yojana) keep the app open every day, so when an emergency happens the user already has it installed, set up and trusted.

---

## 2. Status Legend

| Tag | Meaning |
|---|---|
| ✅ **Built** | Working in the current prototype |
| 🎬 **Demo (Level 1)** | Will be shown working in the demo video |
| 🛠️ **Roadmap (Level 2)** | Designed; built during Dec / on-site phase |

---

## 3. Already Built in the Prototype ✅

| Module | What works today |
|---|---|
| **Microjournal** | Write/speak entries, mood (Safe/Unsafe/Danger), severity 1–5, AI sentiment analysis, anonymous mode, local storage |
| **Cluster Heatmap** | Leaflet map, colour-coded reports, time-decay, filters, nearby-unsafe alerts |
| **MOTHER Assistant** | AI chat for emotional & situational support, voice input, intent and emotion detection |
| **Safe Mode** | Live microphone analysis detecting screams, gunshots, loud noises and aggressive speech, with calibration |
| **SOS** | Press-and-hold SOS, voice SOS ("Help me"), silent/decoy PIN, GPS sharing, trusted-contact alert, n8n webhook automation |

---

## 4. Master Feature Set — 5 Tabs

### Tab 1 — 🛡️ Shield (Protect)

| Feature | Description | Phase |
|---|---|---|
| Telugu/Hindi voice SOS | Say "Kapadandi" / "Bachao" / "Help me" → SOS | 🎬 |
| Scream & distress sound detection | On-device sound model (YAMNet) detects screams, crying, glass breaking | ✅ / 🛠️ on-device model |
| **Smart False-Alarm Filter** *(new)* | Ignores TV, movies, songs, kids playing — see Section 5 | 🎬 |
| Agentic SOS | One trigger → WhatsApp + SMS to contacts, call 112, start audio/video recording, stream live location | 🎬 |
| Quick-dials | 112 (Emergency), 181 (Women Helpline), 1098 (Childline), 1930 (Cyber Crime), 108 (Ambulance), 14416 (Tele-MANAS) | 🎬 |
| Night-Drop & Safe-Shelter request | Request a safe drop or shelter bed at night; route + vehicle logged before the trip | 🛠️ |
| Zero-Signal 5-layer failover | (1) Dead-Man's-Switch ETA timer → (2) offline GNSS compass to nearest safe haven → (3) 140-char micro-SMS auto-retry → (4) Bluetooth relay via passing phones → (5) offline Check-Post QR pass | 🎬 simulator / 🛠️ full |
| **Code-Word SOS** *(new)* | A normal-sounding sentence ("Amma, perugu teesukuravali" – "Mom, I'll bring curd") silently triggers SOS while the attacker hears nothing unusual | 🎬 |
| **Fake Incoming Call** *(new)* | Schedules a realistic call ("Amma calling…") with pre-recorded Telugu voice to escape an uncomfortable situation | 🎬 |
| **Shake / Power-button ×5 SOS** *(new)* | SOS without unlocking or looking at the screen | 🛠️ |
| **Battery-Last-Gasp** *(new)* | At 5% battery, auto-sends last location + route to trusted contacts | 🛠️ |

### Tab 2 — 🗺️ Safe Map (Locate)

| Feature | Description | Phase |
|---|---|---|
| Visakhapatnam Safety Heatmap | Crowd reports with category, severity and automatic time-decay (no permanent "bad area" labels) | ✅ |
| Support-hub layers | Sakhi One Stop Centre (KGH), GVMC Night Shelters, Disha/police stations, 24×7 PHCs, Anganwadis, forest/highway check-posts — cached offline | 🎬 |
| **"Am I Safe Here?" Live Safety Score** *(new)* | See Section 6 | 🎬 |
| **Periodic Safety Check-In** *(new)* | In red zones / late night, app asks "Are you OK?" — no answer → auto-escalate | 🎬 |
| Safe-Travel Auto/Cab Watch | Scan the number plate (OCR), share trip, alert on route deviation or unexpected stop | 🛠️ |
| **Safe Route suggestion** *(new)* | Prefers main roads, busy areas and routes passing support hubs over the shortest route | 🛠️ |
| **24×7 Safe Spaces network** *(new)* | Pharmacies, petrol bunks, hospitals and shops that volunteer as "walk-in safe spaces" | 🛠️ |
| BalaSuraksha Lost-Child QR | QR tag on child's bag/ID; anyone scanning it pings the parent with the scan location | 🛠️ |

### Tab 3 — 🤱 Mother (Nurture)

| Feature | Description | Phase |
|---|---|---|
| MatruKavach danger-sign triage | Voice/tap checklist of pregnancy & newborn danger signs (bleeding, fits, high fever, baby not feeding) → red flag + 1-tap 108 | 🎬 |
| MCP Card scan & vaccination tracker | Scan the Mother & Child Protection card, auto-build vaccination timeline, voice reminders | 🎬 timeline / 🛠️ OCR |
| Manasu — postpartum check-in | Short mood check-ins; high-risk score → Tele-MANAS 14416 handoff | 🎬 |
| Poshan Thali | Budget local AP/Telangana meal plans for pregnancy and lactation | 🛠️ |
| **ASHA/Anganwadi link** *(new)* | Mother can share her checkup status with her local ASHA worker with one tap | 🛠️ |

### Tab 4 — 📜 Yojana (Empower)

| Feature | Description | Phase |
|---|---|---|
| Scheme finder | 15 Central + AP/Telangana schemes (PMMVY, Sukanya Samriddhi, Mission Vatsalya, NALSA legal aid, state girl-child schemes, etc.) with eligibility questions | 🎬 |
| Document checklist | Shows exactly which documents are needed and which are missing | 🎬 |
| Bilingual application generator | Pre-filled Telugu/English form PDF | 🛠️ |

### Tab 5 — 💬 Sakhi & Vault (Rights)

| Feature | Description | Phase |
|---|---|---|
| Sakhi legal & scheme chat | Answers with citations from laws and official scheme documents | 🎬 basic / 🛠️ full RAG |
| Complaint drafter | Drafts police / One Stop Centre / workplace (POSH) complaints in Telugu & English | 🛠️ |
| Missing-Child First-Hour Pack | One tap: photo, description, last location, ready-made message for police & 1098 | 🎬 |
| Calculator-disguised Vault | App looks like a calculator; real PIN opens vault, duress PIN shows fake data and silently alerts contacts | 🎬 |
| Tamper-proof evidence | Recordings and journal entries get a SHA-256 hash + timestamp; exported as a court-ready dossier | 🛠️ |
| **Scam / "Digital Arrest" call checker** *(new)* | User describes a suspicious call ("caller says he is CBI, asking money") → app flags known scam patterns and offers 1930 | 🎬 |
| **Morphed-photo / online harassment help** *(new)* | Step-by-step guide to report on cybercrime.gov.in and request takedown, with evidence capture | 🛠️ |
| **Hidden tracker scan** *(new)* | Scans for unknown Bluetooth trackers following the user | 🛠️ |

---

## 5. Smart False-Alarm Filter (TV / Movie / Noise Detection)

**Problem:** Sound-based SOS fires when a TV serial has a scream scene, a song is playing, or children are playing. False alarms destroy trust — families start ignoring alerts.

**Solution: "2-of-3 Confirmation + Cancel Window"**

An automatic SOS is sent only when **at least two independent signals agree**:

| Signal | What we check | Why it filters fake triggers |
|---|---|---|
| 🎙️ **Audio** | Scream / distress sound detected | Alone it is not enough |
| 📱 **Motion** | Accelerometer: phone falls, is snatched, user runs or struggles | A TV scream happens while the phone is still on a table |
| 📍 **Context** | Late night, red zone on heatmap, off usual route, away from home | Same sound at home at 8 pm in the living room = low risk |

**Additional fake-sound checks**

| Fake source | How it is detected |
|---|---|
| **TV / speaker audio** | Speaker sound is compressed: missing deep bass, flat volume, no breath sounds. Scores are lowered for "speaker-like" sound. |
| **Repeated pattern** | Movies give many screams at a steady level over minutes; a real attack is one sudden spike followed by changes in motion/location. |
| **Phone playing media** | If the phone itself is playing YouTube/music, its own audio is ignored. |
| **Not the user's voice** | Optional one-time voice enrolment — a scream matching the user's voice gets higher weight than a stranger's voice on TV. |
| **Children playing / festivals** | Calibration mode learns the normal noise level of home; Diwali/Sankranti fireworks are tagged as "loud noise", not "gunshot". |

**Cancel window:** Before an auto-SOS is sent, the phone vibrates and shows a **10-second countdown**. The user can cancel with the real PIN. Entering the **duress PIN** looks like a cancel but sends SOS silently. If nobody responds, SOS goes out.

**Fake crowd reports on the map** are filtered too: reporter must have actually been near the location, reports need confirmation from 2+ different users before turning an area red, and repeated spam lowers that reporter's trust score.

**Fake GPS:** Mock-location apps are detected so a person cannot fake the user's position during a shared trip.

---

## 6. Location-Wise "Am I Safe Here?" Check

A live **Safety Score (0–100)** for the user's current location, shown as Green / Amber / Red.

| Factor | Effect |
|---|---|
| Time of day | Late night lowers the score |
| Recent crowd reports nearby (time-decayed) | More recent unsafe reports → lower score |
| Distance to nearest police station / One Stop Centre / 24×7 safe space | Closer = higher score |
| Isolation | Far from main road / no other users nearby → lower score |
| Mobile signal & battery | Weak signal or low battery → lower score, offline mode pre-armed |
| Off planned route / unusual stop | Big drop in score |

**What the app does with the score**

- 🟢 **Green** – Nothing; normal use.
- 🟡 **Amber** – Shows nearest safe haven with distance & compass direction; suggests sharing live location.
- 🔴 **Red** – Starts **Safety Check-In** every few minutes ("Are you OK? Tap / say 'I'm fine'"). Two missed check-ins → trusted contacts get location + audio clip. Sound-SOS sensitivity increases automatically.

**Smart geofences**
- Alerts trusted contacts when the user reaches home / college / workplace ("Reached safely").
- Detects an **unusual stop** — e.g. phone stationary at an unknown place at 1 am for 20 minutes → check-in.
- Forest/ghat corridors (Araku) automatically switch to **Zero-Signal mode** before signal is lost.

---

## 7. More Ideas for Novelty (Future Scope)

| Idea | Why it is outstanding |
|---|---|
| **Missed-call SOS for feature phones** | Women without smartphones give a missed call to a number → their registered contacts get an SMS. True "Bharat" inclusion. |
| **Sakhi Volunteer network** | Verified women volunteers within 500 m receive an alert and can reach first, like a community first-responder system. |
| **Low-literacy mode** | Icon + voice only UI, no reading needed. |
| **Smartwatch / earbud trigger** | Triple-tap earbud or watch to SOS without touching the phone. |
| **ASHA / Anganwadi dashboard** | Health workers see high-risk mothers in their area who need a visit. |
| **Women Safety Insights for police** | Anonymised hotspot trends (time + category) to plan patrols — never personal data. |
| **Child-marriage / dowry reporting** | Anonymous reporting routed to 1098 / Child Marriage Prohibition Officer. |

---

## 8. Technology

| Layer | Technology |
|---|---|
| App | HTML/CSS/JavaScript PWA (installable, works offline via service worker) |
| Maps | Leaflet + OpenStreetMap; offline geo-pack in IndexedDB |
| AI – sound | Web Audio API analysis today → YAMNet (TensorFlow.js, on-device) |
| AI – language | Speech recognition in te-IN / hi-IN / en-IN; LLM assistant with retrieval (RAG) over legal & scheme documents |
| OCR | Tesseract.js (MCP card, documents, number plates) |
| Automation | n8n webhooks for SOS, alerts, escalation |
| Backend | Supabase (auth, database, pgvector) — sync only when user unlocks vault and is online |
| Security | Local encryption, SHA-256 evidence hashing, calculator disguise, duress PIN |

**Privacy by design:** Audio is analysed on the phone, not uploaded. Location is shared only during SOS / shared trips. Heatmap reports are anonymous and fade over time.

---

## 9. Impact

- **Women** – faster help, fewer false alarms, help even with zero signal.
- **Mothers** – early danger-sign detection, no missed vaccinations, mental-health support.
- **Children** – lost-child QR, missing-child first-hour pack, 1098 integration.
- **Families** – access to government benefits they are already entitled to.
- **Government partners** – connects users to existing services (112, 181, 1098, 108, 14416, One Stop Centres, Anganwadis) instead of building parallel systems.

---

## 10. Demo Video Script (≈ 3 minutes)

| Time | Scene | What to show | Voice-over |
|---|---|---|---|
| 0:00–0:15 | **Hook** | Dark road / forest ghat road visual, phone showing "No signal" | "Every day, women in India travel through places where one phone call can't get through. MOTHER:001 works even there." |
| 0:15–0:30 | **App intro** | Home screen with 5 tabs | "One app, four pillars: Protect, Locate, Nurture, Empower — in Telugu, Hindi and English." |
| 0:30–0:55 | **Voice SOS** | Say "Kapadandi" → SOS screen, contacts alerted, location shared, recording starts | "A Telugu voice command triggers SOS — WhatsApp, SMS, 112 and live location, in one step." |
| 0:55–1:20 | **False-alarm filter** ⭐ | Play a TV scream near the phone → app shows "Speaker audio detected – ignored". Then shake phone + scream → countdown → SOS | "Most apps panic at a TV serial. MOTHER:001 checks sound, motion and location together — and gives a 10-second cancel window." |
| 1:20–1:45 | **Safe Map + Safety Score** ⭐ | Visakhapatnam map, layers for KGH One Stop Centre, shelters, police; score turns Red at night; check-in pop-up | "The map knows where help is. When the area turns red, the app checks on you every few minutes." |
| 1:45–2:05 | **Zero-Signal mode** | Toggle "Offline simulator" → compass to nearest check-post, micro-SMS queued | "No internet? The offline compass points to the nearest staffed safe haven, and SOS SMS keeps retrying." |
| 2:05–2:25 | **Mother tab** | Vaccination timeline, tap "baby not feeding" → red flag → 108 button | "Daily care for mothers: danger-sign triage and vaccination reminders, so the app is used every day." |
| 2:25–2:40 | **Yojana + Sakhi** | Scheme finder showing eligible schemes, scam-call checker flagging "digital arrest" | "Know your schemes, your rights and spot scams — with a direct line to 1930." |
| 2:40–2:50 | **Calculator disguise** | App opens as calculator → PIN → vault | "Hidden in plain sight, protected by a duress PIN." |
| 2:50–3:00 | **Close** | Logo + tagline | "MOTHER:001 — Protect. Locate. Nurture. Empower." |

**Recording tips**
- Record on a phone screen (Android screen recorder) or browser at mobile size.
- Use the existing demo triggers (demo scream / gunshot buttons) for reliable sound demos.
- Keep each scene to one clear action; add captions in English + Telugu.

---

## 11. Build Priority (with limited time)

**Must show in demo (Level 1):**
1. Telugu voice SOS + quick-dials *(mostly built)*
2. Smart False-Alarm Filter — simple version: sound + motion + 10-sec cancel countdown
3. "Am I Safe Here?" score + check-in pop-up
4. Visakhapatnam support-hub pins + offline compass simulator
5. Mother tab: vaccination timeline + danger-sign cards
6. Scheme finder (static JSON list)
7. Calculator disguise screen

**Level 2 (Dec / on-site):** on-device YAMNet, plate OCR & route deviation, MCP card OCR, full legal RAG, application PDF generator, Bluetooth relay, evidence dossier export.
