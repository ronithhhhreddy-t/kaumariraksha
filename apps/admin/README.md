# MOTHER:001 Admin Portal

```bash
npm run admin          # from the repo root → http://127.0.0.1:5174 (demo environment)
npm test -w @mother/admin
npm run admin:build
```

- `VITE_ENV=demo` (default): seeded, clearly labelled fake data; pick a demo user (13 roles) and any 6-digit
  MFA code. `staging` / `production`: Supabase Auth — email + password, TOTP enrolment on first sign-in
  (`mfa.enroll` / `challenge` / `verify`), and no admin page until the session is **aal2**. Roles come from
  `public.user_roles` (not JWT metadata). Data is read from Supabase under RLS (server/supabase/migrations).
  Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` + `VITE_SUPABASE_PUBLISHABLE_KEY` (browser-safe
  values only). Details and what is not wired yet: docs/ENVIRONMENT_SETUP.md → "Admin portal".
- Auth / data code: src/lib/session.ts (pure: aal2 gate, role mapping — tested in session.test.ts),
  src/lib/remote.ts (supabase-js, loaded lazily so the demo never ships a request to Supabase).
- Roles and permissions: src/lib/rbac.ts (mirrors the RLS policies). Audit chain: src/lib/audit.ts.
  Two-person rule: src/lib/approvals.ts. Signed packs: src/lib/packs.ts. k-anonymity: src/lib/kanon.ts.
- Production hosting must send: HSTS, `X-Frame-Options: DENY` / `frame-ancestors 'none'`,
  `Referrer-Policy: no-referrer`; the build injects a strict CSP meta tag.
- Not connected (labelled in the UI): 112 / ERSS, AP Shakti, IMD / APSDMA feeds, SMS provider (needs TRAI DLT).
