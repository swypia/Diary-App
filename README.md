<p align="center">
  <img src="design/banner.png" alt="Diary: a soft pastel journal" width="100%">
</p>

# Diary

**A soft little place for your day.**

Diary is a cute, minimal journal for Android. Write a few lines, pick a little face that matches your mood, and watch your calendar fill with soft colors. No accounts, no ads, no sharing. Everything stays on your phone.

[**Download the app**](https://github.com/swypia/Diary-App/releases/latest) · [Visit the website](https://swypia.github.io/Diary-App/)

## What you can do

- **Write a page for each day** on a lined page. Pick one of five mood faces (happy, calm, okay, sad, upset). Even a mood with no words counts as an entry. Saved days open as a read-only preview, so a stray tap never starts editing or opens the keyboard. Tap the pencil to change one.
- **See your month at a glance.** Every day you wrote is colored by your mood.
- **Look back over the whole year.** The Year view shows all twelve months in color, plus how many days you wrote, your best streak, and a count of each mood.
- **Decorate your days.** Add up to 8 little stickers (stars, hearts, flowers and more) to any day. They are saved with your entry, so they are encrypted too.
- **Get a gentle reminder.** Turn on a daily notification and pick the time. It never shows what you wrote, and it may arrive a few minutes late.
- **Get a friendly hello.** Diary greets you by name, from good morning to good night, and keeps count of your entries and day streak.
- **Lock it with a password.** Your entries are encrypted, and Diary locks when you switch to another app.
- **Make it yours.** Light, dark or follow your phone. Pastel Pink, Blue or Violet, or pick your own colors with a color wheel, including the font color. Choose from ten fonts, set the text size and line spacing, make cards see-through, round or square the corners, and pick the color of each mood circle. Fonts come from your phone, so they can look a little different on each one.
- **Back up your diary.** Save a backup file anywhere you like, and restore it on a new phone.

## Install on your phone

Diary is installed from an APK file, not from an app store.

1. Open the [latest release](https://github.com/swypia/Diary-App/releases/latest) on your phone and download the `.apk` file.
2. Tap the file in your downloads.
3. If Android asks, allow installs from this source, then tap **Install**.
4. Open Diary, type your name, and start writing.

Android only for now. There is no iPhone version yet.

## Backing up and moving to a new phone

Your entries live only on your phone, so if you uninstall Diary or lose the phone, they are gone. A backup keeps them safe.

**Make a backup:** Settings > Backup & restore > **Create backup**. Pick where to save it from the share menu, such as Google Drive or your Files app.

**Restore a backup:** Install Diary on the new phone, go to Settings > Backup & restore > **Restore backup**, and choose your backup file. Restoring replaces whatever is in Diary at that moment.

## Your privacy

- Your entries are stored on your device. Diary does not upload anything and has no accounts.
- **Your entries are encrypted** (AES-256) with your password, which is never saved. A forgotten password cannot be recovered.
- **Backup files keep entries encrypted too.** Your name and theme are not encrypted. Backups made with version 1.0.0 are plain text, so delete them once you have a new one.
- Diary is left out of Android's cloud backup and blocks screenshots.
- Reminders are scheduled on your phone. Diary asks for permission to send notifications only when you turn a reminder on.
- Encryption is only as strong as your password, so avoid short or common ones.

## Questions

**Is Diary free?**
Yes. It is free and open source under the MIT License.

**I forgot my password. What now?**
There is no way to recover it. Uninstalling and reinstalling Diary starts you fresh. An old backup still needs the password you had when you made it.

**Why does Android warn me when I install?**
Android shows this for any app that does not come from an app store. Allowing the install from the source you downloaded from is normal.

**Why do the fonts look different on my phone?**
Diary uses the fonts already on your phone, so the same choice can look a little different from one phone to another.

## Coming later

Searching your entries and exporting your diary.

## For developers and contributors

Contributions are welcome through pull requests. How to build, test and publish the app is in [BUILDING.md](BUILDING.md).

## License

MIT. See [LICENSE](LICENSE). Created by Swypia.
