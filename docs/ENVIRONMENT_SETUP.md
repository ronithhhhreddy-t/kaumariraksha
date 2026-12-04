# Environment setup

```bash
export PATH="$HOME/.local/node/bin:$HOME/.local/bin:$HOME/.gem/ruby/2.6.0/bin:$PATH" LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
cd <repo> && npm install
```

## Three environments
| | Development | Staging | Production |
|---|---|---|---|
| Data | synthetic seed (`seed/dev.sql`) | test accounts + synthetic seed | real registered users only |
| `private.app_environment` | development | staging | production (default) |
| Demo mode in apps | on | on | off only after DLT SMS + real contacts are verified |
| Auth | local / staging project | staging project | production project, MFA for every admin |
| SMS | never sent | test numbers only | DLT-registered provider |

## Env files (copy the `.env.example` next to each; never commit the real file)
| App | File | Values |
|---|---|---|
| Web | `apps/web/.env.local` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_AUTH_APPLE`, `VITE_DEMO_MODE`, `VITE_DEMO_TEST_NUMBER` |
| iPhone | `apps/mobile/.env` | `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `EXPO_PUBLIC_DEMO_MODE`, `EXPO_PUBLIC_WEB_BASE`, … |
| Admin | `apps/admin/.env.local` | `VITE_ENV` (demo / staging / production), `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` |
| Server | `server/supabase/.env.local` | `MOTHER_WEB_BASE`, `TRACK_LINK_TTL_MINUTES`, `CONTENT_PACK_SIGNING_KEY`, `SMS_PROVIDER_URL/KEY`, `SMS_SENDER_ID`, `SMS_DLT_TEMPLATE_ID` → `supabase secrets set --env-file server/supabase/.env.local --workdir server` |
Only the project URL and the **publishable** key may appear in an app. Service-role and SMS keys live only in Supabase secrets.

## Local stack without Docker (this Mac)
| Command | What you get |
|---|---|
| `npm run test:db` | all migrations + 107 RLS assertions in PGlite |
| `npm run dev:api` | `sos` / `track` / `contact-ack` on http://127.0.0.1:54321 backed by PGlite + seed (no Auth) |
| launch config `mother001-localapi` | web app on :5175 wired to the local API → open `#/track/demo-track-0001-kaumariraksha` |
With Docker available: `supabase start --workdir server` gives the full stack (Auth, Realtime, Studio) on :54321.

## Auth providers (Supabase dashboard → Authentication)
- **Phone OTP:** needs an SMS provider (Twilio / MessageBird / Textlocal / Vonage) with Indian DLT registration. Until
  then the login page shows a clear error and offers email or guest. For local-only testing use Supabase's
  "test OTP" in the dashboard of a **non-production** project — never put test OTPs in `config.toml` (it is pushed).
- **Email magic link / code:** works out of the box (rate-limited); add the web origin to Redirect URLs.
- **Sign in with Apple:** needs an Apple Services ID + key; then set `VITE_AUTH_APPLE=true`.
- **MFA (TOTP):** enabled in `config.toml`; every admin role needs aal2 (RLS checks it).

## Admin portal (`apps/admin`)
`VITE_ENV=demo` (default) keeps the seeded fake data and the demo user picker (any 6 digits). `staging` and
`production` use real Supabase Auth and never show demo rows:
1. **Email + password** (`signInWithPassword`). Accounts are invite-only; there is no sign-up form.
2. **TOTP enrolment on first sign-in:** `mfa.enroll` shows a QR code and the key; the first code is checked with
   `mfa.challenge` + `mfa.verify`. Stale unverified factors from an abandoned attempt are removed first.
3. **Later sign-ins:** `mfa.challenge` + `mfa.verify` against the verified factor.
4. **aal2 gate:** no admin page renders until the access token's `aal` claim is `aal2` (`src/lib/session.ts → gate()`).
   If the session ends or drops below aal2 (sign-out in another tab, factor removed), the pages close at once.
5. **Roles** are read from `public.user_roles` for this user (never from JWT `user_metadata`), mapped to
   `src/lib/rbac.ts`; `user_roles.district` ids (`vsp`) become names. Someone with several roles gets a role
   switcher in the top bar. An aal2 account with no role sees "no admin role" and nothing else.
6. **Data** (`src/lib/remote.ts`, all as the signed-in admin, so RLS decides every row): `incidents` +
   `incident_locations` with Realtime, `help_points`, `content_items`, `approvals` (approve via the
   `approve_change` RPC), `audit_log` (inserts as the admin; "Verify hash chain" calls `audit_verify()`),
   `ai_flags`, `ai_tool_calls`, `ai_model_versions`. Writes wired so far: incident status / assignee / outcome,
   help-point verification, approvals, AI flag triage and model status.
   **Not yet wired (local-only until a follow-up):** creating help points, content review, content packs,
   bulletins, ASHA tasks, crowd-report moderation, support / privacy queues — in staging / production these
   pages start empty and changes there are not saved.
7. The build's CSP allows `https://*.supabase.co` plus the origin of `VITE_SUPABASE_URL` (custom domain or local stack).
Sessions are kept in `sessionStorage` (closing the tab signs out); idle timeout 15 min for responders, 30 min otherwise.

Local check without a project: `npm run test -w @mother/admin` (role mapping + aal2 gate tests). An end-to-end
sign-in needs Supabase Auth (`supabase start --workdir server` with Docker, or the staging project) — `npm run dev:api` has no Auth.

## Admin accounts (no passwords in source)
1. Invite the person: Dashboard → Authentication → Users → Invite (they set their own password).
2. Give the role in SQL (super admin, staging first): `insert into user_roles (user_id, role, district) values ('<uuid>', 'responder', 'vsp');`
   — the insert is written to the audit log by a trigger. Reviewers may also get a `specialty` (legal / clinical / nutrition / language).
3. They enrol TOTP on first sign-in; without aal2 they see nothing (the portal and RLS both refuse).
Seeded staff in `seed/dev.sql` have no password and cannot sign in — they exist only so the data has owners.

## Never
Run `seed/dev.sql` against production (it refuses) · commit `.env*` files · put a service-role or SMS key in an app ·
dial or message real people in demos (demo mode routes to `DEMO_TEST_NUMBER` or simulates).
