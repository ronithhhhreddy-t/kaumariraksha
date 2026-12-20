# Admin portal: complete integration report

Date: 20 December 2026. Checked in the demo environment (`admin-demo`, http://localhost:5176, seeded fake data,
demo sign-in) in the built-in browser. Staging (real Supabase) was **not** exercised in this pass: it needs a real
admin account with TOTP, which only the owner can sign in with.

## Pages

Every page was opened as the demo super admin; each rendered content, with no error text, `undefined`, `NaN` or
placeholder text.

| Page | Route | Permission | Status |
|---|---|---|---|
| Overview | `/` | — | PASS (demo) |
| Live incidents | `/incidents` | incidents.view | PASS (demo) |
| Map (k-anonymous heat cells) | `/map` | map.view | PASS (demo) |
| Cab rides (0020) | `/rides` | incidents.view | PASS (demo); staging NOT TESTED (0020 not applied to staging) |
| **Safety reports (new)** | `/reports` | moderation | PASS (demo): approve 9 → 8 pending / 34 → 35 approved; hide → `report.hide` row in the audit log with its hash |
| Help points | `/help-points` | helppoints.verify | PASS (demo) |
| Content & review | `/content` | ai.view | PASS (demo) |
| Content packs | `/packs` | packs.publish | PASS (demo) |
| Alerts & bulletins | `/bulletins` | bulletins.edit | PASS (demo) |
| ASHA | `/asha` | asha.own | not opened (super admin has no ASHA role, by design) |
| Child safety & moderation | `/child` | child.view | PASS (demo) |
| Insights | `/insights` | insights.view | PASS (demo) |
| AI models | `/models` | models.manage | PASS (demo) |
| AI operations | `/ai` | ai.view | PASS (demo) |
| Feedback & privacy | `/support` | support.tickets | PASS (demo) |
| Users & roles | `/users` | users.manage | PASS (demo) |
| Audit log | `/audit` | audit.view | PASS (demo) |
| Settings | `/settings` | settings.edit | PASS (demo) |

## Gap closed: safety report moderation

The app's safety zones rate a place HIGHER RISK only from **approved** community reports (`safe_route_reports`,
migration 0006). The database already had the moderation policy (`srr_moderate`: district admin, two-step sign-in)
and the app already downloads approved reports, but the portal had no screen to approve them, so no report could
ever become "approved" and no zone could ever be rated from reports.

New: `apps/admin/src/pages/reports.tsx` + `loadSafetyReports` / `moderateSafetyReport` in `src/lib/remote.ts`.

- Pending / approved / hidden / all tabs; approve and hide; every decision goes to the audit log.
- The reporter is never shown. Places are rounded to ≈ 100 m. Phone numbers, e-mails and vehicle plates in notes are
  masked on screen (unit test `maskNote`).
- Guidance on the page: approve reports about a place; hide ones that describe a person, are abusive or wrong.
- No schema change was needed.

## Checks

- `apps/admin`: `tsc --noEmit` clean; `vitest` 21 / 21 pass (1 new test).
- Not done: staging sign-in with a real TOTP admin (owner only); applying migration 0020 to staging (needs the
  Supabase MCP authorised with /mcp).
