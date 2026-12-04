#!/bin/zsh
# One command: build (if needed), boot, install and open MOTHER:001 on the iPhone + Apple Watch simulators.
#   npm run sim              build only if there is no build yet, then install + launch both apps
#   npm run sim -- --rebuild force a fresh prebuild + build (after changing native code, targets/ or app.config.ts)
#   npm run sim -- --onboarding   open the iPhone app on onboarding instead of the demo profile
set -e
export PATH="$HOME/.local/node/bin:$HOME/.gem/ruby/2.6.0/bin:$PATH" LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8

ROOT="${0:A:h:h}"
MOBILE="$ROOT/apps/mobile"
PHONE="${MOTHER_PHONE:-iPhone 18 Pro Max}"
WATCH="${MOTHER_WATCH:-Apple Watch Series 12 (46mm)}"
APP="$MOBILE/ios/build/dd/Build/Products/Release-iphonesimulator/MOTHER001.app"
REBUILD=0; SEED=(-motherDemoSeed YES)
for a in "$@"; do
  case $a in
    --rebuild) REBUILD=1 ;;
    --onboarding) SEED=() ;;
  esac
done

step() { print -P "%F{magenta}▸ $1%f"; }

if [[ ! -d "$ROOT/node_modules" ]]; then step "npm install"; (cd "$ROOT" && npm install); fi

if [[ $REBUILD == 1 || ! -d "$MOBILE/ios" ]]; then
  step "expo prebuild (iOS + watch targets)"
  (cd "$MOBILE" && npx expo prebuild -p ios)
fi

if [[ $REBUILD == 1 || ! -d "$APP" ]]; then
  step "building iPhone + watch apps (Release, first time ~5–10 min)"
  (cd "$MOBILE/ios" && xcodebuild -workspace MOTHER001.xcworkspace -scheme MOTHER001 -configuration Release \
    -destination "platform=iOS Simulator,name=$PHONE" -derivedDataPath build/dd build -quiet)
fi

step "booting $PHONE and $WATCH"
xcrun simctl boot "$PHONE" 2>/dev/null || true
xcrun simctl boot "$WATCH" 2>/dev/null || true
xcrun simctl bootstatus "$PHONE" -b >/dev/null
open -a Simulator 2>/dev/null || true   # older Xcode; on Xcode 27 use the simulator panel / Xcode instead

step "installing"
xcrun simctl terminate "$PHONE" in.mother001.app 2>/dev/null || true
xcrun simctl terminate "$WATCH" in.mother001.app.watchkitapp 2>/dev/null || true
xcrun simctl install "$PHONE" "$APP"
xcrun simctl install "$WATCH" "$APP/Watch/MotherWatch.app"
sleep 2

step "launching (demo mode: no real number is ever dialled)"
xcrun simctl launch "$PHONE" in.mother001.app $SEED >/dev/null
sleep 5
xcrun simctl terminate "$WATCH" in.mother001.app.watchkitapp 2>/dev/null || true
xcrun simctl launch "$WATCH" in.mother001.app.watchkitapp >/dev/null

sleep 5; xcrun simctl io "$WATCH" screenshot "$ROOT/.watch-screen.png" >/dev/null 2>&1 || true
print -P "%F{green}✓ Running.%f Demo PINs: 1234 normal · 9999 SOS"
print "  Watch screenshot: $ROOT/.watch-screen.png"
print "  SOS from the watch:  xcrun simctl launch \"$WATCH\" in.mother001.app.watchkitapp -motherWatchTest sos"
