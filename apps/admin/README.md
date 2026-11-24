# MOTHER:001 Admin Portal

```bash
npm run admin          # from the repo root → http://127.0.0.1:5174 (demo environment)
npm test -w @mother/admin
npm run admin:build
```

- `VITE_ENV=demo` (default): seeded, clearly labelled fake data; pick a demo user (13 roles) and any 6-digit
  MFA code. `staging` / `production`: Supabase Auth (email + password + TOTP, aal2) and RLS
  (server/supabase/migrations). Copy `.env.example` to `.env.local`.
- Roles and permissions: src/lib/rbac.ts (mirrors the RLS policies). Audit chain: src/lib/audit.ts.
  Two-person rule: src/lib/approvals.ts. Signed packs: src/lib/packs.ts. k-anonymity: src/lib/kanon.ts.
- Production hosting must send: HSTS, `X-Frame-Options: DENY` / `frame-ancestors 'none'`,
  `Referrer-Policy: no-referrer`; the build injects a strict CSP meta tag.
- Not connected (labelled in the UI): 112 / ERSS, AP Shakti, IMD / APSDMA feeds, SMS provider (needs TRAI DLT).
