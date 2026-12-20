# Final Demo Readiness — Phase-2 hackathon

**Device:** Physical OnePlus Nord 5 (`555e2e1f`, `CPH2707`, Android 17) — **installed & verified alive (`pid 31131`, 0 crashes)**  
**Safety rule:** Keep **Demo Mode ON** for all demos except the single controlled 3-SIM test to team-owned numbers. **Never auto-dial `112`.**

## MC-2 Checklist (R1 + R2)
- [x] App launches cleanly on OnePlus Nord 5 (`698 ms` cold start, `153 MB PSS`)
- [x] Permissions granted (`RECORD_AUDIO`, `SEND_SMS`, `ACCESS_FINE_LOCATION`, `ACCESS_BACKGROUND_LOCATION`, `POST_NOTIFICATIONS`)
- [ ] Download offline `te-IN` / `hi-IN` speech & TTS packs on phone (1-time setup)
- [ ] Demonstrate **Hold SOS**, **1-tap Siren**, **1-tap Fake Call ("Amma")**, **Voice SOS** (`"సఖి సహాయం"` / `"सखी मदद"`), **Secret Code Word → silent SOS**
- [ ] Demonstrate **Calc+ Disguise** (arithmetic, Real PIN unlock, Duress PIN silent SOS)
- [ ] Demonstrate **3-contact cellular SMS** (Wi-Fi/data OFF, SIM ON, team-owned numbers) + **Airplane Mode failure**
- [ ] Demonstrate **Maternal & Child Care** (LMP → ANC/TT/Td timeline, child 2-day reminder, Danger Check → PHC/108 + TTS)

## MC-3 Checklist (R3 + R4)
- [ ] Open **Offline Rights Q&A** in Airplane Mode → ask 3 Telugu questions (text or mic) → show official source, `sourceVersion`, disclaimer, **Read aloud** TTS, and `181`/`112`/`1098`
- [ ] Run `npx vitest run server/supabase/tests/phase2-rbac.test.ts` (or `./scripts/start.sh`) → show `woman_user` **200**, `trusted_contact` **403** on pregnancy, burst **429**, `admin` audit log (no secrets/coords)
- [ ] Show **Real-time user login** (`Menu → Account → My Account`, connected to Supabase staging)

## MC-4 Checklist (R1–R5 + NFR)
- [ ] Show **5-step onboarding** + replay, **Telugu/Hindi switch**, **TTS**
- [ ] Show **Lighthouse 12.8.2 = `100/100`** ([lighthouse-a11y.json](./evidence/lighthouse-a11y.json)) + **360px responsive web**
- [ ] Show **870/870 tests**, **`96.51%` V8 line coverage**, **`75/75` live Supabase staging**, `./scripts/setup.sh`, and [nord5-home.png](./evidence/nord5-home.png)
- [ ] Record 3-minute demo video

## Accounts Required
- Mobile staging login: synthetic staging demo users (via `npm run seed:demo-users`, never real personal accounts).
- Local RBAC API demo (`dev-api.ts`): `ananya.demo@kaumari.local` (`woman_user`), `kavitha.demo@kaumari.local` (`trusted_contact`), `admin.demo@kaumari.local` (`admin`).
