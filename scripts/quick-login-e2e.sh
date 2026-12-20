#!/bin/zsh
# Quick Login end-to-end on the iPhone simulator (or Android emulator) for every app persona, with Maestro.
#   needs: a STAGING build installed (MOTHER_BUILD=staging), Maestro in ~/.maestro/maestro/bin, Java 17
#   zsh scripts/quick-login-e2e.sh [--android]
# Expected identities come from staging (scripts/demo-users.ts ids): user ids only, no secrets.
set -eu
ROOT="${0:A:h:h}"
export PATH="$HOME/.maestro/maestro/bin:$HOME/.local/node/bin:$HOME/Library/Android/sdk/platform-tools:$PATH"
export JAVA_HOME="${JAVA_HOME:-$HOME/.local/jdk-17/Contents/Home}" LANG=en_US.UTF-8
DEVICE=()
[[ "${1:-}" != "--android" ]] && DEVICE=(--device "${MOTHER_SIM_UDID:-5DC9F695-E0E1-4633-8B14-649E13AB9521}")
IDS=$(node --experimental-strip-types "$ROOT/scripts/demo-users.ts" ids --environment staging 2>/dev/null | tail -1)
OUT="$ROOT/docs/evidence/quick-login-e2e"; [[ "${1:-}" == "--android" ]] && OUT="$ROOT/docs/evidence/quick-login-e2e-android"; mkdir -p "$OUT"
# id | display name | lang | server contacts
PERSONAS=("owner|Demo Woman|en|2" "user2|Demo User 2|te|1" "contact1|Trusted Contact 1|te|0" "contact2|Trusted Contact 2|hi|0" "empty|No Contacts|en|0" "journey|Active Journey|en|1")
pass=0; fail=0
for row in $PERSONAS; do
  IFS='|' read -r pid name lang n <<< "$row"
  uid=$(print -r -- "$IDS" | python3 -c "import json,sys; print(json.load(sys.stdin)['$pid'][:8])")
  print "== $name ($pid, user $uid)"
  if maestro $DEVICE test "$ROOT/apps/mobile/.maestro/quick-login-persona.yaml" \
      -e PERSONA="$name" -e PID="$pid" -e EMAIL="demo.$pid@mother001.test" -e UID8="$uid" -e LANG="$lang" -e CONTACTS="$n" \
      --test-output-dir "$OUT/$pid" > "$OUT/$pid.log" 2>&1; then
    print "   PASS"; pass=$((pass+1))
    find "$OUT/$pid" -path "*takeScreenshot/*.png" -exec cp {} "$OUT/" \; ; rm -rf "$OUT/$pid"   # keep the named screenshots, drop recordings
  else
    print "   FAIL (see $OUT/$pid.log)"; fail=$((fail+1))
  fi
done
print "\n$pass passed, $fail failed"
(( fail == 0 ))
