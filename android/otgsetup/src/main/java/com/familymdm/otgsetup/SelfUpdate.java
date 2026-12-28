package com.familymdm.otgsetup;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentSender;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Keeps this app up to date by itself: looks at the project's newest build (the same version.json the other apps use),
 * and when it is newer, downloads this app's file and installs it over itself. Android asks "Update this app?" the
 * first time (and once to allow installing from this app); after the first self-update it is normally silent.
 * Only a file signed with the same key can replace the app, so a wrong file is simply refused by Android.
 */
final class SelfUpdate {
    private static final String BASE = "https://github.com/abegumbo-ui/MDM/releases/download/latest/";
    private static final String APK = "mdm-otg-setup.apk";
    private static volatile long lastCheck;
    private static volatile boolean busy;

    interface Say {
        void say(String s);
    }

    private SelfUpdate() {
    }

    static int mine(Context c) {
        try {
            PackageInfo pi = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
            return (int) (Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode);
        } catch (Exception e) {
            return 0;
        }
    }

    /** Result of a blocking version check. */
    static final class CheckResult {
        final boolean updateAvailable;
        final int newest;
        final boolean offline;
        CheckResult(boolean ua, int n, boolean off) { updateAvailable = ua; newest = n; offline = off; }
    }

    /** Blocking check: returns whether an update exists. Never throws. Call from a background thread. */
    static CheckResult checkBlocking(Context c) {
        try {
            byte[] raw = get(BASE + "version.json", 200_000);
            int newest = new JSONObject(new String(raw, "UTF-8")).getInt("versionCode");
            return new CheckResult(newest > mine(c), newest, false);
        } catch (Throwable t) {
            return new CheckResult(false, 0, true);
        }
    }

    /** Downloads and installs the update. Call from a background thread. */
    static void doUpdate(Context c, Say say) {
        final Context app = c.getApplicationContext();
        try {
            if (Build.VERSION.SDK_INT >= 26 && !app.getPackageManager().canRequestPackageInstalls()) {
                if (say != null) say.say("Allow this app to install updates, then come back.");
                Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + app.getPackageName()))
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try { app.startActivity(i); } catch (Exception ignored) { }
                return;
            }
            if (say != null) say.say("Downloading update...");
            File f = new File(app.getCacheDir(), "update.apk");
            download(BASE + APK, f);
            install(app, f);
        } catch (Throwable t) {
            if (say != null) say.say("Update failed: " + t.getMessage());
        }
    }

    /** Checks (at most every 20 minutes) in the background and installs a newer build. Never throws. */
    static void check(Context c, Say say) {
        final Context app = c.getApplicationContext();
        long now = System.currentTimeMillis();
        if (busy || now - lastCheck < 20 * 60 * 1000L) return;
        lastCheck = now;
        busy = true;
        new Thread(() -> {
            try {
                CheckResult r = checkBlocking(app);
                if (!r.updateAvailable) return;
                doUpdate(app, say);
            } finally {
                busy = false;
            }
        }, "self-update").start();
    }

    private static byte[] get(String url, int max) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        try (InputStream in = c.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] b = new byte[8192];
            int n;
            while ((n = in.read(b)) > 0) {
                out.write(b, 0, n);
                if (out.size() > max) throw new Exception("too big");
            }
            return out.toByteArray();
        } finally {
            c.disconnect();
        }
    }

    private static void download(String url, File to) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(60000);
        try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(to)) {
            byte[] b = new byte[1 << 16];
            int n;
            while ((n = in.read(b)) > 0) out.write(b, 0, n);
        } finally {
            c.disconnect();
        }
        if (to.length() < 1_000_000L) throw new Exception("incomplete download");
    }

    private static void install(Context c, File apk) throws Exception {
        PackageInstaller pi = c.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        p.setAppPackageName(c.getPackageName());
        if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        int id = pi.createSession(p);
        try (PackageInstaller.Session s = pi.openSession(id)) {
            try (InputStream in = new FileInputStream(apk); OutputStream out = s.openWrite("update", 0, apk.length())) {
                byte[] b = new byte[1 << 16];
                int n;
                while ((n = in.read(b)) > 0) out.write(b, 0, n);
                s.fsync(out);
            }
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            PendingIntent pend = PendingIntent.getBroadcast(c, id, new Intent(c, Result.class).setPackage(c.getPackageName()), flags);
            s.commit(pend.getIntentSender());
        }
    }

    /** Android's answer: when it needs the person to confirm "Update this app?", this puts that question on the screen. */
    public static class Result extends BroadcastReceiver {
        @Override
        public void onReceive(Context c, Intent i) {
            int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, -1);
            if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                Intent confirm = i.getParcelableExtra(Intent.EXTRA_INTENT);
                if (confirm != null) {
                    confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    try { c.startActivity(confirm); } catch (Exception ignored) { }
                }
            } else if (st == PackageInstaller.STATUS_SUCCESS) {
                //noinspection ResultOfMethodCallIgnored
                new File(c.getCacheDir(), "update.apk").delete();
            }
        }
    }
}
