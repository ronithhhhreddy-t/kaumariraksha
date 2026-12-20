# Kaumari Raksha — Project MOTHER:001

**HWA26-LD9B · Phase-2 final (`phase2-final`)**

An offline-first safety and care companion for women in rural Andhra Pradesh and Telangana, for **Android and iOS** (with an Apple Watch app) in **Telugu, Hindi and English**.

- **R1 Offline voice SOS:** long-press, 5 taps or a spoken Telugu/Hindi keyword (recognised on the phone). SMS with GPS goes to up to 3 trusted contacts over the cellular radio, with no internet. Siren and fake call are one tap.
- **R2 Maternal and child care:** pregnancy timeline with ANC visits and TT/Td from the MCP card, child immunisation with reminders 2 days before, and a voice danger-sign check ("go to PHC now", nearest PHC).
- **R3 Rights and helplines offline:** 50 curated Q&A pairs (DV Act, Maternity Benefit Act, POSH) with sources, offline matching, and one-tap 181 / 112 / 1098.
- **R4 Security:** roles (woman user, trusted contact, admin) with 403 for the wrong role, strict validation, 429 rate limits, scrypt hashing, owner-only Postgres RLS, and a tamper-resistant audit log.
- **R5 Accessibility:** a full Telugu/Hindi/English UI, read-aloud in the selected language, 360 px layouts (Lighthouse accessibility 100), and a 5-step onboarding you can replay.

Requirement-by-requirement proof (file, test, screenshot) is in **[EVIDENCE.md](EVIDENCE.md)**. Screenshots (`screenshots/`) and the full documentation PDF (`HWA26-LD9B_docs.pdf`) are submitted as separate files and are not stored in git, which keeps the repository small.

## One-Page Architecture

```mermaid
flowchart TB
  subgraph Clients["Client Apps (Offline-First)"]
    MOB["Mobile App (Expo SDK 58 / RN 0.88)\nAndroid & iOS + Apple Watch"]
    WEB["Web PWA (Vite + IndexedDB)\n360px Responsive"]
    ADM["Admin Portal (React + TS)\nMFA (aal2) · Audit Viewer"]
  end

  subgraph Native["Android Native Module (Kotlin)"]
    SMS["SmsSender.kt\nSmsManager + Sent/Delivered"]
    VOICE["OfflineVoiceSos.kt\nEXTRA_PREFER_OFFLINE + Plug-in"]
    PWR["PowerButtonHelper.kt\nSafety Center Settings"]
    WM["VaccineReminderWorker.kt\nWorkManager 2-day Alerts"]
  end

  subgraph Core["@mother/core (Pure Shared TypeScript)"]
    SOS["R1: SOS Coordinator\nvoice-sos.ts · TimingTracker"]
    CARE["R2: Maternal & Child Care\nmaternal.ts · MCP Card Rules"]
    RIGHTS["R3: 50 Rights Q&A\nrights-qa.ts · rights-matcher.ts"]
    SEC["R4: Input Validation & Redaction\nsecurity.ts · i18n (en/te/hi)"]
  end

  subgraph Backend["Backend & Database (PGlite Local / Supabase)"]
    API["RBAC API (dev-api.ts / Edge Functions)\nscrypt · HMAC · 403 · 429"]
    DB["PostgreSQL Migrations 0001–0018\nOwner-only RLS · Hash-chained Audit Log"]
  end

  MOB --> Native
  MOB --> Core
  WEB --> Core
  ADM --> Backend
  MOB --> API
  API --> DB
```

### How an offline SOS flows

```
voice keyword / long-press / 5 taps
        │  (on the phone, no network)
        ▼
 @mother/core SOS coordinator ──► siren / fake call (one tap)
        │
        ├─► GPS fix (no data needed) ──► SMS text with location link
        │                                   └─► Android SmsManager → up to 3 contacts (cellular, no internet)
        ├─► airplane mode? → queue SMS + open 112 dialler (never claims "sent")
        └─► when online: Supabase Edge Function `sos` → incident + tracking links + audit row
```

## Repository layout

| Path | What it is |
|---|---|
| `packages/core` | Shared TypeScript logic: SOS coordinator, voice keyword (`voice-sos.ts`), maternal care (`maternal.ts`), rights Q&A (`data/rights-qa.ts`, `rights-matcher.ts`), validation (`security.ts`), i18n. 680 tests |
| `apps/mobile` | Expo SDK 58 / React Native app for Android and iOS; native module `modules/mother-native` (Kotlin: SmsSender, OfflineVoiceSos, VoskTelugu, VaccineReminderWorker; Swift: speech, BLE); watchOS app in `targets/watch` |
| `apps/web` | Offline PWA (Vite) on the same core |
| `apps/admin` | Admin portal (React + TS): roles and permissions, audit log, incidents |
| `server/supabase` | Postgres migrations 0001–0020 with RLS, Edge Functions, local API `tests/local/dev-api.ts`, RLS/DB tests |
| `ml/eval` | Evaluation harnesses: voice keyword, maternal danger signs, rights Q&A |
| `scripts` | `setup.sh`, `start.sh`, `perf-sos.ts`, `scan-secrets.ts`, device test helpers |
| `docs` | Requirement docs (R1–R5, NFR), security review, evidence logs (`docs/evidence/`) |

## Quick start (one command)

Requirements: Node.js ≥ 22.13. No paid accounts or API keys are needed for the local mode.

```bash
./scripts/setup.sh      # creates .env.local from templates, installs, typechecks, runs the R1/R2/R3 evals and the SOS perf check
./scripts/start.sh      # local Phase-2 API on http://127.0.0.1:54321 + web app on http://127.0.0.1:5173
```

Or with Docker:

```bash
docker compose up --build    # API container (healthcheck on /health)
```

