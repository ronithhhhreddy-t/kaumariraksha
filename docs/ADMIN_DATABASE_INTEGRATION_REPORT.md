# Admin and database integration

| Item | Status | Evidence |
|---|---|---|
| Migration `0020_ride_evidence.sql`: forward-only, additive (new nullable columns, new table, private bucket) | PASS on local Postgres (PGlite) | `npm run test:db` |
| RLS: her rides are hers. Contacts see an active shared ride (unchanged from 0006). Staff need 2-step sign-in + district + her share flag or a linked SOS | PASS | `rls_10_ride_evidence.sql`, 13 checks |
| Staff cannot change what she recorded | PASS | same |
| Photo storage: private bucket, her folder only; staff read only for rides they may see | Written; storage policies NOT TESTED (PGlite has no storage schema behaviour) | |
| Audit: metadata-only trigger on `trips` (0018 function: table, operation, row id; no plate or place) | PASS | same |
| Whole DB suite | PASS | 236 pgTAP checks, 60 vitest tests |
| Admin "Cab rides" page (responders; demo shows a labelled synthetic row) | PASS (type check) | `apps/admin/src/pages/rides.tsx` |
| Photo viewing writes an audit entry | Written, NOT TESTED | |
| Retention (180 days unless linked to an SOS) | PARTIAL | Recorded on the table; the retention job (0008) was not changed to delete rides |
| Applied to staging | NOT TESTED | Needs your Supabase MCP authorisation (`/mcp`) |
| Phone → server ride upload | NOT IMPLEMENTED | See CAB_SAFETY_IMPLEMENTATION.md |
| Maternal / child data to the server | Unchanged | Tables from 0006 / 0018 exist. The phone keeps care data locally (owner-only by design) |
