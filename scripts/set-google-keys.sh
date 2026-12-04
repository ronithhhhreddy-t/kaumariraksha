#!/bin/zsh
# Store the three Google Maps Platform keys where each one belongs, without showing them or saving them in shell
# history. Press Enter on a prompt to skip that key.
#   1. Android key  -> apps/mobile/.env.local  GOOGLE_MAPS_ANDROID_API_KEY  (built into the Android app; must be
#                      restricted to Android app in.mother001.app + the signing SHA-1, APIs: Maps SDK for Android,
#                      Navigation SDK)
#   2. Server key   -> Supabase secret GOOGLE_MAPS_SERVER_KEY (staging), and server/supabase/.env.google (local copy)
#                      (APIs: Routes API, Places API (New), Geocoding API; never shipped in an app)
#   3. Browser key  -> apps/web/.env.local  VITE_GOOGLE_MAPS_BROWSER_KEY  (restricted to your web origins,
#                      API: Maps JavaScript API)
# All three files are git-ignored. See docs/GOOGLE_MAPS_SETUP.md.
set -u
export PATH="$HOME/.local/bin:$HOME/.local/node/bin:$PATH"
ROOT="${0:A:h:h}"
cd "$ROOT" || exit 1

put() { # put FILE NAME VALUE: replace or append NAME=VALUE in FILE
  local f=$1 n=$2 v=$3
  touch "$f"
  grep -v "^$n=" "$f" > "$f.tmp" 2>/dev/null; print -r -- "$n=$v" >> "$f.tmp"; mv "$f.tmp" "$f"; chmod 600 "$f"
}

read -rs "A?1/3 Android key (Maps SDK for Android + Navigation SDK; hidden, Enter to skip): "; echo
if [[ -n "$A" ]]; then put apps/mobile/.env.local GOOGLE_MAPS_ANDROID_API_KEY "$A"; echo "   saved to apps/mobile/.env.local (rebuild Android with: zsh scripts/android.sh --rebuild)"; fi
unset A

read -rs "S?2/3 Server key (Routes, Places (New), Geocoding; hidden, Enter to skip): "; echo
if [[ -n "$S" ]]; then
  put server/supabase/.env.google GOOGLE_MAPS_SERVER_KEY "$S"
  supabase secrets set --env-file server/supabase/.env.google --workdir server
fi
unset S

read -rs "B?3/3 Browser key (Maps JavaScript API; hidden, Enter to skip): "; echo
if [[ -n "$B" ]]; then put apps/web/.env.local VITE_GOOGLE_MAPS_BROWSER_KEY "$B"; echo "   saved to apps/web/.env.local"; fi
unset B
echo "Done. Nothing was printed or stored in shell history."
