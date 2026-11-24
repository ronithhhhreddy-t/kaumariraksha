# MOTHER:001

Safety, maternal-care and welfare companion for women and children in Visakhapatnam, Andhra Pradesh.
**Protect · Locate · Nurture · Empower.** Telugu, Hindi and English, voice-first, works offline.

Built from `docs/IMPLEMENTATION_GUIDE.md`: 49 pages, all reachable from the menu.

## Run it

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm test           # 24 unit tests (fusion, safety score, scam rules, plates, voice, schemes, crypto)
npm run build      # production build in dist/ (service worker + offline cache)
```

Microphone, camera and motion need HTTPS or `localhost`. Use Chrome on Android for voice recognition in Telugu and Hindi.

## Demo mode (on by default)

- 112, 108 and 181 are **never** dialled. Calls, SMS and WhatsApp go to your test number (Settings → Demo mode), or are simulated on screen.
- Location is simulated in Visakhapatnam. Tap the map to move. Turn this off in Settings → Permissions.
- Settings → Demo mode → **Use demo PINs** sets real PIN `1234` and duress PIN `9999`.
- Fast timers: escalation every 20 s, check-ins every 30 s, short walks.
- Settings → Demo mode has a 10-scene demo script that links to each feature.

## Configuration

Copy `.env.example` to `.env.local`. All `VITE_*` values ship to the browser, so **never put secrets there**. LLM, WhatsApp and SMS keys belong in n8n or Supabase Edge Functions.

- `VITE_N8N_URL`: the webhook for the Sakhi assistant, SOS dispatch, incident summaries, walk lines and the scam check. Leave it empty to run fully on the phone; every feature has a local fallback. The prototype's old webhook address is in `legacy/script.js`.
- The production Content-Security-Policy only allows connections to the app itself and the n8n origin (`vite.config.js`).

## Structure

```
index.html            app shell (CSP, manifest)
public/               service worker, icons, manifests (normal + calculator disguise)
src/main.js           boot
src/routes.js         every page, titles in te / hi / en, status (works today / demo / Android)
src/router.js         hash router, disguise and duress-decoy gates
src/styles/           tokens, base (shell), components, pages
src/core/             store (IndexedDB), crypto, location, voice, alerts (SOS engine), emergency UI,
                      n8n, settings, triggers, arrival timer, vault key, reminders
src/ai/               false-alarm fusion, safety score, scam rules, sound analysis, plate / text
src/data/             help points, helplines, schemes, danger signs, vaccines, meals, stories, legal summaries
src/pages/            home, shield-a/b, map, mother, yojana, sakhi, vault (+ calculator), settings
tests/                Vitest unit tests
legacy/               the previous single-page prototype (kept for reference)
```

## Security notes

- PINs are stored only as salted PBKDF2-SHA-256 hashes (250,000 rounds). Wrong PINs are throttled: 5 tries, then 30 s doubling, up to 1 hour.
- The duress PIN shows "SOS cancelled" or a plain "Files" decoy with no app menu, and silently sends an SOS. It can never reach the real app.
- The journal and SOS recordings are encrypted at rest with a non-exportable device key. Once a PIN is set, they also need the PIN. Vault notes and the DV safety plan are encrypted with the PIN key.
- Every evidence item has a SHA-256 hash. The dossier lists them with a bundle hash and a BSA 2023 s.63 certificate template.
- All HTML is built with an escaping template (`html```).

## Before any public launch

- **Verify the data.** Help-point names and pins, schemes, danger signs, the vaccine schedule, meals and legal summaries are marked for verification by official sources, a health professional or a lawyer. Demo data is labelled on screen.
- **Android-only features:** power-button SOS, background listening, Bluetooth relay, tracker scan, silent SMS and background geofences. Each has a labelled simulator on the web.
- **Planned:** on-device YAMNet sound model, OCR (plates, MCP card), Supabase sync, full legal RAG and filling the official PDF forms.
