#!/usr/bin/env bash
# NFR.5: One-command clean setup for Kaumari Raksha (MOTHER:001) Phase-2.
# Safe to re-run; never overwrites existing .env.local files or real secrets.
set -euo pipefail

echo "==> Kaumari Raksha (MOTHER:001) Phase-2 setup"
node -v

# Copy .env.example templates where local overrides don't exist yet
for dir in . apps/mobile apps/web apps/admin server/supabase; do
  if [[ -f "$dir/.env.example" && ! -f "$dir/.env.local" ]]; then
    cp "$dir/.env.example" "$dir/.env.local"
    echo "    created $dir/.env.local (template — fill only optional keys)"
  fi
done

echo "==> Installing workspace dependencies"
npm ci || npm install

echo "==> Running typecheck & full Phase-2 verification suite"
npm run typecheck
npm run eval:voice-sos
npm run eval:maternal
npm run eval:rights
npm run perf:sos

echo "==> Setup complete! Start the local API + web app with: ./scripts/start.sh"
