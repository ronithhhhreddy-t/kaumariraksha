#!/usr/bin/env bash
# NFR.5: One-command local start for Phase-2 (local PGlite API with migrations 0001-0018 + Web PWA).
set -euo pipefail

API_PORT="${MOTHER_API_PORT:-54321}"
echo "==> Starting local Phase-2 RBAC/Audit API on http://127.0.0.1:${API_PORT}"
MOTHER_API_PORT="${API_PORT}" node --experimental-strip-types server/supabase/tests/local/dev-api.ts &
API_PID=$!
trap 'kill "${API_PID}" 2>/dev/null || true' EXIT

echo "==> Starting Web PWA (Vite dev server)"
npm run web
