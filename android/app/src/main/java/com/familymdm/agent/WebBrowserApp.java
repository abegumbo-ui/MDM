package com.familymdm.agent;

import android.content.Context;
import android.content.pm.PackageManager;
import android.util.Log;

import org.json.JSONObject;

/** LockGuard Browser (its own app, on Firefox's engine): put in, kept up to date and taken out by one switch on the dashboard. */
final class WebBrowserApp {
    private WebBrowserApp() {}

    static final String PKG = "com.familymdm.web";
    private static final String BASE = "https://github.com/abegumbo-ui/MDM/releases/download/latest/";
    private static final long LOOK_EVERY = 3 * 3600_000L, TRY_AGAIN = 15 * 60_000L;
    private static volatile boolean busy;

    private static int build(Context c) {
        try {
            return c.getPackageManager().getPackageInfo(PKG, PackageManager.MATCH_UNINSTALLED_PACKAGES).versionCode; // also while it is hidden
        } catch (PackageManager.NameNotFoundException e) {
            return 0;
        }
    }

    /** With every policy. One that was put on some other way is left alone while the switch is off. */
    static void apply(Context any, boolean wanted) {
        final Context c = any.getApplicationContext();
        android.content.SharedPreferences p = Agent.prefs(c);
        if (!wanted) {
            if (!p.getBoolean("webBrowserOn", false)) return;
            try {
                if (build(c) > 0) Installer.uninstall(c, PKG);
                p.edit().remove("webBrowserOn").remove("webBrowserLook").apply();
            } catch (Exception e) {
                Log.w("MdmAgent", "LockGuard Browser stays for now: " + e);
            }
            return;
        }
        p.edit().putBoolean("webBrowserOn", true).apply();
        long now = System.currentTimeMillis();
        if (busy || now < p.getLong("webBrowserLook", 0)) return;
        busy = true;
        p.edit().putLong("webBrowserLook", now + TRY_AGAIN).apply();
        new Thread(() -> {
            try {
                int newest = new JSONObject(new String(Api.getBytes(BASE + "web-version.json", null), "UTF-8")).getInt("versionCode");
                if (newest > build(c)) Installer.installFromUrl(c, BASE + "lockguard-browser.apk");
                else Agent.prefs(c).edit().putLong("webBrowserLook", System.currentTimeMillis() + LOOK_EVERY).apply();
            } catch (Exception e) {
                Log.w("MdmAgent", "LockGuard Browser: " + e); // tried again in a quarter of an hour
            } finally {
                busy = false;
            }
        }, "web-browser-app").start();
    }
}
