# Phase-2 Code Coverage & Performance Report (NFR)

**Date:** 2026-12-19  
**Coverage Tool:** `@vitest/coverage-v8@3.2.7` (`npm run test:coverage`)  
**Raw Evidence:** [core-coverage-summary.json](./evidence/core-coverage-summary.json) · [perf-sos.json](./evidence/perf-sos.json) · [lighthouse-a11y.json](./evidence/lighthouse-a11y.json)

## `@mother/core` Formal V8 Coverage (Target ≥ 60%)
| Metric | Covered | Total | % | Result |
|---|---:|---:|---:|---|
| **Lines** | **7,460** | **7,729** | **96.51%** | **PASS (+36.51%)** |
| **Statements** | **7,460** | **7,729** | **96.51%** | **PASS (+36.51%)** |
| **Functions** | **474** | **530** | **89.43%** | **PASS** |
| **Branches** | **3,603** | **4,292** | **83.94%** | **PASS** |

## Separate Automated / Staging Suites
- `@mother/core`: **534 / 534 PASS**
- `@mother/web`: **22 / 22 PASS**
- `@mother/admin`: **20 / 20 PASS**
- `@mother/mobile`: **33 / 33 PASS**
- Local DB migrations `0001`–`0018` + RLS + seed + audit chain: **204 / 204 PASS**
- Server / RBAC integration (`server/supabase/tests`): **57 / 57 PASS**
- **Live Supabase staging (`npm run test:live`):** **75 / 75 PASS** across all 8 suites (`evidence`, `invitation-security`, `live`, `maps`, `mobile-auth`, `realtime`, `relay-inbox`, `sakhi`).
  - **Bug fixed during live run:** `server/supabase/live/mobile-auth.test.ts` mocked `expo-secure-store` without `WHEN_UNLOCKED_THIS_DEVICE_ONLY`; added constant to mock so the R4 Keychain flag stays enforced.

## Logic Benchmarks vs Emulator vs Physical Device
| Measurement | Environment | Result | Notes |
|---|---|---|---|
| SOS workflow init (validate 3 contacts + incident + SMS text) | Host Node 22 (logic only) | **0.008 ms** median / **0.461 ms** max | Excludes GPS cold fix & SMS radio |
| Voice phrase match (`"సఖి సహాయం"`) | Host Node 22 (logic only) | **0.005 ms** median | Excludes mic/ASR |
| Rights Q&A match (50 pairs) | Host Node 22 (logic only) | **0.684 ms** median | Offline |
| Local PGlite API startup (`/health`) | Host Node 22 | **3,158 ms** | Cold boot |
| Android app cold startup | **`emulator-5554` (Android 16)** | **`698 ms`** (`WaitTime: 700 ms`) | Pre-Phase-2 APK |
| Android memory (`TOTAL PSS` / `RSS`) | **`emulator-5554` (Android 16)** | **`203,283 KB` / `322,708 KB`** | Pre-Phase-2 APK |
| Complete physical SOS latency / cold GPS / battery | Physical OnePlus Nord 5 | **PENDING** | Device not attached |
| Docker Compose build & runtime | Host | **UNAVAILABLE** | `docker` CLI not installed |
