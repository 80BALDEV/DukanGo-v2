import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PORTALS = {
  customer: {
    appId: 'in.dukango.customer',
    appName: 'DukanGo',
    apkFilename: 'dukango-customer.apk',
    bgColor: '#FF5A1F',
    iconFile: 'customer.png',
  },
  shopkeeper: {
    appId: 'in.dukango.partner',
    appName: 'DukanGo Partner',
    apkFilename: 'dukango-shopkeeper.apk',
    bgColor: '#141821',
    iconFile: 'shopkeeper.png',
  },
  rider: {
    appId: 'in.dukango.rider',
    appName: 'DukanGo Rider',
    apkFilename: 'dukango-rider.apk',
    bgColor: '#059669',
    iconFile: 'rider.png',
  },
  admin: {
    appId: 'in.dukango.admin',
    appName: 'DukanGo Admin',
    apkFilename: 'dukango-admin.apk',
    bgColor: '#0F172A',
    iconFile: 'admin.png',
  },
};

const portalKey = (process.env.VITE_APP_PORTAL || 'customer').trim().toLowerCase();
const portal = PORTALS[portalKey] || PORTALS.customer;
const versionName = (process.env.VITE_APP_VERSION || '1.0.0').trim();
const parsedCode = Number.parseInt(process.env.VITE_APP_VERSION_CODE || '1', 10);
const versionCode = Number.isFinite(parsedCode) && parsedCode >= 1 ? parsedCode : 1;
const rootDir = process.cwd();

// Mode: --write-config writes capacitor.config.json for Capacitor CLI (avoids TS/ESM issues in "type": "module" repos)
if (process.argv.includes('--write-config')) {
  const capConfig = {
    appId: portal.appId,
    appName: portal.appName,
    webDir: 'dist',
    server: {
      androidScheme: 'https',
      cleartext: false,
    },
    android: {
      allowMixedContent: false,
      backgroundColor: portal.bgColor,
    },
    plugins: {
      FirebaseAuthentication: {
        skipNativeAuth: true,
        providers: ['google.com'],
      },
      SplashScreen: {
        launchShowDuration: 250,
        launchAutoHide: true,
        showSpinner: false,
      },
    },
  };
  fs.writeFileSync(
    path.join(rootDir, 'capacitor.config.json'),
    JSON.stringify(capConfig, null, 2) + '\n',
    'utf8'
  );
  console.log(`Wrote capacitor.config.json -> ${portal.appId} (${portal.appName})`);
  process.exit(0);
}

