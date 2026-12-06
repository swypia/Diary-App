<p align="center">
  <img src="design/banner.png" alt="Diary: a soft pastel journal" width="100%">
</p>

## Diary

Diary is a cute, minimal journaling app made for slowing down. Each day you can write a few lines, pick a little face that matches your mood, and see your days fill the calendar with soft colors. It greets you by name depending on the time of day, from a gentle good morning to a sleepy good night.

Make it yours with light, dark or system mode, pastel pink, blue or violet themes, or a fully custom look with your own colors and font. Lock it with a passcode to keep your thoughts private. Everything stays on your phone, with no accounts and no sharing.

Created by Swypia.

## Features

- **Daily entry** on a lined page, with a mood picker of five little faces
- **Calendar** where each day you wrote is colored by your mood
- **Greeting** with your name that changes through the day: good morning, afternoon, evening and night
- **Passcode lock** (4 digits) that also hides the app when you switch away from it
- **Settings**
  - **General:** your name and username, passcode on/off and change
  - **Personalisation:** Light, Dark or System mode; Pastel Pink, Blue and Violet themes; a Custom theme where you pick your own colors; and a font choice
  - **About:** what Diary is and who made it

## Get the Android app (APK)

The APK is built for you by GitHub, so you don't need Android Studio.

1. Push to the `main` branch (or open the **Actions** tab, choose **Build APK** and press **Run workflow**).
2. Wait a few minutes for the run to turn green.
3. Open the run and download the APK from the **Artifacts** section. It is a zip: **Diary-release-apk** holds `Diary-release.apk`, and **Diary-debug-apk** holds `app-debug.apk`.
4. Copy the APK to your phone and open it. Android may ask you to allow installs from this source.

### Release builds (signed)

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

4. Run **Build APK** again. You now get **Diary-release-apk**.

**Keep `diary-release.jks` and its passwords safe, and never commit them.** Back them up somewhere private. If you lose the key, you can't publish updates to the same app.

## Try it in a browser

No build needed. Open `www/index.html` in a browser, ideally with a phone-sized window.

```bash
npm test      # checks the dates, greetings, colors and passcode logic
```

## Project layout

```
www/                 the app (index.html, css/, js/, assets/logo.svg)
assets/              icon, adaptive icon layers and splash screens (PNG)
design/              logo, banner and splash sources (SVG) and the banner image
tests/               logic tests
capacitor.config.json  wraps the web app as an Android app (appId com.swypia.diary)
.github/workflows/build-apk.yml  builds the APK
```

## Good to know

- **Your entries stay on the device** in the app's local storage. Uninstalling the app deletes them, and there is no backup yet.
- **The passcode is a privacy lock, not encryption.** It keeps people out of the app, but the entries themselves are not encrypted. A forgotten passcode cannot be recovered.
- **Fonts are the ones already on your phone**, so they can look a little different from one device to another.

## Ideas for next time

Backup and restore, reminders to write, stickers on entries, a year-in-moods view, and a signed release build.

## License

MIT. See [LICENSE](LICENSE). Contributions are welcome through pull requests.