Synthetic local accounts (password from `MOTHER_DEMO_PASSWORD`, default `DemoLocal#2026!`): `ananya.demo@kaumari.local` (woman_user), `kavitha.demo@kaumari.local` (trusted_contact), `admin.demo@kaumari.local` (admin).

```bash
# Example: the trusted contact may not read pregnancy data (403)
TOKEN=$(curl -s -X POST localhost:54321/api/auth/login -H 'content-type: application/json' \
  -d '{"email":"kavitha.demo@kaumari.local","password":"DemoLocal#2026!"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')
curl -i localhost:54321/api/me/pregnancy -H "authorization: Bearer $TOKEN"   # HTTP 403
```

### Mobile apps

```bash
npm run android     # Android: JDK 17 + Android SDK (scripts/android-toolchain.sh); builds, installs and opens the app
npm run sim         # iOS + Apple Watch simulators (macOS + Xcode)
./scripts/fetch-telugu-model.sh   # downloads the offline Telugu Vosk model (not stored in git, 122 MB)
```

## Environment variables

Every app has a `.env.example`; `setup.sh` copies it to `.env.local`, which is git-ignored. Secrets live only there.

| Variable | Where | Purpose |
|---|---|---|
| `MOTHER_API_PORT` / `MOTHER_API_HOST` | local API | port (54321) and host (127.0.0.1) |
| `MOTHER_SESSION_SECRET` | local API | HMAC secret for session tokens (random per start if unset) |
| `MOTHER_DEMO_PASSWORD` | local API | password of the synthetic demo accounts |
| `MOTHER_RATE_LIMIT_MAX` / `MOTHER_RATE_LIMIT_WINDOW_S` | local API | rate limit (20 requests / 60 s) |
| `MOTHER_ALLOWED_ORIGIN` | local API | CORS origin |
| `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `apps/mobile` | optional cloud sync (the app works offline without them) |
| `EXPO_PUBLIC_EVIDENCE_PUBLIC_KEY`, `EXPO_PUBLIC_RELAY_INBOX_PUBLIC_KEY` | `apps/mobile` | public keys for encrypted evidence / Bluetooth relay |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_ENV` | `apps/web`, `apps/admin` | optional backend; `VITE_ENV=demo` runs the admin portal on fake data |
| `SUPABASE_PROJECT_REF`, `SUPABASE_DB_PASSWORD` | `server/supabase` | deploying migrations / functions |
| `SMS_PROVIDER*`, `TWILIO_*`, `WHATSAPP_*` | `server/supabase` | optional server-side SMS / WhatsApp (sandbox only); on-phone SMS needs none |

## Tests

```bash
npm run test:phase2     # R1/R2/R3 evals + SOS perf + every test suite (exit 0)
npm test                # unit, integration, Swift/TS vectors, DB + RLS (PGlite, no Docker needed)
npm run test:coverage   # coverage of the main logic (packages/core)
npm run eval:voice-sos  # R1.4 Telugu/Hindi/English keyword detection + false triggers
npm run eval:maternal   # R2.4 20 danger-sign scenarios
npm run eval:rights     # R3.2 20 offline rights questions
npm run perf:sos        # NFR.1 SOS start latency
npm run test:db         # Postgres RLS / role tests on migrations 0001–0020
```

Latest run (20 Dec 2026), log in `docs/evidence/`:

| Check | Result |
|---|---|
| Voice keyword (te / hi / en) | 23/24 = 95.8 % (te 10/10, hi 9/10); 0 false triggers |
| Danger-sign advice | 20 / 20 |
| Offline rights answers | 17 / 20 = 85 %; 2/2 out-of-scope refused |
| SOS start | p95 0.031 ms (target < 5 s) |
| Test suites | 1 073 passed, 0 failed |
| Coverage (`packages/core`) | 96.97 % lines · 85.05 % branches |
| Lighthouse accessibility (360 px) | 100 / 100 |

## Security

- Passwords: scrypt with a random salt, constant-time compare. PINs are stored as salted hashes on the phone's secure store.
- Roles are checked on every API route (403) and in Postgres row-level security (owner-only access to pregnancy, child, medical and contact rows).
- Validation: strict type and range checks, unknown-field rejection (blocks `role: "admin"` injection), 64 KB body cap, and 429 with `Retry-After`.
- Audit: `private.write_audit()` records user, role, action, target, result, request id and time. Clients can't insert rows. Sensitive tables have audit triggers.
- Logs and responses never include passwords, tokens, coordinates or medical values (`redactForLog`). `scripts/scan-secrets.ts` checks builds for keys.

## Documentation

- [EVIDENCE.md](EVIDENCE.md): every requirement mapped to code, test, screenshot and video
- [docs/R1_OFFLINE_VOICE_SOS.md](docs/R1_OFFLINE_VOICE_SOS.md) · [R2](docs/R2_MATERNAL_CHILD_CARE.md) · [R3](docs/R3_OFFLINE_RIGHTS_KNOWLEDGE.md) · [R4](docs/R4_ROLE_SECURITY_AUDIT.md) · [R5](docs/R5_LANGUAGE_ACCESSIBILITY.md) · [NFR](docs/NFR_PERFORMANCE_REPORT.md)
- [docs/PHASE2_REQUIREMENTS_TRACEABILITY.md](docs/PHASE2_REQUIREMENTS_TRACEABILITY.md): device test log
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [docs/SECURITY_REVIEW.md](docs/SECURITY_REVIEW.md)

## Safety notes

- On a real phone an SOS texts the real trusted contacts. 112 is never dialled automatically; it needs one tap.
- Android reserves 5 power-button presses for its own Emergency SOS. The app links to that setting and also starts SOS on 5 taps of its own button.
- All accounts and data used in tests and screenshots are synthetic.
