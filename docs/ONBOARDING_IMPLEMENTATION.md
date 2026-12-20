# Onboarding (v6)

_16 Dec 2026. Code: `apps/mobile/app/onboarding.tsx`, shared sign-in form `apps/mobile/src/ui/account-form.tsx`,
auth `apps/mobile/src/platform/auth.ts` + rules `auth-rules.ts` (tests in `apps/mobile/tests/auth-rules.test.ts`).
The web app keeps its own 12-step `/welcome` flow from v4._

## Flow

The brief's 12 screens map onto the existing step machine (one encrypted `onboarding.step` index, so a killed app
resumes on the same step; Back works; every step except Welcome / Language / Path / PINs / Summary can be skipped).

| # | Brief screen | Step(s) | Notes |
|---|---|---|---|
| 1 | Welcome | `welcome` (new) | Orchid atmosphere, "Your safety. Your journey. *Your Sakhi.*", Get started / I already have an account (shown only when the build has a server) |
| 2 | Language | `language` | English · తెలుగు · हिन्दी with a spoken sample; sets app + SOS-message language |
| — | Quick or Full | `path` | Quick ≈ 2 min: contacts → PINs → permissions → summary |
| 3 | Meet Sakhi | `sakhi` (new) | Hear her greeting in the chosen language with the **device voice she will actually hear**; pick from installed voices (quality shown); Slower / Normal / Faster; read-aloud on/off. Says plainly when no voice is installed, and whether voice input is on-device, needs internet, or (Android) not available |
| 4 | Create account | `account` (new) | Optional. Email + password, or phone + 6-digit SMS code with a 60 s resend cooldown; "Continue as guest" |
| 5 | Basic profile | `about` | Name, phone, age group, SOS-message language, Home location |
| 6 | Trusted contacts | `contacts` | Now explains what contacts receive; can continue without contacts after a warning that only 112 would be called |
| 7 | Emergency setup | `pins`, `triggers`, `medical`, `wearable`*, `voice`*, `disguise`, `drill` | Practice drill runs in demo mode (never dials 112/108/181) |
| 8 | Permissions | `permissions` | One at a time with why / what happens if denied; Bluetooth and camera are asked only inside Tracker Scan / Camera Check |
| 9 | Offline safety | `offline` (new) | What works offline (SOS, Sakhi, library, help points — built in), per-language voice installed or not, what needs internet, link to offline map packs |
| 10 | Safety preferences | `prefs` (new) | Alert sensitivity, arrival check-ins, Sakhi reads aloud, siren vs vibration only |
| 11–12 | Readiness → enter | `summary` (replaces `done`) | "Ready for an emergency" only when contacts + PINs + location are all set; otherwise "Almost ready" with what each missing item means. No percentage. |

\* iPhone only.

The old final screen said "You're protected" with a percentage; it is gone. On finish, if signed in, the name and
language are saved to `profiles` / `user_preferences` (RLS: her own row only).

## Accounts

- Email + password: Supabase Auth REST (unchanged), now in a shared `AccountForm` used by onboarding and More → My Account.
- **Phone OTP (new)**: `sendPhoneOtp` → `POST /auth/v1/otp`, `verifyPhoneOtp` → `POST /auth/v1/verify`.
  **SMS auth is disabled** in `server/supabase/config.toml` (no SMS provider configured), so today the server refuses
  and the form says "Sign-in by SMS is not switched on for this server yet. Use email instead." — it never shows
  "code sent" unless the server accepted the request. To enable: configure an SMS provider (Twilio / MessageBird /
  Vonage, DLT-registered template for India) in the Supabase dashboard for the project, then set
  `[auth.sms] enabled = true`.
- Phone users have no email: the session shows `+<number>`.
- Session in Keychain / Keystore, refresh before expiry, sign-out keeps local data, password reset email, account
  deletion request — all pre-existing.

## Verification

- Typecheck clean; `apps/mobile` tests 31 passing (3 new OTP-rule tests, 2 new web-parity tests).
- Simulator screenshots: see `docs/FINAL_PRODUCT_COMPLETION_REPORT.md` §Evidence.
- **Not tested**: phone OTP against a server with SMS enabled; Android rendering of the new steps; a physical device.
