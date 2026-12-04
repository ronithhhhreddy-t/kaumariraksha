# Hackathon demo script — Kaumari Raksha (Phase-2 hackathon, AI for Bharat)

**Rules for every demo:** demo mode ON · synthetic accounts and data only · a team member's phone as
`DEMO_TEST_NUMBER` · never dial 112/108/181 or message real people · say "demo" whenever a number is simulated.

## Setup (30 min before)
```bash
export PATH="$HOME/.local/node/bin:$HOME/.local/bin:$PATH"; cd <repo>
npm run dev:api            # local backend (no Docker): sos / track / contact-ack + seed
# web wired to it (port 5175): launch config "mother001-localapi", or
VITE_SUPABASE_URL=http://127.0.0.1:54321 VITE_SUPABASE_PUBLISHABLE_KEY=local-dev-no-auth npm run dev -w @mother/web -- --port 5175
npm run admin              # admin portal :5174 (demo users)
npm run sim                # iPhone + Watch simulators (add -- --rebuild after native changes)
```
In a fresh browser profile clear site data for 127.0.0.1:5175 so onboarding appears.

| # | Show | How | Say (honestly) |
|---|---|---|---|
| 1 | Install | web: Chrome → Install app (PWA) | Works offline after the first load |
| 2 | Animated logo | reload the web app | Once per open; skipped with a disguise or reduced motion |
| 3 | Language | onboarding step 1, tap తెలుగు (spoken preview) | en / te / hi + Tenglish / Hinglish in Sakhi |
| 4 | Onboarding | contacts (try "12345" → rejected), permissions with reasons, PINs (demo 1234 / 9999), drill | Nothing is mandatory except language |
| 5 | Account | `#/login` | With a Supabase project: phone OTP / email link / Apple; here it says "not configured" — no fake login |
| 6 | Dashboard | finish onboarding | Readiness shows only what is really set up |
| 7 | SOS | iPhone or web: hold SOS 3 s (both run the same coordinator) | Plan with reasons; iOS needs one tap for SMS (shown as "composer opened", not "sent") |
| 8 | Location sharing | open the link from the SOS (or `#/track/demo-track-0001-kaumariraksha`) on a **second device or browser profile** — not a tab of her browser | Hashed, expiring link; first name only |
| 9 | Contact acknowledgement | on the tracking page tap "I am on my way" | Only "on my way" / "contacting services" stop escalation; "cannot help" moves to the next person |
| 10 | Sound detection | iPhone Safe Mode → scene simulator "scream at night" | Countdown, cancellable with PIN |
| 11 | TV / media false alarm | Safe Mode → "TV scream"; Sakhi: "the villain in the serial shouted help me lol" | Asks "Are you in danger?" instead of sending |
| 12 | Sakhi Telugu | "నా భర్త కత్తితో చంపేస్తానంటున్నాడు" → SOS card; "naa bharta roju kodutunnadu em cheyali" | On-device, cited (PWDVA), 181 |
| 13 | Sakhi Hindi | "मेरे पति मुझे मारते हैं, मैं क्या कर सकती हूँ?" | Same brain, Hindi reply, citations |
| 14 | Scam detection | Sakhi: "CBI nunchi call vachindi, digital arrest antunnaru" | 1930 within the golden hour |
| 15 | Maternal danger sign | `#/mother/danger-signs` or Sakhi: "7 months pregnant, swollen face and headache" | MCP-card signs only, never a diagnosis → 108 |
| 16 | Scheme finder | `#/yojana` | Eligibility rules; unverified state schemes are labelled |
| 17 | Offline | DevTools → Offline; Sakhi + SOS still work | Sync queues and retries when back |
| 18 | Admin incidents | admin → Live incidents (demo data) | District-scoped; duress flagged for responders only |
| 19 | AI evaluation | admin → AI operations → Evaluation | First-run held-out scores (60 / 62.5 / 73.4 %) next to later ones |
| 20 | Database records | `npm run test:db` output, or Supabase Studio on a staging project | 107 RLS assertions; nothing deployed to production |

**If asked "is it production-ready?"** — No: backend not deployed, admin sign-in not yet tried on a live project, Android not built, sound
detection evaluated only on simulated classifier outputs, legal/clinical/language review pending.
