# Database migrations — order, apply, seed, roll back

**Deployed (26 Nov 2026):** all 10 migrations are applied to the STAGING project `MOTHER-001` (`ngovjdgkbuzsjxhkgdwr`,
**Tokyo, ap-northeast-1**, chosen by the owner as staging; production should be a new Mumbai project). The demo seed is
loaded there (`private.app_environment = 'staging'`). First push failed on hosted Supabase because 0001/0003 called
pgcrypto without the `extensions.` schema; the local PGlite shim had put `extensions` on the search path, so the shim
no longer does that and the calls are qualified. Supabase advisors after 0009: **0 errors**; remaining warnings are
19 "multiple permissive policies" (performance), 4 RPCs that are meant to be callable by signed-in users
(`accept_contact_invitation`, `approve_change`, `has_role`, `in_district`) and 1 `auth_rls_initplan` hint.

Folder: `server/supabase/migrations` (Supabase CLI workdir: `server/`, config `server/supabase/config.toml`).

| File | What it does | Destructive? |
|---|---|---|
| 0001_core.sql | v3 tables (profiles, incidents, locations, acknowledgements, reports, places, content, ASHA, districts) | no (initial) |
| 0002_rbac.sql | roles, user_roles, first RLS policies, MFA helper, k-anonymous hotspot view | no |
| 0003_audit.sql | hash-chained audit log, approvals, two-person rule | no |
| 0004_accounts_and_hardening.sql | profiles extended, preferences, consents, devices, push tokens, signup trigger; **replaces 0002 policies** with district-exact, `TO`-scoped ones; fixes `approve_change` (anonymous approval was possible); seed guard | drops/recreates **policies** only |
| 0005_contacts_incidents_tracking.sql | trusted contacts + invitations, incident ownership/events/escalations, tracking links, `sos_ingest`, `tracking_payload`, `contact_respond` | drops/recreates policies on incidents/locations/acks |
| 0006_trips_places_care_welfare.sql | trips, route reports, provenance on places, maternal/child/medical, vaccines, schemes, applications | no |
| 0007_ai_ops_content_support.sql | AI ops tables, dataset versions, reviews, notifications, support, DPDP requests, rate limits | no |
| 0008_realtime_retention_audit.sql | realtime publication, `run_retention()`, audit triggers, definer `audit_chain` | replaces the 0003 trigger function |
| 0009_hosted_advisor_fixes.sql | Supabase security-advisor fixes after the first hosted push: `hotspot_cells` becomes a security-invoker view over a definer function in `private` (still k-anonymous), fixed `search_path` on 4 functions, no API execute on Supabase's `rls_auto_enable()` | replaces the `hotspot_cells` view |
| 0010_closed_incident_stays_closed.sql | trigger: once `closed_at` is set, a late sync can no longer move the phase back to active (found by the live staging tests) | no |

No migration drops a table or deletes rows. Every change is additive (`add column if not exists`, `create table if not
exists`) except policy replacement, which is listed above.

## Apply
```bash
export PATH="$HOME/.local/bin:$PATH"
supabase login                                   # or SUPABASE_ACCESS_TOKEN=<scoped token>
supabase link --project-ref <ref> --workdir server   # confirm the region is ap-south-1 (Mumbai) first
supabase db push --workdir server --dry-run      # review
supabase db push --workdir server
```
Local without Docker (what CI on this Mac runs): `npm run test:db` applies all migrations to PGlite and runs every
pgTAP file. With Docker: `supabase start --workdir server && supabase test db --workdir server`.

## Seed (synthetic only)
`server/supabase/seed/dev.sql` refuses to run unless `private.app_environment` is development or staging. On a fresh
project the marker is **production**, so seeding is impossible until someone deliberately runs, in the SQL editor of a
non-production project:
```sql
update private.app_environment set name = 'staging';
```
`supabase db reset` (local) runs the seed automatically. 16 fictional people (+91 55555… numbers, *.invalid emails),
6 incident scenarios with trails/events/acks, trips, check-ins, care, schemes, AI evaluations, reviews, audit rows.

## Scheduled jobs (pg_cron, run as service role)
```sql
select cron.schedule('kr-retention', '17 3 * * *', $$select public.run_retention()$$);
```

## Rolling back
Supabase migrations are forward-only. To undo a migration in a non-production project: restore the pre-migration
backup (Dashboard → Database → Backups / PITR) or write a new migration that reverses it. 0004 and 0005 replace
policies; their originals are in 0002 for reference. Always take a backup before pushing to production.
