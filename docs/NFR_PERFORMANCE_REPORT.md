# NFR — Performance, Automated Tests & One-Command Setup

## NFR.1: SOS Initiation Performance (`< 5000 ms`)
- Benchmark script: `scripts/perf-sos.ts`
- Raw evidence: `docs/evidence/perf-sos.json`
- Host: Node `v22.23.5` (darwin/arm64), 100 iterations (core logic only — excludes cold GPS fix and cellular SMS radio latency):

| Operation | Median | P95 | Max | Target |
|---|---:|---:|---:|---|
| SOS workflow init (validate 3 contacts + create incident + format GPS SMS) | **0.008 ms** | **0.039 ms** | **0.461 ms** | `< 5000 ms` |
| Offline voice phrase match (`"సఖి సహాయం"`) | **0.005 ms** | **0.024 ms** | — | `< 100 ms` |
| Maternal danger-sign check | **0.005 ms** | **0.020 ms** | — | `< 100 ms` |
| Offline Rights Q&A match (50 pairs) | **0.684 ms** | **1.131 ms** | — | `< 500 ms` |

## NFR.3: Automated Test Results (Verified 2026-12-19)

| Suite | Command | Result |
|---|---|---|
| `@mother/core` unit + E2E | `npm run test -w @mother/core` | **534 / 534 PASS** (**96.51% line cov**) |
| `@mother/web` unit | `npm run test -w @mother/web` | **22 / 22 PASS** (4 files) |
| `@mother/admin` unit | `npm run test -w @mother/admin` | **20 / 20 PASS** (2 files) |
| `@mother/mobile` unit | `npm run test -w @mother/mobile` | **33 / 33 PASS** (7 files) |
| DB migrations `0001`–`0018` + RLS | `node --experimental-strip-types server/supabase/tests/local/run.ts` | **204 / 204 PASS** |
| Server / RBAC integration | `vitest run --dir server/supabase/tests` | **57 / 57 PASS** (`phase2-rbac.test.ts` included) |
| **Live Supabase staging** | `npm run test:live` | **75 / 75 PASS** (8 suites) |
| Typecheck (`@mother/core` & `@mother/mobile`) | `npm run typecheck` | **CLEAN (0 errors)** |
| Production builds | `npm run web:build && npm run admin:build` | **PASS** |
| Secret scan (`web/dist`, `admin/dist`) | `scan-secrets.ts` | **0 findings / 59 files** |
| Lighthouse 12.8.2 Accessibility (`#/welcome`) | `docs/evidence/lighthouse-a11y.json` | **100 / 100 (`0` failed)** |
| Local API cold boot (`/health`) | `dev-api.ts` | **3,158 ms** |
| Android emulator cold boot / PSS | `emulator-5554` (Android 16, pre-Phase-2 APK) | **698 ms / 203,283 KB PSS** |

> **Formal V8 Coverage:** `@vitest/coverage-v8@3.2.7` installed — **`npm run test:coverage`** verified **96.51% lines (`7,460/7,729`)** and **83.94% branches** (`docs/evidence/core-coverage-summary.json`). Docker CLI is not installed on this host.

## NFR.5: One-Command Setup
- `./scripts/setup.sh` — creates safe `.env.local` templates, installs dependencies, runs typecheck, all 3 Phase-2 evaluations, and SOS perf benchmark.
- `./scripts/start.sh` — launches the local PGlite Phase-2 API (`127.0.0.1:54321`) + Web PWA dev server.
- `Dockerfile` + `docker-compose.yml` — containerized Phase-2 API with healthcheck (note: Docker daemon was not installed on this evaluation host).
