# Stare Down

A blink-contest game that uses your phone's front camera. Solo vs. monsters, a Daily Challenge with a leaderboard, and 2-phone Duels with live video.

## Run it on your Mac

```bash
npm install
npm start
```

Then open http://localhost:8765. To reach it from a phone, the page must be on **https** (the camera needs it), e.g. `ngrok http 8765`.

## Put it online for free (Render)

No credit card needed. You need a free GitHub account and a free Render account.

1. Create an empty repository on GitHub called `stare-down`.
2. In this folder:
   ```bash
   git init
   git add .
   git commit -m "Stare Down"
   git branch -M main
   git remote add origin https://github.com/YOUR-NAME/stare-down.git
   git push -u origin main
   ```
3. On https://render.com, sign in with GitHub, choose **New → Blueprint**, and pick the `stare-down` repository. It reads `render.yaml` and sets everything up on the free plan.
4. After a few minutes you get a permanent link like `https://stare-down.onrender.com`.

Free-plan limits to know:
- The server sleeps after 15 minutes without visitors. The first visit after that takes about 30–60 seconds to wake it.
- The leaderboard is stored in a file, and it's wiped whenever the server restarts or you deploy an update.

## The phone apps (free)

The game lives in `www/`. The apps bundle it, including the eye tracker, so Solo works with no internet.
Duel and the leaderboard use the server named in `www/config.js`. Change it to your Render link once you have one, then run `npx cap sync`.

After changing anything in `www/`:
```bash
npx cap sync
```

### iPhone: install on your own phone (free Apple ID)
1. Open `ios/App/App.xcodeproj` in Xcode.
2. Xcode → Settings → Accounts → **+** → sign in with your Apple ID.
3. Click **App** in the left sidebar → **Signing & Capabilities** → Team: pick your name (Personal Team). If the bundle ID is taken, change `app.staredown.game` to something unique.
4. Plug in your iPhone, pick it at the top of Xcode, press **▶ Run**.
5. On the iPhone: Settings → General → VPN & Device Management → trust your Apple ID. Also turn on Settings → Privacy & Security → **Developer Mode** if asked.
6. Free Apple IDs: the app stops opening after 7 days. Plug in and press Run again to renew.

### Android: build the APK
Needs Android Studio (free): https://developer.android.com/studio. Open it once so it installs the Android SDK.
```bash
./scripts/build-apk.sh
```
This builds `downloads/StareDown.apk`. The server offers it on the `/get` download page automatically.

## Download page

`/get` on your server (e.g. `https://stare-down.onrender.com/get`) shows:
- Android: a Download button for the APK, plus install steps.
- iPhone: Add to Home Screen steps.
- Computer: a QR code to open the page on a phone.

## Install it like an app (free)

Open the link on the phone, then:
- **iPhone (Safari):** Share button → **Add to Home Screen**.
- **Android (Chrome):** ⋮ menu → **Install app**.

It opens full-screen with its own icon, and Solo works offline after the first visit.
