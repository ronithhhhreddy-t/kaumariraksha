#!/bin/zsh
# Tiny Android UI driver for testing (uses the accessibility tree, not pixel guesses):
#   zsh scripts/adb-ui.sh tap "Next"        tap the first element whose text or content-desc contains "Next" ("=Next" = exact)
#   zsh scripts/adb-ui.sh has "Home"        exit 0 if visible
#   zsh scripts/adb-ui.sh texts             list visible texts
#   zsh scripts/adb-ui.sh shot out.png      screenshot
set -u
export PATH="$HOME/Library/Android/sdk/platform-tools:$PATH"
dump() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb exec-out cat /sdcard/ui.xml; }
case "$1" in
  tap)
    b=$(dump | python3 -c '
import sys, re, html
x = sys.stdin.read(); want = sys.argv[1].lower(); exact = want.startswith("=")
if exact: want = want[1:]
for m in re.finditer(r"<node [^>]*>", x):
    n = m.group(0)
    t = html.unescape((re.search(r"text=\"([^\"]*)\"", n) or [None, ""])[1])
    d = html.unescape((re.search(r"content-desc=\"([^\"]*)\"", n) or [None, ""])[1])
    if (want in (t.lower(), d.lower())) if exact else (want in t.lower() or want in d.lower()):
        print(re.search(r"bounds=\"([^\"]*)\"", n).group(1)); break' "$2")
    [[ -z "$b" ]] && { print "not found: $2"; exit 1; }
    nums=(${(s:,:)${${b//\]\[/,}//[\[\]]/}})
    adb shell input tap $(( (nums[1] + nums[3]) / 2 )) $(( (nums[2] + nums[4]) / 2 )) ;;
  field) # tap the Nth text input (1-based)
    b=$(dump | grep -oE '<node [^>]*class="android.widget.EditText"[^>]*>' | sed -n "${2}p" | grep -oE 'bounds="[^"]+"' | sed -E 's/bounds="//; s/"$//')
    [[ -z "$b" ]] && { print "no field $2"; exit 1; }
    nums=(${(s:,:)${${b//\]\[/,}//[\[\]]/}})
    adb shell input tap $(( (nums[1] + nums[3]) / 2 )) $(( (nums[2] + nums[4]) / 2 )) ;;
  has) dump | grep -qi -- "$2" ;;
  texts) dump | grep -oE '(text|content-desc)="[^"]+"' | sed -E 's/^[a-z-]+="//; s/"$//' | awk 'length > 0' ;;
  shot) adb exec-out screencap -p > "$2" ;;
esac
