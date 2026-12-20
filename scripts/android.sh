#!/bin/zsh
# Build the MOTHER:001 Android app and run it on the emulator (or a USB phone).
#   zsh scripts/android.sh              build release APK (JS bundled in, no Metro), install, launch
#   zsh scripts/android.sh --rebuild    regenerate android/ with expo prebuild first (after app.config / plugin changes)
#   zsh scripts/android.sh --aab        also build the Play Store bundle (app-release.aab)
#   ANDROID_SERIAL=<id> zsh ...         pick a device (adb devices); default: a USB phone if one is attached, else the emulator
# Needs the toolchain from scripts/android-toolchain.sh (JDK 17 in ~/.local/jdk-17, SDK in ~/Library/Android/sdk).
# The APK is signed with the debug key: fine for testing, NOT for Play (see docs/ANDROID_BUILD_GUIDE.md).
set -eu
ROOT="${0:A:h:h}"
APP="$ROOT/apps/mobile"
export JAVA_HOME="${JAVA_HOME:-$HOME/.local/jdk-17/Contents/Home}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$HOME/.local/node/bin:$PATH"
export LANG=en_US.UTF-8
PKG=in.mother001.app

if [[ "${1:-}" == "--rebuild" || ! -d "$APP/android" ]]; then
  print "== expo prebuild (android)"
  (cd "$APP" && npx expo prebuild -p android --clean --no-install)
  print "sdk.dir=$ANDROID_HOME" > "$APP/android/local.properties"
fi

# device: USB phone first, else boot the emulator
if [[ -z "${ANDROID_SERIAL:-}" ]]; then
  ANDROID_SERIAL=$(adb devices | awk 'NR>1 && $2=="device" && $1 !~ /^emulator/ {print $1; exit}')
fi
if [[ -z "${ANDROID_SERIAL:-}" ]]; then
  if ! adb devices | grep -q '^emulator'; then
    print "== booting emulator Mother_Pixel"
    nohup emulator -avd Mother_Pixel -no-snapshot-save -no-boot-anim >/dev/null 2>&1 &
  fi
  adb wait-for-device
  ANDROID_SERIAL=$(adb devices | awk 'NR>1 && $1 ~ /^emulator/ {print $1; exit}')
fi
export ANDROID_SERIAL
print "== device $ANDROID_SERIAL"

zsh "$ROOT/scripts/fetch-telugu-model.sh"
print "== gradle assembleRelease"
# --rerun: the JS bundle task does not track packages/core (outside apps/mobile), so it would ship a stale bundle
(cd "$APP/android" && ./gradlew --no-daemon -q createBundleReleaseJsAndAssets --rerun assembleRelease -PreactNativeArchitectures=arm64-v8a)
APK="$APP/android/app/build/outputs/apk/release/app-release.apk"
[[ "${@[(I)--aab]}" -gt 0 ]] && (cd "$APP/android" && ./gradlew --no-daemon -q bundleRelease)

until [[ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" == "1" ]]; do sleep 2; done
print "== install $(du -h "$APK" | cut -f1) APK"
adb install -r "$APK"
adb shell am start -n $PKG/.MainActivity >/dev/null
print "== launched $PKG on $ANDROID_SERIAL"
print "   screenshot:  adb exec-out screencap -p > shot.png"
print "   deep link:   adb shell am start -a android.intent.action.VIEW -d 'mother001://protect/sos' $PKG"
