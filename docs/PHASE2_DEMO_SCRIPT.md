# Phase-2 hackathon — Phase-2 Mentor Demo Script

**HWA26-LD9B · HWA26-LD9B · HWA26-LD9B · Kaumari Raksha (MOTHER:001)**

> Safety rule: Always use **Demo Mode** and **synthetic team-owned test contacts** (`+91 55555 xxxxx`). Never auto-call `112` during tests or demos.  
> **Hardware note:** Physical OnePlus Nord 5 trials are currently pending (`docs/PHASE2_HARDWARE_VERIFICATION.md`); clearly distinguish transcript/logic benchmarks from live device demos during MC-2/MC-3/MC-4.

---

## MC-2 Demo (R1 + R2)
1. **Offline Voice SOS (R1.1–R1.4)**:
   - Turn Wi-Fi & mobile data OFF (keep cellular ON only for controlled 3-SIM test).
   - Tap **Hold SOS** on Home (or speak `"సఖి సహాయం"` / `"सखी मदद"`).
   - Show immediate visual/haptic response, honest SMS status chips (`queued` / `sent_to_carrier` / `delivered` / `failed`), and Airplane Mode failure test.
   - Tap **Siren** (1 tap) and **Fake Call** (1 tap) on Home.
   - Open Protect → Triggers to show compliant Android **5× Power-Button Emergency SOS** system settings button.
2. **Maternal & Child Care (R2.1–R2.4)**:
   - Open **Maternal & Child Care** from Home.
   - Enter LMP date → show gestational week/day, trimester, 4 ANC visits, 3 TT/Td vaccines, IFA/Calcium guidance, NHM MCP Card disclaimer.
   - Add synthetic child profile → show scheduled **2-day reminders** (Android WorkManager / `expo-notifications`).
   - Run **Danger Check**: tap `Yes` on swelling / fever / bleeding → show `"Go to PHC now"` or `108` emergency referral, nearest PHC, and **Read aloud** TTS.

## MC-3 Demo (R3 + R4)
1. **Offline Rights Q&A & Helplines (R3)**:
   - Disable internet; open **Offline Rights Q&A**.
   - Ask 3 Telugu questions:
     - `"పని చేసే చోట నన్ను ఎవరైనా వేధిస్తే నేను ఏం చేయాలి?"` → POSH Act s.9
     - `"అత్తారింటి నుండి బయటకు గెంటేస్తే?"` → PWDVA 2005 s.17 (or filter DV Act)
     - `"ప్రసూతి సెలవు ఎన్ని వారాలు?"` → Maternity Benefit Act 26 weeks
   - Tap **Read aloud** TTS + show official source & disclaimer + one-tap **181 / 112 / 1098** buttons.
2. **Role-Based Access, 403, 429 & Audit Log (R4)**:
   - Run `vitest run server/supabase/tests/phase2-rbac.test.ts` (or curl against `./scripts/start.sh`).
   - Log in as `ananya.demo@kaumari.local` (`woman_user`) → `GET /api/me/pregnancy` returns **200**.
   - Log in as `kavitha.demo@kaumari.local` (`trusted_contact`) → `GET /api/shared/alerts` returns **200**; `GET /api/me/pregnancy` returns **403**.
   - Burst requests → **429 Too Many Requests** with `Retry-After`.
   - Log in as `admin.demo@kaumari.local` (`admin`) → `GET /api/admin/audit` shows safe metadata entries including `403` and `sos.trigger` (zero passwords/tokens/coords).

## MC-4 Demo (R1–R5 + NFR — 3-Minute Video Outline)
- `0:00–0:25` — Problem + Kaumari Raksha 5-step onboarding + switch to Telugu.
- `0:25–1:05` — Offline Home: 1-tap Siren, Fake Call, Hold SOS, Voice SOS trigger & timing (`< 5 s`).
- `1:05–1:45` — Maternal & Child Care: Pregnancy timeline (ANC, TT/Td), child 2-day reminder, danger check + TTS.
- `1:45–2:20` — Offline Rights Q&A (50 curated pairs, Telugu TTS, 181/112/1098).
- `2:20–2:45` — R4 Security demo (200 / 403 / 429 / Audit log).
- `2:45–3:00` — NFR metrics (870/870 tests, **96.51% core line coverage**, eval scores, 360px CSS check, `./scripts/setup.sh`).
