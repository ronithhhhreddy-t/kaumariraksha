#!/bin/zsh
# Puts the offline Telugu speech model into the Android app's assets (once). Not in git: 128 MB unpacked.
#   Source: alphacephei.com/vosk/models — vosk-model-small-te-0.42, Apache-2.0, 58 MB zip.
#   The zip's SHA-256 is pinned below; a different file is refused.
set -eu
ROOT="${0:A:h:h}"
DEST="$ROOT/apps/mobile/modules/mother-native/android/src/main/assets/model-te"
NAME=vosk-model-small-te-0.42
SHA=3e77b05becc7599a596ccebd8b22cb95eb4eca0cfca524827cdfbfd66af09497
[[ -f "$DEST/uuid" && "$(cat "$DEST/uuid")" == "$NAME" ]] && { print "Telugu model already in assets"; exit 0; }
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
CACHE="${MOTHER_MODEL_CACHE:-$HOME/.cache/mother001}/$NAME.zip"
mkdir -p "${CACHE:h}"
[[ -f "$CACHE" ]] || curl -fSL --retry 3 -o "$CACHE" "https://alphacephei.com/vosk/models/$NAME.zip"
[[ "$(shasum -a 256 "$CACHE" | cut -d' ' -f1)" == "$SHA" ]] || { print -u2 "checksum mismatch for $CACHE — refusing"; rm -f "$CACHE"; exit 1; }
unzip -q "$CACHE" -d "$TMP"
rm -rf "$DEST"; mkdir -p "${DEST:h}"
mv "$TMP/$NAME" "$DEST"
rm -f "$DEST/README"
print -n "$NAME" > "$DEST/uuid"   # StorageService copies the model to app storage only when this changes
print "Telugu model → $DEST ($(du -sh "$DEST" | cut -f1))"
