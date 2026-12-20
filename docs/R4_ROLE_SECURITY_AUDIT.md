# R4 — Role-Based Access & Data Protection Audit

## Three Mandatory Roles (Backend-Enforced)
| Role | Permitted | Denied (HTTP 403) |
|---|---|---|
| `woman_user` | Own profile, pregnancy, child profiles, trusted contacts (up to 3), trigger SOS | `GET /api/admin/audit`, `GET /api/shared/alerts` |
| `trusted_contact` | `GET /api/shared/alerts` (explicitly shared safety alerts only) | `GET/PUT /api/me/pregnancy`, `/api/me/children`, `/api/me/contacts`, `GET /api/admin/audit` |
| `admin` | `GET /api/admin/audit` (metadata-only audit trail) | `GET/PUT /api/me/pregnancy` (cannot casually browse private health records) |

## Security Controls Implemented & Fixed
1. **Audit-log forgery fix (`0018_phase2_care_security.sql`)**: Dropped the wide-open `audit_insert` policy from `0003_audit.sql` (`with check (auth.uid() = actor)`). Direct client inserts are blocked; only `private.write_audit()` (`SECURITY DEFINER`, `service_role` only) and DB triggers can write audit rows.
2. **Metadata-only audit trail**: Added `result` and `request_id` columns to `public.audit_log`. Triggers on `maternal_profiles`, `medical_records`, `child_profiles`, `trusted_contacts`, `anc_visits`, and `maternal_vaccine_schedules` log only table, operation, row ID, actor, and result — **no passwords, tokens, full medical details, or GPS coordinates**.
3. **Password hashing & sessions (`dev-api.ts`)**: Real `scryptSync` + random 16-byte salt + `timingSafeEqual` verification; HMAC-SHA256 bearer tokens with expiry (`MOTHER_SESSION_SECRET` from env).
4. **Input validation (`packages/core/src/security.ts`)**: Strict UUID, ISO date, coordinate range, Indian phone, message length, upload MIME/size (9 MB max), unknown-key rejection (blocks mass assignment like `role: "admin"`), and `redactForLog()`.
5. **Rate limiting**: Backed by `public.rate_limit_hit()` PostgreSQL function — returns **HTTP 429** with `Retry-After` header and logs `rate_limit.exceeded`.
6. **Edge Function hardening (`publish-pack/index.ts`)**: Added HTTP method check, CORS, 64 KB cap, JSON try/catch, `rate_limit_hit()`, DB error checks, and fixed `approvers` filter to `status = 'pending'`.
7. **Mobile & Admin hardening**: Added `WHEN_UNLOCKED_THIS_DEVICE_ONLY` to `apps/mobile/src/platform/auth.ts` (`SecureStore`); added missing `perm` guards on `/content`, `/child`, `/models`, `/support` in `apps/admin/src/App.tsx`.
8. **Secret scan**: `node --experimental-strip-types scripts/scan-secrets.ts apps/web/dist apps/admin/dist` → **59 files scanned, 6 local secret values checked, 0 finding(s)**.

## Automated & Staging Verification
- `npm run test:db`: **204 / 204 RLS/DB tests PASS** (all 18 migrations `0001`–`0018`).
- `server/supabase/tests/phase2-rbac.test.ts`: **PASS** (verified `200`, `201`, `400`, `403`, `429`, and safe audit log reads with real PGlite).
- **`npm run test:live` (Supabase staging):** **75 / 75 PASS** across 8 suites (`evidence`, `invitation-security`, `live`, `maps`, `mobile-auth`, `realtime`, `relay-inbox`, `sakhi`). Fixed unmocked `WHEN_UNLOCKED_THIS_DEVICE_ONLY` constant in `mobile-auth.test.ts`.
- `packages/core/tests/security.test.ts`: **3 / 3 PASS**.
- Secret scan (`apps/web/dist`, `apps/admin/dist`): **0 findings / 59 files**.
- Pending: Apply forward-only migration `0018_phase2_care_security.sql` to hosted staging with owner approval (never touch production).
