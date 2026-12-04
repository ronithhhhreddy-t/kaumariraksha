# Final deployment guide — MOTHER:001 / Kaumari Raksha

**State on 26 Nov 2026:**
- **Staging deployed:** project `MOTHER-001` (`ngovjdgkbuzsjxhkgdwr`) runs migrations 0001–0010, the demo seed and the 4 Edge Functions.
- **Region:** **Tokyo (ap-northeast-1)**, used as staging by the owner's choice. Production belongs in a new **Mumbai** project.
- **Staging auth:** email confirmation is **off** on staging only.
- **Live tests:** `npm run test:live` checks the deployment.

All commands run from the repository root. Toolchain notes are in `docs/ENVIRONMENT_SETUP.md`. The paths are:
- Node: `~/.local/node/bin`
- JDK 17: `~/.local/jdk-17`
- Android SDK: `~/Library/Android/sdk`
- CocoaPods: `~/.gem`

## 1. Development commands
| What | Command |
|---|---|
| Install | `npm install` |
| Web app (Vite, port 5175) | `npm run web` |
| Admin portal | `npm run admin` |
| Local Supabase-compatible API (no Docker: PGlite + Edge Function logic) | `npm run dev:api` |
| iPhone + Apple Watch simulators (Release) | `npm run sim` (after native changes: `npm run sim -- --rebuild`) |
| Android emulator or USB phone (release APK) | `npm run android` (after config changes: `npm run android:rebuild -w @mother/mobile`) |
| One-time Android toolchain | `zsh scripts/android-toolchain.sh` |

## 2. Tests (all must pass before a release)
| Suite | Command | Last result |
|---|---|---|
| Everything below in one go | `npm test` | |
| Shared core (SOS coordinator, PINs, crypto, Sakhi, sound, sync) | `npm run test:core` | 200 / 200 |
| Web | `npm test -w @mother/web` | 19 / 19 |
| Admin | `npm test -w @mother/admin` | 20 / 20 |
| Mobile (menu config, Android icon map) | `npm test -w @mother/mobile` | 10 / 10 |
| Database: RLS + migrations + Edge Function logic (PGlite) | `npm run test:db` | 107 / 107 + 6 / 6 |
| Watch logic (XCTest) | `npm run test:watch` | 5 / 5 |
| Typecheck | `npm run typecheck` and `npx tsc -p apps/mobile --noEmit` | clean |
| Navigation, iPhone simulator (55 menu items) | `npm run test:nav:ios` | 55 / 55 |
| Navigation, Android emulator (55 menu items) | `npm run test:nav:android` | 55 / 55 |
| Sakhi evaluation | `node --experimental-strip-types ml/eval/sakhi/run.ts` | see `AI_EVALUATION_REPORT.md` |

## 3. Environment files
Copy each `.env.example` to `.env.local` next to it: root, `apps/web`, `apps/admin`, `apps/mobile`, `server/supabase`.
**Never commit them.**

Clients get only the Supabase URL and the **publishable / anon** key. The service-role key, SMS provider keys and
`MOTHER_WEB_BASE` are Edge Function secrets only. Production mobile builds use `MOTHER_DEMO=false` (`eas.json`).

## 4. Supabase (backend), in this order
```bash
supabase login
```
```bash
supabase projects list
```
Confirm the ref and that the **region is ap-south-1 (Mumbai)** before pushing anything.
```bash
supabase link --project-ref <ref> --workdir server
```
```bash
supabase db push --workdir server --dry-run
```
Read the dry run (migrations 0001–0008), then push:
```bash
supabase db push --workdir server
```
```bash
supabase secrets set --env-file server/supabase/.env.local --workdir server
```
```bash
supabase functions deploy sos track contact-ack publish-pack --workdir server
```
**Then, in the dashboard:**
- Auth providers: phone OTP (needs an SMS provider), email magic link, Apple.
- MFA (TOTP) for admins.
- Redirect URLs.
- `pg_cron` + `run_retention()`.
- Point-in-Time Recovery.
- `supabase db advisors`.

**Staging only:**
```sql
update private.app_environment set name = 'staging';
```
Then run `server/supabase/seed/dev.sql`. It refuses to run in production.

Smoke test (staging):
```bash
curl -s -X POST "$URL/functions/v1/track" -H 'content-type: application/json' -d '{"token":"demo-track-0001-kaumariraksha"}'
```

## 5. Web PWA
```bash
npm run web:build
```
- **Output:** `apps/web/dist`, a static site for any HTTPS host. The CSP is tightened to `self` + the Supabase origin.
- **Routing:** serve `index.html` for `/` (hash routes).
- **Tracking links:** set the `MOTHER_WEB_BASE` secret to the public URL so tracking links point to it.

## 6. Admin portal
```bash
npm run admin:build
```
- **Build settings:** set `VITE_ENV=staging|production` and the Supabase values.
- **Sign-in:** Supabase Auth with password + TOTP and an `aal2` gate (code merged, **untested against a live project**).
- **Hosting:** host it behind SSO / VPN if possible.

## 7. iPhone + Apple Watch
- **Simulators:** `npm run sim`.
- **Device / TestFlight:** see `IOS_BUILD_GUIDE.md`. You need an Apple Developer team (`APPLE_TEAM_ID`), signing for the app and watch targets, App Store privacy answers, and a background-location justification video.

## 8. Android
- **Emulator / USB phone:** `npm run android`.
- **Play Store:** see `ANDROID_BUILD_GUIDE.md`. You need an upload key or EAS, the AAB, the data-safety form, the background-location declaration, and the foreground-service declaration.

## 9. Hackathon demo
Follow `HACKATHON_DEMO_SCRIPT.md`. Short version:
1. `npm run dev:api` and `npm run web` (local backend, so tracking links work).
2. Open the apps:
   - iPhone: `npm run sim`, unlock the PayLite disguise with **1234** (9999 = silent SOS)
   - Android: `npm run android`
3. Show:
   - Home → hold SOS 3 s → the plan with honest states → cancel with the PIN → SOS history
   - Sakhi in Telugu / Hindi
   - the Safe Map
   - the More tab / ☰ menu
   - the web tracking page
   - the admin AI-operations page

Demo mode is on: 112, 108, 181 and 1098 are never dialled, and seed contacts use the non-mobile +91 55555 series.

## 10. Release checklist
- [ ] Supabase region confirmed ap-south-1
- [ ] migrations pushed
- [ ] RLS suite run against staging
- [ ] functions + secrets deployed
- [ ] Auth providers + admin MFA configured
- [ ] PITR backups on
- [ ] retention cron scheduled
- [ ] DLT-registered SMS templates approved **before** demo mode is ever turned off
- [ ] legal, clinical and native-speaker (Telugu / Hindi) review done
- [ ] physical iPhone + Android phone tested (SOS, background location, SMS composer, microphone)
- [ ] iOS signing / TestFlight
- [ ] Android upload key, AAB and Play declarations
