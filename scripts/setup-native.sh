#!/bin/bash
# Applies Stare Down's settings to the ios/ and android/ projects (camera permission,
# portrait only, no status bar, icons). Safe to run again after `npx cap add`.
set -e
cd "$(dirname "$0")/.."
P=ios/App/App/Info.plist
pb(){ /usr/libexec/PlistBuddy -c "$1" "$P" 2>/dev/null || true; }
pb "Delete :NSCameraUsageDescription"
pb "Add :NSCameraUsageDescription string 'Stare Down uses the front camera to see when you blink. Video stays on your phone, except in Duel where it goes straight to your friend.'"
pb "Delete :UISupportedInterfaceOrientations"; pb "Delete :UISupportedInterfaceOrientations~ipad"
pb "Add :UISupportedInterfaceOrientations array"; pb "Add :UISupportedInterfaceOrientations:0 string UIInterfaceOrientationPortrait"
pb "Delete :UIStatusBarHidden"; pb "Add :UIStatusBarHidden bool true"
pb "Delete :UIViewControllerBasedStatusBarAppearance"; pb "Add :UIViewControllerBasedStatusBarAppearance bool false"

M=android/app/src/main/AndroidManifest.xml
grep -q 'screenOrientation' $M || sed -i '' 's#android:launchMode="singleTask"#android:launchMode="singleTask"\
            android:screenOrientation="portrait"#' $M
grep -q 'permission.CAMERA' $M || sed -i '' 's#<uses-permission android:name="android.permission.INTERNET" />#<uses-permission android:name="android.permission.INTERNET" />\
    <uses-permission android:name="android.permission.CAMERA" />\
    <uses-permission android:name="android.permission.VIBRATE" />\
    <uses-feature android:name="android.hardware.camera.front" android:required="false" />#' $M

npx --yes @capacitor/assets@3 generate --iconBackgroundColor '#07070d' --iconBackgroundColorDark '#07070d' \
  --splashBackgroundColor '#07070d' --splashBackgroundColorDark '#07070d' --ios --android > /dev/null
npx cap sync
echo "native setup done"
