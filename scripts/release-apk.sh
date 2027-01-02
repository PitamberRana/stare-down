#!/bin/bash
# Publishes a new Android version: bumps the version number, builds the APK,
# and uploads it as a GitHub Release. The /get page's Download button always
# points to the newest release, and GitHub counts every download.
# Usage: ./scripts/release-apk.sh "What changed"
set -e
cd "$(dirname "$0")/.."
NOTES="${1:-Updates and fixes}"
G=android/app/build.gradle

CODE=$(( $(sed -n 's/.*versionCode \([0-9]*\).*/\1/p' $G) + 1 ))
NAME="1.$((CODE - 1))"
sed -i '' "s/versionCode [0-9]*/versionCode $CODE/; s/versionName \"[^\"]*\"/versionName \"$NAME\"/" $G
echo "Version $NAME (code $CODE)"

./scripts/build-apk.sh
gh release create "v$NAME" downloads/StareDown.apk --title "Stare Down $NAME" \
  --notes "$NOTES

**Install on Android:** download StareDown.apk below, open it, and tap Install." --latest
echo "Released v$NAME: https://github.com/$(gh repo view --json nameWithOwner -q .nameWithOwner)/releases/tag/v$NAME"
