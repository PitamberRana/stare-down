# Developing Stare Down

## Folders

```
www/            the game (also packed into the phone apps)
  index.html    page layout and styles
  js/           game code: core, monsters, eyes, sound, game, calibration, daily, duel, draw, main
  vendor/       Google MediaPipe eye tracker (bundled so it works offline)
  config.js     server link the phone apps use
  get.html      download page (/get)
server.js       serves the game, the download page, duels, daily scores and the stats page
store.js        storage for scores and counts (Upstash, or a local file)
ios/ android/   phone app projects (Capacitor)
downloads/      StareDown.apk build output (not in git; published via GitHub Releases)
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

To **publish** a new Android version (what the Download button gives people):

```bash
./scripts/release-apk.sh "What changed"
```

It bumps the version, builds, and uploads the APK as a GitHub Release. GitHub counts every download.

## Install counts

Private stats page: `https://stare-down.onrender.com/stats?key=YOUR_STATS_KEY`

Counts are anonymous: a random id made on each phone, nothing personal. They're stored in a free
Upstash Redis database, set with these environment variables on Render:

| Variable | Value |
|---|---|
| `UPSTASH_REDIS_REST_URL` | from Upstash → your database → REST API |
| `UPSTASH_REDIS_REST_TOKEN` | from the same place |
| `STATS_KEY` | any password you choose, for the stats page |

Without Upstash, counts and daily scores go to a local `stats.json` and reset when Render restarts.

## Hosting (Render, free)

Render Web Service: Node, build `npm install`, start `npm start`, Free instance (also described in `render.yaml`).
Every push to `main` redeploys automatically.

Live at **https://stare-down.onrender.com** (set in `www/config.js`, which the apps use).

Free-plan limits:
- It sleeps after 15 minutes without visitors. The next visit takes 30–60 seconds to wake it.
- Daily scores and counts reset on restart unless Upstash is connected (see Install counts).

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
