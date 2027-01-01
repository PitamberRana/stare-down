#!/bin/bash
# Builds the Android app file (downloads/StareDown.apk) that the /get page offers.
set -e
cd "$(dirname "$0")/.."
if [ -z "$ANDROID_HOME" ]; then
  for d in "$HOME/Library/Android/sdk" /opt/homebrew/share/android-commandlinetools; do [ -d "$d/platforms" ] && export ANDROID_HOME="$d" && break; done
fi
[ -n "$ANDROID_HOME" ] || { echo "Android SDK not found. Install Android Studio and open it once."; exit 1; }
# Capacitor 8 needs Java 21
for j in /opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home "/Applications/Android Studio.app/Contents/jbr/Contents/Home"; do
  [ -x "$j/bin/java" ] && "$j/bin/java" -version 2>&1 | grep -q '"2[1-9]' && export JAVA_HOME="$j" && break
done
npx cap sync   # updates both the iPhone and Android projects
(cd android && ./gradlew assembleDebug)
mkdir -p downloads
cp android/app/build/outputs/apk/debug/app-debug.apk downloads/StareDown.apk
echo "Built downloads/StareDown.apk ($(du -h downloads/StareDown.apk | cut -f1))"
