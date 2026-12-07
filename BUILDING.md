# Building Diary

Notes for people who want to build, test or publish the app. If you just want to use Diary, see the [README](README.md).

## Get an APK from GitHub (no Android Studio needed)

1. Push to the `main` branch, or open the **Actions** tab, choose **Build APK** and press **Run workflow**.
2. Wait a few minutes for the run to turn green.
3. Open the run and download the APK from **Artifacts**. It is a zip: **Diary-release-apk** holds `Diary-release.apk`, and **Diary-debug-apk** holds `app-debug.apk`.

### Publish a release (what the website's Download button points to)

Push a version tag and the workflow attaches the APK to a GitHub Release:

```bash
git tag v1.2.0
git push origin v1.2.0
```

If the signing secrets below are set, the release holds `Diary-release.apk`. If not, it holds an unsigned-by-you `Diary-debug.apk`.

## Signed release builds

A release APK must be signed with your own key. Until you add one, the build makes a debug APK instead.

**One-time setup** (on a computer with Java installed):

1. Create your key. It asks for passwords and a few details:
   ```bash
   keytool -genkeypair -v -keystore diary-release.jks -alias diary -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Turn the key file into text:
   ```bash
   base64 -w0 diary-release.jks      # on macOS: base64 -i diary-release.jks
   ```
3. In the repo go to **Settings > Secrets and variables > Actions > New repository secret** and add four secrets:

   | Secret name | Value |
   | --- | --- |
   | `ANDROID_KEYSTORE_BASE64` | the text from step 2 |
   | `ANDROID_KEYSTORE_PASSWORD` | the keystore password you chose |
   | `ANDROID_KEY_ALIAS` | `diary` |
   | `ANDROID_KEY_PASSWORD` | the key password you chose |

4. Run **Build APK** again.

**Keep `diary-release.jks` and its passwords safe, and never commit them.** Back them up somewhere private. If you lose the key, you can't publish updates to the same app. (`.gitignore` already blocks `*.jks` files.)

## Run it in a browser

The app code uses Capacitor imports, so it has to be bundled before a browser can run it:

```bash
npm install
npm run build        # creates www/js/app.bundle.js (not committed)
```

Then open `www/index.html`, ideally in a phone-sized window.

## Tests

```bash
npm test      # checks the dates, greetings, colors, year totals, reminder times and encryption logic
```

Needs Node 22 or newer.

## Project layout

```
www/                 the app (index.html, css/, js/, assets/logo.svg)
assets/              icon, adaptive icon layers and splash screens (PNG)
design/              logo, banner and splash sources (SVG) and the banner image
docs/                the project website (GitHub Pages)
tests/               logic tests
capacitor.config.json  wraps the web app as an Android app (appId com.swypia.diary)
.github/workflows/build-apk.yml  builds the APK and publishes releases
```

## Tip: add a lockfile

The repo has no `package-lock.json` yet, so installs can pick up newer package versions over time. Run `npm install` once on your computer and commit the `package-lock.json` it creates.
