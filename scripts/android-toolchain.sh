#!/bin/zsh
# One-time Android toolchain install for this Mac, user-local only (no sudo):
#   JDK 17 (Eclipse Temurin)  -> ~/.local/jdk-17
#   Android SDK               -> ~/Library/Android/sdk  (cmdline-tools, platform-tools, platform 37, build-tools 37, NDK, emulator, arm64 image)
# Re-running is safe: finished pieces are skipped.
set -eu
JDK_DIR="$HOME/.local/jdk-17"
SDK="$HOME/Library/Android/sdk"
TMP="${TMPDIR:-/tmp}/mother-android"
mkdir -p "$TMP" "$SDK" "$HOME/.local"

if [[ ! -x "$JDK_DIR/Contents/Home/bin/java" ]]; then
  print "== JDK 17"
  curl -fL -o "$TMP/jdk.tar.gz" "https://api.adoptium.net/v3/binary/latest/17/ga/mac/aarch64/jdk/hotspot/normal/eclipse"
  rm -rf "$TMP/jdk" && mkdir -p "$TMP/jdk" && tar -xzf "$TMP/jdk.tar.gz" -C "$TMP/jdk"
  rm -rf "$JDK_DIR" && mv "$TMP"/jdk/jdk-17* "$JDK_DIR"
fi
export JAVA_HOME="$JDK_DIR/Contents/Home"
export PATH="$JAVA_HOME/bin:$PATH"
java -version

if [[ ! -x "$SDK/cmdline-tools/latest/bin/sdkmanager" ]]; then
  print "== Android command-line tools"
  ZIP=$(curl -fs https://dl.google.com/android/repository/repository2-3.xml | grep -o 'commandlinetools-mac-[0-9]*_latest.zip' | sort -t- -k3 -n | tail -1)
  curl -fL -o "$TMP/clt.zip" "https://dl.google.com/android/repository/$ZIP"
  rm -rf "$TMP/clt" && unzip -q "$TMP/clt.zip" -d "$TMP/clt"
  mkdir -p "$SDK/cmdline-tools" && rm -rf "$SDK/cmdline-tools/latest" && mv "$TMP/clt/cmdline-tools" "$SDK/cmdline-tools/latest"
fi
SM="$SDK/cmdline-tools/latest/bin/sdkmanager"
yes | "$SM" --sdk_root="$SDK" --licenses >/dev/null || true
print "== SDK packages"
"$SM" --sdk_root="$SDK" "platform-tools" "platforms;android-37.0" "platforms;android-36" "build-tools;37.0.0" "ndk;27.1.12297006" "cmake;3.22.1" "emulator" "system-images;android-36-ext18;google_apis;arm64-v8a"

if ! "$SDK/cmdline-tools/latest/bin/avdmanager" list avd | grep -q "Name: Mother_Pixel"; then
  print "== Emulator (Mother_Pixel)"
  echo no | "$SDK/cmdline-tools/latest/bin/avdmanager" create avd -n Mother_Pixel -k "system-images;android-36-ext18;google_apis;arm64-v8a" -d pixel_8
fi
print "== done"
print "export JAVA_HOME=$JAVA_HOME ANDROID_HOME=$SDK"
