# MOTHER:001 — v3.0.0

Safety, maternal-care and welfare companion for women and children in India (pilot: Visakhapatnam and the
Araku / Ananthagiri ghat roads). **Protect · Locate · Nurture · Empower.** Telugu, Hindi, English. Works offline.
Demo mode is on by default: 112 / 108 / 181 / 1098 are never dialled.

| App | Where | Run |
|---|---|---|
| iPhone app (Expo SDK 58, React Native, native tabs) + **Apple Watch app** (SwiftUI) | `apps/mobile` | **docs/RUN_IOS_AND_WATCH.md** |
| Web PWA (47 pages, live-tracking & lost-child finder pages) | `apps/web` | `npm run web` → http://127.0.0.1:5173 |
| Admin portal (respond · verify · publish signed packs · ASHA · insights · audit) | `apps/admin` | `npm run admin` → http://127.0.0.1:5174 |
| Shared logic & data (126 tests) | `packages/core` | `npm test` |
| AI training & evaluation | `ml/` | `ml/README.md` |
| Optional backend (Supabase: RLS, audit chain, edge functions) | `server/supabase` | `server/supabase/README` in migrations |

```bash
export PATH="$HOME/.local/node/bin:$HOME/.gem/ruby/2.6.0/bin:$PATH" LANG=en_US.UTF-8
npm install && npm test
```

Read next: docs/ARCHITECTURE.md · docs/LIMITATIONS.md · docs/TEST_REPORT.md · docs/DEMO_SCRIPT.md ·
docs/WATCH_PROTOCOL.md · docs/SECURITY.md · docs/MODEL_CARDS/ · docs/DATA_CARDS/ · docs/REVIEWS.md.

Older reports (v2 web rebuild): docs/MOTHER001_Complete_Project_Report.md, docs/IMPLEMENTATION_GUIDE.md.
Android builds from the same Expo app (`npm run android`; see docs/ANDROID_BUILD_GUIDE.md); Wear OS and the DIY ESP32 band come in the next round.