// 1. Patch android/app/build.gradle applicationId, versionCode, versionName & optional release signingConfig
const gradlePath = path.join(rootDir, 'android', 'app', 'build.gradle');
if (fs.existsSync(gradlePath)) {
  let gradle = fs.readFileSync(gradlePath, 'utf8');
  gradle = gradle.replace(/applicationId\s+["'][^"']*["']/, `applicationId "${portal.appId}"`);
  gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
  gradle = gradle.replace(/versionName\s+["'][^"']*["']/, `versionName "${versionName}"`);

  // Add release signing config reading from environment variables when keystore is supplied
  if (!gradle.includes('DUKANGO_KEYSTORE_PATH') && gradle.includes('buildTypes {')) {
    // Patch buildTypes.release FIRST so regex does not match signingConfigs.release
    gradle = gradle.replace(
      /(buildTypes\s*\{[\s\S]*?\brelease\s*\{)/,
      `$1\n            if (System.getenv("DUKANGO_KEYSTORE_PATH")?.trim()) {\n                signingConfig signingConfigs.release\n            }`
    );

    const signingBlock = `
    signingConfigs {
        release {
            def ksPath = System.getenv("DUKANGO_KEYSTORE_PATH")
            if (ksPath != null && !ksPath.trim().isEmpty()) {
                storeFile file(ksPath.trim())
                storePassword System.getenv("DUKANGO_KEYSTORE_PASSWORD")
                keyAlias System.getenv("DUKANGO_KEY_ALIAS")
                keyPassword System.getenv("DUKANGO_KEY_PASSWORD")
            }
        }
    }
`;
    gradle = gradle.replace('buildTypes {', `${signingBlock}\n    buildTypes {`);
  }
  fs.writeFileSync(gradlePath, gradle, 'utf8');
  console.log(`Patched build.gradle -> ${portal.appId} v${versionName} (#${versionCode})`);
}

// 1b. Enable rgcfaIncludeGoogle in android/variables.gradle so Google Play Services Auth is bundled
const variablesGradlePath = path.join(rootDir, 'android', 'variables.gradle');
if (fs.existsSync(variablesGradlePath)) {
  let varsGradle = fs.readFileSync(variablesGradlePath, 'utf8');
  if (!varsGradle.includes('rgcfaIncludeGoogle')) {
    varsGradle = varsGradle.replace(
      /ext\s*\{/,
      'ext {\n    rgcfaIncludeGoogle = true'
    );
    fs.writeFileSync(variablesGradlePath, varsGradle, 'utf8');
    console.log('Enabled rgcfaIncludeGoogle = true in android/variables.gradle');
  }
}

// 1c. Wire google-services.json if present AND matches portal.appId
const googleServicesPath = path.join(rootDir, 'android', 'app', 'google-services.json');
let hasMatchingGoogleServices = false;
let matchedHasWebClient = false;
let extractedWebClientId = (process.env.GOOGLE_WEB_CLIENT_ID || '').trim();

if (fs.existsSync(googleServicesPath)) {
  try {
    const gsJson = JSON.parse(fs.readFileSync(googleServicesPath, 'utf8'));
    const clients = Array.isArray(gsJson.client) ? gsJson.client : [];
    const matchedClient = clients.find(
      (c) => c?.client_info?.android_client_info?.package_name === portal.appId
    );
    if (matchedClient) {
      hasMatchingGoogleServices = true;
      const webClient = Array.isArray(matchedClient.oauth_client)
        ? matchedClient.oauth_client.find((o) => o?.client_type === 3 && o?.client_id)
        : null;
      if (webClient?.client_id) {
        matchedHasWebClient = true;
        if (!extractedWebClientId) {
          extractedWebClientId = String(webClient.client_id).trim();
        }
      }
    }
    if (!extractedWebClientId) {
      for (const c of clients) {
        if (Array.isArray(c?.oauth_client)) {
          const webClient = c.oauth_client.find((o) => o?.client_type === 3 && o?.client_id);
          if (webClient?.client_id) {
            extractedWebClientId = String(webClient.client_id).trim();
            break;
          }
        }
      }
    }
  } catch (err) {
    console.warn('Could not parse android/app/google-services.json:', err.message);
  }
}

if (hasMatchingGoogleServices) {
  const rootBuildGradlePath = path.join(rootDir, 'android', 'build.gradle');
  if (fs.existsSync(rootBuildGradlePath)) {
    let rootGradle = fs.readFileSync(rootBuildGradlePath, 'utf8');
    if (!rootGradle.includes('com.google.gms:google-services')) {
      rootGradle = rootGradle.replace(
        /(dependencies\s*\{)/,
        `$1\n        classpath 'com.google.gms:google-services:4.4.2'`
      );
      fs.writeFileSync(rootBuildGradlePath, rootGradle, 'utf8');
      console.log('Added com.google.gms:google-services:4.4.2 classpath to android/build.gradle');
    }
  }
  if (fs.existsSync(gradlePath)) {
    let appGradle = fs.readFileSync(gradlePath, 'utf8');
    if (!appGradle.includes("com.google.gms.google-services")) {
      appGradle += "\nif (file('google-services.json').exists()) {\n    apply plugin: 'com.google.gms.google-services'\n}\n";
      fs.writeFileSync(gradlePath, appGradle, 'utf8');
      console.log(`Added conditional com.google.gms.google-services plugin for ${portal.appId}`);
    }
  }
} else {
  if (fs.existsSync(googleServicesPath)) {
    try {
      fs.unlinkSync(googleServicesPath);
      console.log(`Removed mismatched android/app/google-services.json for ${portal.appId}`);
    } catch (err) {
      console.warn('Could not remove mismatched google-services.json:', err.message);
    }
  }
  console.log(
    `No matching client in google-services.json for ${portal.appId} — using safe Firebase XML fallback strings so build succeeds.`
  );
}

// 2. Patch AndroidManifest.xml with required standard permissions
// Note: REQUEST_INSTALL_PACKAGES is intentionally omitted because direct HTTPS downloads use
// Android's system package installer without triggering false Play Protect / ColorOS blocks.
const manifestPath = path.join(rootDir, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');
  manifest = manifest.replace(
    /\s*<uses-permission android:name="android\.permission\.REQUEST_INSTALL_PACKAGES"\s*\/>/g,
    ''
  );
  const neededPermissions = [
    'android.permission.INTERNET',
    'android.permission.ACCESS_NETWORK_STATE',
    'android.permission.POST_NOTIFICATIONS',
    'android.permission.RECEIVE_BOOT_COMPLETED',
    'android.permission.WAKE_LOCK',
    'android.permission.ACCESS_FINE_LOCATION',
    'android.permission.ACCESS_COARSE_LOCATION',
    'android.permission.CAMERA',
  ];
  const additions = neededPermissions
    .filter((perm) => !manifest.includes(perm))
    .map((perm) => `    <uses-permission android:name="${perm}" />`)
    .join('\n');

  if (additions) {
    manifest = manifest.replace('</manifest>', `\n${additions}\n</manifest>`);
    console.log('Updated runtime permissions in AndroidManifest.xml');
  }

  // Register background reminder receivers (zero Firebase Console manual scheduling)
  if (!manifest.includes('ReminderAlarmReceiver')) {
    const receiverXml = `
        <receiver
            android:name=".ReminderAlarmReceiver"
            android:enabled="true"
            android:exported="false" />
        <receiver
            android:name=".ReminderBootReceiver"
            android:enabled="true"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
                <action android:name="android.intent.action.QUICKBOOT_POWERON" />
            </intent-filter>
        </receiver>
`;
    manifest = manifest.replace('</application>', `${receiverXml}    </application>`);
    console.log('Registered ReminderAlarmReceiver & ReminderBootReceiver in AndroidManifest.xml');
  }
  fs.writeFileSync(manifestPath, manifest, 'utf8');
}

// 3. Patch strings.xml so app launcher title, package_name & custom_url_scheme are strictly unique per portal
const stringsPath = path.join(rootDir, 'android', 'app', 'src', 'main', 'res', 'values', 'strings.xml');
if (fs.existsSync(stringsPath)) {
  let stringsXml = fs.readFileSync(stringsPath, 'utf8');
  stringsXml = stringsXml.replace(
    /<string name="app_name">[^<]*<\/string>/,
    `<string name="app_name">${portal.appName}</string>`
  );
  stringsXml = stringsXml.replace(
    /<string name="title_activity_main">[^<]*<\/string>/,
    `<string name="title_activity_main">${portal.appName}</string>`
  );
  stringsXml = stringsXml.replace(
    /<string name="package_name">[^<]*<\/string>/,
    `<string name="package_name">${portal.appId}</string>`
  );
  stringsXml = stringsXml.replace(
    /<string name="custom_url_scheme">[^<]*<\/string>/,
    `<string name="custom_url_scheme">${portal.appId}</string>`
  );

  const xmlEscape = (val) =>
    String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const upsertString = (xml, name, value) => {
    const tag = `<string name="${name}" translatable="false">${xmlEscape(value)}</string>`;
    const re = new RegExp(`<string name="${name}"[^>]*>[\\s\\S]*?<\\/string>`);
    if (re.test(xml)) return xml.replace(re, tag);
    return xml.replace('</resources>', `    ${tag}\n</resources>`);
  };

  // Ensure R.string.default_web_client_id always exists (needed by GoogleAuthProviderHandler.java).
  // Skip when google-services.json already has a client_type 3 OAuth entry for this package
  // because com.google.gms.google-services will auto-generate default_web_client_id.
  if (!hasMatchingGoogleServices || !matchedHasWebClient) {
    stringsXml = upsertString(
      stringsXml,
      'default_web_client_id',
      extractedWebClientId || 'REPLACE_WITH_WEB_CLIENT_ID.apps.googleusercontent.com'
    );
  }
  if (!hasMatchingGoogleServices) {
    // Fallback public Firebase options from src/firebase/config.ts (dukango-rewari-app-ff233)
    // so FirebaseInitProvider never crashes on launch before google-services.json is uploaded.
    stringsXml = upsertString(stringsXml, 'google_app_id', '1:885663721784:web:e5b0e80018a36d238879cd');
    stringsXml = upsertString(stringsXml, 'google_api_key', 'AIzaSyA_l3LQrsunzfnhxfz4d56ZtbQ31Gn03zI');
    stringsXml = upsertString(stringsXml, 'project_id', 'dukango-rewari-app-ff233');
    stringsXml = upsertString(stringsXml, 'google_storage_bucket', 'dukango-rewari-app-ff233.firebasestorage.app');
    stringsXml = upsertString(stringsXml, 'gcm_defaultSenderId', '885663721784');
  }

  fs.writeFileSync(stringsPath, stringsXml, 'utf8');
  console.log(`Patched strings.xml -> ${portal.appName} (${portal.appId})`);
}

// 4. Generate crisp, properly sized Android legacy + adaptive launcher icons per portal
const resDir = path.join(rootDir, 'android', 'app', 'src', 'main', 'res');
const valuesDir = path.join(resDir, 'values');
const anydpiDir = path.join(resDir, 'mipmap-anydpi-v26');

const iconCandidates = [
  path.join(rootDir, 'public', 'icons', portal.iconFile),
  path.join(rootDir, 'public', 'pwa-512x512.png'),
];
const sourceIcon = iconCandidates.find((p) => fs.existsSync(p));

if (sourceIcon && fs.existsSync(resDir)) {
  // Set matching adaptive icon background color so circles/squircles blend seamlessly
  fs.mkdirSync(valuesDir, { recursive: true });
  fs.writeFileSync(
    path.join(valuesDir, 'ic_launcher_background.xml'),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${portal.bgColor}</color>\n</resources>\n`,
    'utf8'
  );

  // Ensure adaptive icon XML uses our matching background color + foreground image
  fs.mkdirSync(anydpiDir, { recursive: true });
  const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`;
  fs.writeFileSync(path.join(anydpiDir, 'ic_launcher.xml'), adaptiveXml, 'utf8');
  fs.writeFileSync(path.join(anydpiDir, 'ic_launcher_round.xml'), adaptiveXml, 'utf8');

  // Check if ImageMagick `convert` is available for razor-sharp resizing
  let hasConvert = false;
  try {
    execFileSync('convert', ['-version'], { stdio: 'ignore' });
    hasConvert = true;
  } catch {
    hasConvert = false;
  }

  const densities = [
    { folder: 'mipmap-mdpi', legacy: 48, adaptive: 108 },
    { folder: 'mipmap-hdpi', legacy: 72, adaptive: 162 },
    { folder: 'mipmap-xhdpi', legacy: 96, adaptive: 216 },
    { folder: 'mipmap-xxhdpi', legacy: 144, adaptive: 324 },
    { folder: 'mipmap-xxxhdpi', legacy: 192, adaptive: 432 },
  ];

  for (const d of densities) {
    const dir = path.join(resDir, d.folder);
    fs.mkdirSync(dir, { recursive: true });

    const outLauncher = path.join(dir, 'ic_launcher.png');
    const outRound = path.join(dir, 'ic_launcher_round.png');
    const outForeground = path.join(dir, 'ic_launcher_foreground.png');

    if (hasConvert) {
      // Legacy square icon (exact pixel size)
      execFileSync('convert', [sourceIcon, '-resize', `${d.legacy}x${d.legacy}!`, '-strip', outLauncher]);
      // Round icon with clean circular mask for older Android launchers
      execFileSync('convert', [
        sourceIcon,
        '-resize',
        `${d.legacy}x${d.legacy}!`,
        '(',
        '-size',
        `${d.legacy}x${d.legacy}`,
        'xc:none',
        '-fill',
        'white',
        '-draw',
        `circle ${d.legacy / 2},${d.legacy / 2} ${d.legacy / 2},0`,
        ')',
        '-alpha',
        'off',
        '-compose',
        'CopyOpacity',
        '-composite',
        '-strip',
        outRound,
      ]);
      // Adaptive foreground: full-bleed edge-to-edge so gradients never show a square seam inside circular masks
      execFileSync('convert', [
        sourceIcon,
        '-resize',
        `${d.adaptive}x${d.adaptive}!`,
        '-strip',
        outForeground,
      ]);
    } else {
      fs.copyFileSync(sourceIcon, outLauncher);
      fs.copyFileSync(sourceIcon, outRound);
      fs.copyFileSync(sourceIcon, outForeground);
    }
  }
  console.log(
    `Generated Android icons from ${path.basename(sourceIcon)} (bg ${portal.bgColor}, ImageMagick=${hasConvert})`
  );
}

// 5. Patch MainActivity.java with native DownloadManager + live progress JS bridge (DukanGoUpdater)
// No REQUEST_INSTALL_PACKAGES or BroadcastReceiver needed (safe on Android 8-15 & ColorOS/Play Protect).
function findMainActivity(dir) {
  if (!fs.existsSync(dir)) return null;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findMainActivity(full);
      if (found) return found;
    } else if (entry.isFile() && entry.name === 'MainActivity.java') {
      return full;
    }
  }
  return null;
}

const javaRoot = path.join(rootDir, 'android', 'app', 'src', 'main', 'java');
const mainActivityPath = findMainActivity(javaRoot);
if (mainActivityPath) {
  const originalJava = fs.readFileSync(mainActivityPath, 'utf8');
  const pkgMatch = originalJava.match(/^\s*package\s+([A-Za-z0-9_.]+)\s*;/m);
  const pkgName = pkgMatch ? pkgMatch[1] : portal.appId;

  const mainDir = path.dirname(mainActivityPath);

  const reminderAlarmReceiverJava = `package ${pkgName};

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import java.util.Calendar;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;

public class ReminderAlarmReceiver extends BroadcastReceiver {
    public static final String PREFS_NAME = "dukango_daily_reminders";
    public static final String KEY_SCHEDULE_JSON = "schedule_json";
    public static final String KEY_LAST_SHOWN_KEY = "last_shown_slot_key";
    public static final String CHANNEL_ID = "dukango_daily_reminders";
    private static final int ALARM_REQUEST_CODE = 9301730;
    private static final long IST_OFFSET_MS = 19800000L; // +05:30

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String title = intent.getStringExtra("title");
        String body = intent.getStringExtra("body");
        String slot = intent.getStringExtra("slot");
        int notifId = intent.getIntExtra("notif_id", 9300);

        if (title != null && body != null && !title.trim().isEmpty()) {
            // Strict quiet-hours safety guard: NEVER notify at night (only 09:00 - 20:45 IST)
            int minutesIst = currentMinutesIst(System.currentTimeMillis());
            boolean insideDaytime = minutesIst >= (9 * 60) && minutesIst <= (20 * 60 + 45);
            String slotKey = currentDateKeyIst(System.currentTimeMillis()) + "_" + (slot == null ? "daily" : slot);

            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String lastShown = prefs.getString(KEY_LAST_SHOWN_KEY, "");
            if (insideDaytime && !slotKey.equals(lastShown)) {
                showNotification(context, notifId, title, body);
                prefs.edit().putString(KEY_LAST_SHOWN_KEY, slotKey).apply();
            }
        }

        // Immediately arm the next scheduled morning/evening alarm
        scheduleNext(context);
    }

    public static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel existing = nm.getNotificationChannel(CHANNEL_ID);
        if (existing != null) return;
        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID,
            "Daily DukanGo Reminders",
            NotificationManager.IMPORTANCE_DEFAULT
        );
        channel.setDescription("Morning 9:30 AM and Evening 5:30 PM personalized reminders. Silent at night.");
        nm.createNotificationChannel(channel);
    }

    public static boolean hasPermission(Context context) {
        if (Build.VERSION.SDK_INT < 33) return true;
        return ContextCompat.checkSelfPermission(
            context,
            "android.permission.POST_NOTIFICATIONS"
        ) == PackageManager.PERMISSION_GRANTED;
    }

    public static void showNotification(Context context, int id, String title, String body) {
        if (!hasPermission(context)) return;
        ensureChannel(context);
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        Intent launch = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (launch != null) {
            launch.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        }
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent contentIntent = launch != null
            ? PendingIntent.getActivity(context, id, launch, piFlags)
            : null;

        int smallIcon = context.getApplicationInfo().icon;
        if (smallIcon == 0) {
            smallIcon = android.R.drawable.ic_dialog_info;
        }

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(smallIcon)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT);

        if (contentIntent != null) {
            builder.setContentIntent(contentIntent);
        }

        try {
            nm.notify(id, builder.build());
        } catch (SecurityException ignored) {
        }
    }

    public static void cancelAlarm(Context context) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Intent intent = new Intent(context, ReminderAlarmReceiver.class);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pi = PendingIntent.getBroadcast(context, ALARM_REQUEST_CODE, intent, flags);
        am.cancel(pi);
    }

    public static void saveAndSchedule(Context context, String jsonPayload) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_SCHEDULE_JSON, jsonPayload == null ? "" : jsonPayload).apply();
        scheduleNext(context);
    }

    public static void clearAll(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().remove(KEY_SCHEDULE_JSON).remove(KEY_LAST_SHOWN_KEY).apply();
        cancelAlarm(context);
    }

    public static void scheduleNext(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_SCHEDULE_JSON, "");
        if (raw == null || raw.trim().isEmpty()) {
            cancelAlarm(context);
            return;
        }

        try {
            JSONObject root = new JSONObject(raw);
            JSONArray entries = root.optJSONArray("entries");
            if (entries == null || entries.length() == 0) {
                cancelAlarm(context);
                return;
            }

            long now = System.currentTimeMillis();
            JSONObject best = null;
            long bestTime = Long.MAX_VALUE;

            for (int i = 0; i < entries.length(); i++) {
                JSONObject item = entries.optJSONObject(i);
                if (item == null) continue;
                long ts = item.optLong("triggerAtMs", 0L);
                if (ts > now + 15000L && ts < bestTime) {
                    bestTime = ts;
                    best = item;
                }
            }

            // If all 14-day entries elapsed without opening the app, roll forward automatically in IST
            if (best == null) {
                int nextHourIst;
                int nextMinIst;
                String nextSlot;
                int minutesIst = currentMinutesIst(now);
                int dayOffset = 0;
                if (minutesIst < (9 * 60 + 29)) {
                    nextHourIst = 9; nextMinIst = 30; nextSlot = "morning";
                } else if (minutesIst < (17 * 60 + 29)) {
                    nextHourIst = 17; nextMinIst = 30; nextSlot = "evening";
                } else {
                    nextHourIst = 9; nextMinIst = 30; nextSlot = "morning"; dayOffset = 1;
                }

                // Pick a rotating personalized message matching that slot
                JSONObject chosen = null;
                int matchCount = 0;
                int seed = currentDayOfYearIst(now) + dayOffset;
                for (int i = 0; i < entries.length(); i++) {
                    JSONObject item = entries.optJSONObject(i);
                    if (item != null && nextSlot.equals(item.optString("slot"))) {
                        matchCount++;
                    }
                }
                if (matchCount > 0) {
                    int targetIdx = Math.abs(seed) % matchCount;
                    int seen = 0;
                    for (int i = 0; i < entries.length(); i++) {
                        JSONObject item = entries.optJSONObject(i);
                        if (item != null && nextSlot.equals(item.optString("slot"))) {
                            if (seen == targetIdx) {
                                chosen = item;
                                break;
                            }
                            seen++;
                        }
                    }
                }
                if (chosen == null) chosen = entries.optJSONObject(0);
                if (chosen == null) return;

                Calendar cal = Calendar.getInstance(TimeZone.getTimeZone("Asia/Kolkata"));
                cal.setTimeInMillis(now);
                cal.add(Calendar.DAY_OF_YEAR, dayOffset);
                cal.set(Calendar.HOUR_OF_DAY, nextHourIst);
                cal.set(Calendar.MINUTE, nextMinIst);
                cal.set(Calendar.SECOND, 0);
                cal.set(Calendar.MILLISECOND, 0);
                bestTime = cal.getTimeInMillis();
                best = chosen;
            }

            Intent intent = new Intent(context, ReminderAlarmReceiver.class);
            intent.putExtra("notif_id", best.optInt("id", 9300));
            intent.putExtra("slot", best.optString("slot", "morning"));
            intent.putExtra("title", best.optString("title", "DukanGo"));
            intent.putExtra("body", best.optString("body", ""));

            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                piFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pi = PendingIntent.getBroadcast(context, ALARM_REQUEST_CODE, intent, piFlags);
            AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, bestTime, pi);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, bestTime, pi);
            }
        } catch (Exception ignored) {
        }
    }

    private static int currentMinutesIst(long utcMs) {
        long istMs = utcMs + IST_OFFSET_MS;
        Calendar cal = Calendar.getInstance(TimeZone.getTimeZone("UTC"));
        cal.setTimeInMillis(istMs);
        return cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE);
    }

    private static int currentDayOfYearIst(long utcMs) {
        long istMs = utcMs + IST_OFFSET_MS;
        Calendar cal = Calendar.getInstance(TimeZone.getTimeZone("UTC"));
        cal.setTimeInMillis(istMs);
        return cal.get(Calendar.DAY_OF_YEAR);
    }

    private static String currentDateKeyIst(long utcMs) {
        long istMs = utcMs + IST_OFFSET_MS;
        Calendar cal = Calendar.getInstance(TimeZone.getTimeZone("UTC"));
        cal.setTimeInMillis(istMs);
        int y = cal.get(Calendar.YEAR);
        int m = cal.get(Calendar.MONTH) + 1;
        int d = cal.get(Calendar.DAY_OF_MONTH);
        return y + "-" + (m < 10 ? "0" : "") + m + "-" + (d < 10 ? "0" : "") + d;
    }
}
`;

  const reminderBootReceiverJava = `package ${pkgName};

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class ReminderBootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getAction();
        if (
            Intent.ACTION_BOOT_COMPLETED.equals(action) ||
            Intent.ACTION_MY_PACKAGE_REPLACED.equals(action) ||
            "android.intent.action.QUICKBOOT_POWERON".equals(action)
        ) {
            ReminderAlarmReceiver.scheduleNext(context);
        }
    }
}
`;

  fs.writeFileSync(path.join(mainDir, 'ReminderAlarmReceiver.java'), reminderAlarmReceiverJava, 'utf8');
  fs.writeFileSync(path.join(mainDir, 'ReminderBootReceiver.java'), reminderBootReceiverJava, 'utf8');
  console.log(`Generated ReminderAlarmReceiver.java & ReminderBootReceiver.java (${pkgName})`);

  const patchedJava = `package ${pkgName};

import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.URLUtil;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import java.net.URI;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static final int REQ_POST_NOTIFICATIONS = 4201;
    private boolean updaterAttached = false;
    private volatile long activeDownloadId = -1L;
    private final Handler progressHandler = new Handler(Looper.getMainLooper());
    private Runnable progressRunnable;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        ReminderAlarmReceiver.ensureChannel(this);
        ReminderAlarmReceiver.scheduleNext(this);
        attachInAppUpdater();
    }

    @Override
    public void onStart() {
        super.onStart();
        attachInAppUpdater();
    }

    @Override
    public void onDestroy() {
        stopProgressPolling();
        super.onDestroy();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_POST_NOTIFICATIONS && getBridge() != null) {
            boolean granted = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            final WebView webView = getBridge().getWebView();
            if (webView != null) {
                final String js = "window.dispatchEvent(new CustomEvent('dukango:notification-permission',{detail:{granted:"
                    + (granted ? "true" : "false") + "}}));";
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        try {
                            webView.evaluateJavascript(js, null);
                        } catch (Exception ignored) {
                        }
                    }
                });
            }
            if (granted) {
                ReminderAlarmReceiver.scheduleNext(this);
            }
        }
    }

    private void attachInAppUpdater() {
        if (updaterAttached || getBridge() == null) return;
        final WebView webView = getBridge().getWebView();
        if (webView == null) return;

        webView.addJavascriptInterface(new UpdaterBridge(), "DukanGoUpdater");
        webView.addJavascriptInterface(new RemindersBridge(), "DukanGoReminders");
        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(
                String url,
                String userAgent,
                String contentDisposition,
                String mimeType,
                long contentLength
            ) {
                boolean isApk = (mimeType != null && mimeType.toLowerCase().contains("package-archive"))
                    || (url != null && url.toLowerCase().split("\\\\?")[0].endsWith(".apk"));
                if (!isApk || !isAllowedHttpsUrl(url)) {
                    openExternal(url);
                    return;
                }
                String guessed = URLUtil.guessFileName(url, contentDisposition, mimeType);
                if (!enqueueApkDownload(url, guessed)) {
                    openExternal(url);
                }
            }
        });
        updaterAttached = true;
    }

    private void stopProgressPolling() {
        if (progressRunnable != null) {
            progressHandler.removeCallbacks(progressRunnable);
            progressRunnable = null;
        }
    }

    private boolean isAllowedHttpsUrl(String rawUrl) {
        if (rawUrl == null || rawUrl.trim().isEmpty()) return false;
        try {
            URI uri = new URI(rawUrl.trim());
            String scheme = uri.getScheme();
            String host = uri.getHost();
            return scheme != null
                && "https".equalsIgnoreCase(scheme)
                && host != null
                && !host.trim().isEmpty();
        } catch (Exception e) {
            return false;
        }
    }

    private String sanitizeApkFilename(String rawName) {
        String base = rawName == null ? "" : rawName.trim();
        int slash = Math.max(base.lastIndexOf('/'), base.lastIndexOf('\\\\'));
        if (slash >= 0 && slash < base.length() - 1) {
            base = base.substring(slash + 1);
        }
        base = base.replaceAll("[^A-Za-z0-9._-]", "-");
        if (base.isEmpty()) base = "dukango-update.apk";
        if (!base.toLowerCase().endsWith(".apk")) base = base + ".apk";
        return base;
    }

    private String resolveAppLabel() {
        try {
            CharSequence label = getApplicationInfo().loadLabel(getPackageManager());
            if (label != null && label.length() > 0) return label.toString();
        } catch (Exception ignored) {
        }
        return "DukanGo";
    }

    private void emitEvent(String state, int percent, long downloaded, long total, String message) {
        if (getBridge() == null) return;
        final WebView webView = getBridge().getWebView();
        if (webView == null) return;

        try {
            JSONObject payload = new JSONObject();
            payload.put("state", state);
            payload.put("percent", percent);
            payload.put("downloadedBytes", downloaded);
            payload.put("totalBytes", total);
            payload.put("message", message == null ? "" : message);
            final String js = "window.dispatchEvent(new CustomEvent('dukango:apk-download',{detail:"
                + payload.toString() + "}));";
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        webView.evaluateJavascript(js, null);
                    } catch (Exception ignored) {
                    }
                }
            });
        } catch (Exception ignored) {
        }
    }

    private boolean enqueueApkDownload(String url, String rawFilename) {
        if (!isAllowedHttpsUrl(url)) {
            emitEvent("failed", 0, 0L, 0L, "Invalid download link.");
            return false;
        }
        try {
            DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            if (dm == null) {
                emitEvent("failed", 0, 0L, 0L, "Download manager unavailable.");
                return false;
            }

            if (activeDownloadId != -1L) {
                try {
                    dm.remove(activeDownloadId);
                } catch (Exception ignored) {
                }
                activeDownloadId = -1L;
            }
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    stopProgressPolling();
                }
            });

            String safeName = sanitizeApkFilename(rawFilename);
            DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url.trim()));
            req.setTitle(resolveAppLabel() + " Update");
            req.setDescription("Downloading " + safeName);
            req.setMimeType("application/vnd.android.package-archive");
            req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, safeName);

            final long newId = dm.enqueue(req);
            activeDownloadId = newId;
            emitEvent("downloading", 0, 0L, 0L, "Starting download...");
            startProgressPolling(dm, newId, safeName);
            return true;
        } catch (Exception e) {
            emitEvent("failed", 0, 0L, 0L, "Opening browser download instead.");
            return false;
        }
    }

    private void startProgressPolling(final DownloadManager dm, final long downloadId, final String filename) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                stopProgressPolling();
                progressRunnable = new Runnable() {
                    @Override
                    public void run() {
                        if (downloadId != activeDownloadId) return;
                        Cursor cursor = null;
                        boolean keepPolling = true;
                        try {
                            DownloadManager.Query query = new DownloadManager.Query();
                            query.setFilterById(downloadId);
                            cursor = dm.query(query);
                            if (cursor != null && cursor.moveToFirst()) {
                                int statusIdx = cursor.getColumnIndex(DownloadManager.COLUMN_STATUS);
                                int bytesIdx = cursor.getColumnIndex(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR);
                                int totalIdx = cursor.getColumnIndex(DownloadManager.COLUMN_TOTAL_SIZE_BYTES);

                                int status = statusIdx >= 0 ? cursor.getInt(statusIdx) : DownloadManager.STATUS_FAILED;
                                long downloaded = bytesIdx >= 0 ? cursor.getLong(bytesIdx) : 0L;
                                long total = totalIdx >= 0 ? cursor.getLong(totalIdx) : -1L;

                                int percent = total > 0
                                    ? (int) Math.min(100L, Math.max(0L, (downloaded * 100L) / total))
                                    : 0;

                                if (status == DownloadManager.STATUS_SUCCESSFUL) {
                                    emitEvent("completed", 100, downloaded, total > 0 ? total : downloaded, filename);
                                    keepPolling = false;
                                } else if (status == DownloadManager.STATUS_FAILED) {
                                    emitEvent("failed", percent, downloaded, total > 0 ? total : 0L, "Download interrupted. Tap retry.");
                                    keepPolling = false;
                                } else if (status == DownloadManager.STATUS_PAUSED) {
                                    emitEvent("downloading", percent, downloaded, total > 0 ? total : 0L, "Waiting for network...");
                                } else {
                                    emitEvent("downloading", percent, downloaded, total > 0 ? total : 0L, "Downloading update...");
                                }
                            } else {
                                emitEvent("failed", 0, 0L, 0L, "Download cancelled.");
                                keepPolling = false;
                            }
                        } catch (Exception e) {
                            emitEvent("failed", 0, 0L, 0L, "Unable to read download progress.");
                            keepPolling = false;
                        } finally {
                            if (cursor != null) cursor.close();
                        }

                        if (keepPolling) {
                            progressHandler.postDelayed(this, 400L);
                        } else {
                            stopProgressPolling();
                        }
                    }
                };
                progressHandler.postDelayed(progressRunnable, 250L);
            }
        });
    }

    private void openExternal(String url) {
        if (!isAllowedHttpsUrl(url)) return;
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url.trim()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        } catch (Exception ignored) {
        }
    }

    private class UpdaterBridge {
        @JavascriptInterface
        public boolean isAvailable() {
            return true;
        }

        @JavascriptInterface
        public boolean startApkDownload(final String url, final String filename) {
            return enqueueApkDownload(url, filename);
        }

        @JavascriptInterface
        public void cancelDownload() {
            final long idToCancel = activeDownloadId;
            activeDownloadId = -1L;
            if (idToCancel != -1L) {
                try {
                    DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                    if (dm != null) dm.remove(idToCancel);
                } catch (Exception ignored) {
                }
            }
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    stopProgressPolling();
                }
            });
            emitEvent("idle", 0, 0L, 0L, "");
        }

        @JavascriptInterface
        public void openDownloads() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        Intent intent = new Intent(DownloadManager.ACTION_VIEW_DOWNLOADS);
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(intent);
                    } catch (Exception ignored) {
                    }
                }
            });
        }
    }

    private class RemindersBridge {
        @JavascriptInterface
        public boolean isAvailable() {
            return true;
        }

        @JavascriptInterface
        public boolean hasNotificationPermission() {
            return ReminderAlarmReceiver.hasPermission(MainActivity.this);
        }

        @JavascriptInterface
        public void requestNotificationPermission() {
            if (Build.VERSION.SDK_INT >= 33) {
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        try {
                            requestPermissions(
                                new String[]{"android.permission.POST_NOTIFICATIONS"},
                                REQ_POST_NOTIFICATIONS
                            );
                        } catch (Exception ignored) {
                        }
                    }
                });
            }
        }

        @JavascriptInterface
        public boolean syncSchedule(final String jsonPayload) {
            try {
                ReminderAlarmReceiver.saveAndSchedule(MainActivity.this, jsonPayload);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public void cancelAll() {
            try {
                ReminderAlarmReceiver.clearAll(MainActivity.this);
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public void sendTestNotification(final String title, final String body) {
            try {
                ReminderAlarmReceiver.showNotification(
                    MainActivity.this,
                    9399,
                    title == null ? "DukanGo" : title,
                    body == null ? "" : body
                );
            } catch (Exception ignored) {
            }
        }
    }
}
`;
  fs.writeFileSync(mainActivityPath, patchedJava, 'utf8');
  console.log(`Patched MainActivity.java (${pkgName}) with DukanGoUpdater + DukanGoReminders bridges`);
}
