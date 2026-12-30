# DukanGo — 4 Android APKs & In-App Self-Update Guide

This repository automatically builds **4 separate, isolated Android APKs** via GitHub Actions with **built-in in-app updates** (no Play Store needed, and all user logins/orders/saved data stay safe across updates):

| App | Package ID | APK File |
| --- | --- | --- |
| **DukanGo** (Customer) | `in.dukango.customer` | `dukango-customer.apk` |
| **DukanGo Partner** (Shopkeeper) | `in.dukango.partner` | `dukango-shopkeeper.apk` |
| **DukanGo Rider** | `in.dukango.rider` | `dukango-rider.apk` |
| **DukanGo Admin** | `in.dukango.admin` | `dukango-admin.apk` |

---

## 1. One-Time Setup: Permanent Signing Keystore (CRITICAL for Safe Updates)

Android only allows a new APK to install **directly over the old APK without deleting user data** if both APKs are signed with the **exact same keystore**.

Run this once on any computer with Java installed:

```bash
keytool -genkey -v -keystore dukango-release.keystore -alias dukango -keyalg RSA -keysize 2048 -validity 10000
base64 -w 0 dukango-release.keystore > keystore.base64.txt
```

Keep `dukango-release.keystore` backed up safely. Then in your GitHub Repository go to **Settings → Secrets and variables → Actions → New repository secret** and add:

1. `ANDROID_KEYSTORE_BASE64` — full content of `keystore.base64.txt`
2. `ANDROID_KEYSTORE_PASSWORD` — keystore password you chose
3. `ANDROID_KEY_ALIAS` — `dukango`
4. `ANDROID_KEY_PASSWORD` — key password you chose

---

## 2. Build & Publish a New Update (4 APKs at Once)

1. Push your latest code to the `main` branch on GitHub.
2. Open **Actions → Build 4 DukanGo Android APKs → Run workflow**.
3. Enter:
   - `release_notes`: short list of new features/fixes
   - `min_version_code`: leave blank to use auto `run_number + 25` (e.g. run #1 → `26`), or enter a higher number if existing phones already have a higher `versionCode`
   - Keep `publish_release` checked (`true`) — release builds fail fast if any of the 4 keystore secrets are missing so users never get debug-signed APKs
4. Wait ~4–6 minutes. GitHub automatically publishes all 4 signed APKs and `releases-manifest.json` under **Releases**.

---

## 3. Push the Update Inside Every User's App (Zero External Links)

1. Make sure the GitHub repository is **Public** so phones can download APKs directly from GitHub Releases.
2. Open **DukanGo Admin → Settings → App Releases**.
3. In **Auto-Fill from Latest GitHub Release**, enter `your-github-username/your-new-repo` (or paste the full GitHub URL) and click **Fetch Latest Release**.
4. Verify the version name, `#versionCode`, notes, and (optional) **Force Update** toggle across all 4 portal tabs.
5. Click **Publish Live Update for All 4 Apps**.

Every phone running an older APK immediately receives an **in-app Update popup** with a single **"Download & Install Update"** button. Tapping it downloads the new APK and installs it directly over the existing app — **no uninstall needed, zero data loss!**

---

## Note on Data Safety & Firebase

- All 4 apps connect directly to the Firebase project **`dukango-rewari-app-ff233`** (`src/firebase/config.ts`), independent of which GitHub repo builds the APKs.
- All customer profiles, shops, KYC photos, riders, and live orders are stored in **Firebase Firestore**, never inside the APK file.
- Local login state & offline cache are preserved automatically whenever the update APK has the **same Package ID + same Signing Keystore + higher `versionCode`**.
