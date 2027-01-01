# Developing Stare Down

## Folders

```
www/            the game (also packed into the phone apps)
  index.html    page layout and styles
  js/           game code: core, monsters, eyes, sound, game, calibration, daily, duel, draw, main
  vendor/       Google MediaPipe eye tracker (bundled so it works offline)
  config.js     server link the phone apps use
  get.html      download page (/get)
server.js       serves the game, the download page, duels and the daily scores
ios/ android/   phone app projects (Capacitor)
downloads/      StareDown.apk, offered on the /get page
scripts/        build-apk.sh, setup-native.sh
```

## Run it on your Mac

```bash
npm install
npm start
```

Open http://localhost:8765. Phones need **https** for the camera, so use a tunnel to test on a phone:

```bash
ngrok http 8765
```

## After any change to `www/`

```bash
./scripts/build-apk.sh
```

This updates both the iPhone and Android projects and rebuilds `downloads/StareDown.apk`.
It needs Java 21 and the Android SDK (see below).

## Hosting (Render, free)

Render Web Service: Node, build `npm install`, start `npm start`, Free instance (also described in `render.yaml`).
Every push to `main` redeploys automatically.

Live at **https://stare-down.onrender.com** (set in `www/config.js`, which the apps use).

Free-plan limits:
- It sleeps after 15 minutes without visitors. The next visit takes 30–60 seconds to wake it.
- Daily scores are kept in a file, so they reset when the server restarts or redeploys.

## iPhone app on your own phone (free Apple ID)

1. Open `ios/App/App.xcodeproj` in Xcode.
2. Xcode → Settings → Accounts → **+** → sign in with your Apple ID.
3. Select **App** → **Signing & Capabilities** → Team: your Personal Team. If the bundle ID `app.staredown.game` is taken, change it.
4. Plug in the iPhone, choose it at the top, press **▶ Run**.
5. On the iPhone, trust the developer in Settings → General → VPN & Device Management, and turn on Developer Mode if asked.

Free Apple IDs: the app stops opening after 7 days. Press Run again to renew.

## Android build tools

- Android SDK: `brew install --cask android-commandlinetools`, then install `platforms;android-36`, `build-tools;36.0.0` and `platform-tools` with `sdkmanager`. Or install Android Studio.
- Java 21: `brew install openjdk@21`. `build-apk.sh` finds it automatically.
- The APK is signed with `~/.android/debug.keystore`. Keep that file: if it's lost, players must uninstall the old app before installing an update.

## Other notes

- Capacitor is pinned to **8.7.2**. Version 9 has no matching iPhone package yet.
- `scripts/setup-native.sh` re-applies camera permission, portrait lock and icons if you ever recreate `ios/` or `android/`.
