// Run after `npx cap add android`. Keeps the diary out of Android's cloud backup,
// blocks screenshots and the recent-apps preview, allows reminder notifications, and sets the APK version from package.json.
// Fails the build if it can't.
const fs = require('fs');
const path = require('path');

function edit(file, change, expected) {
  const out = change(fs.readFileSync(file, 'utf8'));
  if (!expected.test(out)) throw new Error('Could not harden ' + file);
  fs.writeFileSync(file, out);
}

const main = 'android/app/src/main';
edit(path.join(main, 'AndroidManifest.xml'),
  (s) => s.replace('android:allowBackup="true"', 'android:allowBackup="false"'),
  /android:allowBackup="false"/);

// Android 13+ needs this permission before any notification can appear (used by the daily reminder).
edit(path.join(main, 'AndroidManifest.xml'),
  (s) => s.includes('android.permission.POST_NOTIFICATIONS') ? s
    : s.replace('</manifest>', '    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />\n</manifest>'),
  /android\.permission\.POST_NOTIFICATIONS/);

const { appId } = require('../capacitor.config.json');
edit(path.join(main, 'java', ...appId.split('.'), 'MainActivity.java'),
  (s) => s.replace(/public class MainActivity extends BridgeActivity\s*\{\s*\}/, `public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE);
    }
}`),
  /FLAG_SECURE/);
// Set the APK's own version (what Android shows and checks when updating) to match the app.
const { version } = require('../package.json');
const [major, minor] = version.split('.').map(Number);
const buildNumber = major * 100 + minor; // 1.2.0 -> 102 ... keep increasing with each release
edit(path.join('android', 'app', 'build.gradle'),
  (s) => s.replace(/versionCode\s+\d+/, 'versionCode ' + buildNumber)
          .replace(/versionName\s+"[^"]*"/, 'versionName "' + version + '"'),
  new RegExp('versionName "' + version.replace(/\./g, '\\.') + '"'));
console.log('Android hardened and versioned ' + version);
