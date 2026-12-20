#!/bin/zsh
# Navigation test: opens EVERY menu item (apps/mobile/src/nav/config.ts) on the running app by deep link and
# checks (1) the expected screen mounted and (2) the app process is still alive (no crash).
#   iPhone simulator:  npm run sim  (app unlocked, demo mode)   then   zsh scripts/nav-test.sh
#   Android:           npm run android -w @mother/mobile (demo)  then   zsh scripts/nav-test.sh --android
# Probe: in demo mode the app records every screen change — iOS writes "<time> <path> <params>" to
# Documents/nav-trace.txt (Release builds do not send console.log to the system log); Android logs "[nav] <path>"
# to logcat (a release APK's files are not readable from the Mac). Results: docs/mobile-nav-test-results[-android].md
# It does not tap the drawer itself (checked by hand) and cannot judge looks (see the screenshots).
set -u
export PATH="$HOME/.local/node/bin:$HOME/Library/Android/sdk/platform-tools:$PATH"
ROOT="${0:A:h:h}"
ANDROID=0; [[ "${1:-}" == "--android" ]] && ANDROID=1
PKG=in.mother001.app

if (( ANDROID )); then
  OUT="$ROOT/docs/mobile-nav-test-results-android.md"
  DEV="$(adb shell getprop ro.product.model | tr -d '\r') (Android $(adb shell getprop ro.build.version.release | tr -d '\r'), $(adb get-serialno))"
  open_url() { adb shell am start -W -a android.intent.action.VIEW -d "$1" $PKG </dev/null >/dev/null 2>&1; }
  alive() { adb shell pidof $PKG </dev/null | tr -d '\r'; }
  mark() { adb logcat -c </dev/null; }
  mounted() { adb logcat -d -s ReactNativeJS:V </dev/null | grep -oE '\[nav\] [^ ]+' | tail -1 | cut -d' ' -f2; }
else
  OUT="$ROOT/docs/mobile-nav-test-results.md"
  # the iPhone explicitly: with the paired watch also booted, "booted" can mean the watch
  PHONE="${MOTHER_PHONE_UDID:-$(xcrun simctl list devices booted | grep -m1 iPhone | grep -oE '[0-9A-F-]{36}')}"
  TRACE="$(xcrun simctl get_app_container "$PHONE" $PKG data)/Documents/nav-trace.txt"
  DEV="$(xcrun simctl list devices booted | grep -m1 -E 'iPhone' | sed -E 's/^ +//; s/ \(.*//') (simulator)"
  open_url() { xcrun simctl openurl "$PHONE" "$1" 2>/dev/null; }
  alive() { pgrep -f 'MOTHER001.app/MOTHER001' | head -1; }
  mark() { rm -f "$TRACE"; }
  mounted() { [[ -f "$TRACE" ]] && cut -d' ' -f2 "$TRACE" | tail -1; }
fi

ITEMS=$(cd "$ROOT" && node --experimental-strip-types -e "
import('./apps/mobile/src/nav/config.ts').then(({ ALL_ITEMS }) => {
  for (const i of ALL_ITEMS) {
    const path = i.route.split('?')[0].replace('/(tabs)', '') || '/';
    const url = 'mother001://' + i.route.replace(/^\/\(tabs\)\//, '').replace(/^\//, '');
    console.log([i.id, i.group, i.label.en, url, path].join('|'));
  }
});" 2>/dev/null)
# Screens that are not menu items but can be opened. Not here, on purpose: countdown (can start an SOS), sos and
# checkin (need an active incident), onboarding (first-run flow), the root (a redirect).
ITEMS+=$'\n'"$(cat <<'X'
x-more|extra|More tab|mother001://more|/more
x-protect|extra|Protect tab|mother001://protect|/protect
x-downloads|extra|Offline downloads|mother001://more/account/downloads|/more/account/downloads
x-permissions|extra|Permissions|mother001://more/account/permissions|/more/account/permissions
x-accessibility|extra|Accessibility|mother001://protect/accessibility|/protect/accessibility
x-invites|extra|Invitations|mother001://protect/invites|/protect/invites
x-triggers|extra|Other ways to start SOS|mother001://protect/triggers|/protect/triggers
x-voice|extra|Voice trigger|mother001://protect/voice|/protect/voice
x-watch|extra|Apple Watch|mother001://protect/watch|/protect/watch
x-about|extra|About|mother001://settings/about|/settings/about
x-disguise|extra|Disguise launcher|mother001://disguise|/disguise
x-invite|extra|Invite link (fake token)|mother001://invite/not-a-real-token|/invite/not-a-real-token
X
)"

pass=0; fail=0
{
  print "# Mobile navigation test — $( (( ANDROID )) && print Android || print iOS) run $(date '+%Y-%m-%d %H:%M')"
  print ""
  print "Device: $DEV · method: deep link per menu item, check the mounted path the app reports and that the process is alive."
  print ""
  print "| # | Group | Item | Route | Expected path | Mounted | Result |"
  print "|---|---|---|---|---|---|---|"
} > "$OUT"
# warm-up: start from a screen that is not the first item, so the first item is a real navigation
open_url "mother001://more/account/help"; sleep 2.5
n=0
while IFS='|' read -r id group label url want; do
  [[ -z "$id" ]] && continue
  n=$((n+1))
  mark
  open_url "$url"
  sleep 2.5
  a=$(alive)
  got=$(mounted)
  if [[ -n "$a" && "$got" == "$want" ]]; then res=PASS; pass=$((pass+1)); else res=FAIL; fail=$((fail+1)); fi
  [[ -z "$a" ]] && res="FAIL (app not running)"
  print "| $n | $group | $label | \`$url\` | \`$want\` | \`${got:-—}\` | $res |" >> "$OUT"
  print "$res  $label  ($want → ${got:-nothing})"
done <<< "$ITEMS"
print "\n**$pass passed, $fail failed of $n.**" >> "$OUT"
print "\n$pass passed, $fail failed of $n → $OUT"
