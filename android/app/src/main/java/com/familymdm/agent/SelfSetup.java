package com.familymdm.agent;

import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageManager;
import android.database.ContentObserver;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.Log;

/**
 * The agent sets itself up: once it is the phone's device owner it gives itself every right it can,
 * instead of asking someone to tap through Settings.
 *
 *  1. It grants itself WRITE_SECURE_SETTINGS (a device owner may grant itself permissions).
 *  2. With that it switches its own accessibility service on.
 *  3. It watches that setting: if anybody switches the service off, it is switched back on within a
 *     moment, so it cannot be turned off from Settings.
 *
 * What Android allows differs by version and maker, so every step is tried and what happened is
 * written to the activity log once (changes only): "refused" tells the administrator which one tap is
 * still needed (the Health check shows it).
 */
final class SelfSetup {
    private SelfSetup() {}

    private static final String TAG = "SelfSetup";
    private static final String PERM = "android.permission.WRITE_SECURE_SETTINGS";

    private static ContentObserver observer;

    private static ComponentName service(Context c) {
        return new ComponentName(c, BlockAccessibilityService.class);
    }

    /** Called with every policy apply (and from the service). Cheap when everything is already in place. */
    static void run(Context c, DevicePolicyManager dpm, ComponentName admin) {
        if (!dpm.isDeviceOwnerApp(c.getPackageName())) return;
        String result;
        try {
            result = grantSecureSettings(c, dpm, admin);
            if (result == null) result = enableAccessibility(c);
        } catch (Exception e) {
            result = "failed: " + e.getMessage();
        }
        note(c, result);
        try {
            extras(c, dpm, admin);
        } catch (Exception ignored) {
        }
        BatteryAllow.ask(c); // "unrestricted battery": asked, and the accessibility service presses Allow
        healDeadProxy(c, dpm, admin);
        // Everything the agent asks for, given to itself: runtime permissions (call log, contacts, location...) granted and
        // locked, and the special access Android has no call for (usage access, unrestricted battery) switched on by its own
        // accessibility service. Checked every hour; only what is missing is touched.
        long now = System.currentTimeMillis();
        if (now - Agent.prefs(c).getLong("selfGrantAt", 0) > 3600 * 1000L) {
            Agent.prefs(c).edit().putLong("selfGrantAt", now).apply();
            final Context app = c.getApplicationContext();
            new Thread(() -> PermissionGrant.grantAll(app, app.getPackageName(), true, false), "self-grant").start();
        }
        watchUsageAccess(c);
        ensureUsageAccess(c);
    }

    /**
     * The safety net under the watcher, called from every check-in (cheap: one look at the switch): usage access found
     * off is switched back on, at most every 2 minutes, so it cannot stay taken away even if a change was missed.
     */
    static void ensureUsageAccess(Context c) {
        long now = System.currentTimeMillis();
        if (Agent.usageAccessOn(c) || EmergencyUnlock.isActive(c) || now - Agent.prefs(c).getLong("usageFixAt", 0) < 120_000L) return;
        if (!Agent.dpm(c).isDeviceOwnerApp(c.getPackageName())) return;
        Agent.prefs(c).edit().putLong("usageFixAt", now).apply();
        Log.i(TAG, "usage access is off: switching it back on");
        final Context app = c.getApplicationContext();
        new Thread(() -> PermissionGrant.grantAll(app, app.getPackageName(), true, true), "usage-fix").start();
    }

    private static android.app.AppOpsManager.OnOpChangedListener usageWatcher;

    /** Usage access switched off in Settings is switched straight back on (it cannot be taken away). */
    private static synchronized void watchUsageAccess(Context c) {
        if (usageWatcher != null) return;
        final Context app = c.getApplicationContext();
        try {
            android.app.AppOpsManager ops = app.getSystemService(android.app.AppOpsManager.class);
            usageWatcher = (op, pkg) -> {
                if (!app.getPackageName().equals(pkg) || Agent.usageAccessOn(app) || EmergencyUnlock.isActive(app)) return;
                Agent.addEvent(app, "restriction", "Someone switched LockGuard's usage access off: it is switched back on");
                new Thread(() -> PermissionGrant.grantAll(app, app.getPackageName(), true), "usage-back").start();
            };
            ops.startWatchingMode(android.app.AppOpsManager.OPSTR_GET_USAGE_STATS, app.getPackageName(), usageWatcher);
        } catch (Exception e) {
            usageWatcher = null;
        }
    }

    /**
     * A phone left pointing at a proxy on itself that nothing answers on (an old filter that was removed, or our own
     * inspection after a crash) has no working internet and shows Wi-Fi with a "!". When the address is this phone and
     * nothing listens there, the setting is cleared. Runs off the main thread (it tries to connect).
     */
    private static void healDeadProxy(Context c, DevicePolicyManager dpm, ComponentName admin) {
        final Context app = c.getApplicationContext();
        new Thread(() -> {
            try {
                android.content.ContentResolver cr = app.getContentResolver();
                String host = Settings.Global.getString(cr, "global_http_proxy_host");
                int port = Settings.Global.getInt(cr, "global_http_proxy_port", 0);
                if (host == null || port <= 0) return;
                host = host.trim();
                if (!(host.equals("localhost") || host.equals("127.0.0.1") || host.equals("::1"))) return;
                try (java.net.Socket s = new java.net.Socket(java.net.Proxy.NO_PROXY)) {
                    s.connect(new java.net.InetSocketAddress("127.0.0.1", port), 500);
                    return; // something answers there: leave it alone
                } catch (java.io.IOException dead) {
                    // nothing listens: the phone has no internet through it
                }
                try {
                    dpm.setRecommendedGlobalProxy(admin, null);
                } catch (Exception ignored) {
                }
                try {
                    Settings.Global.putString(cr, "global_http_proxy_host", "");
                    Settings.Global.putString(cr, "global_http_proxy_port", "0");
                    Settings.Global.putString(cr, "global_http_proxy_exclusion_list", "");
                    Settings.Global.putString(cr, "http_proxy", ":0");
                } catch (Exception ignored) {
                }
                Agent.addEvent(app, "restriction", "The phone pointed at a proxy that no longer exists (" + host + ":" + port + "), so it had no internet: that setting was cleared");
            } catch (Exception ignored) {
            }
        }, "heal-proxy").start();
    }

    /**
     * Other rights the agent would like (usage access for screen time, drawing over other apps). A device owner may
     * grant itself ordinary permissions; whether Android also lets it for these two differs by version, so each is
     * tried and the outcome is written to the activity log once.
     */
    private static void extras(Context c, DevicePolicyManager dpm, ComponentName admin) {
        StringBuilder refused = new StringBuilder();
        String[][] wanted = {{"android.permission.PACKAGE_USAGE_STATS", "usage access (screen time)"},
                {"android.permission.SYSTEM_ALERT_WINDOW", "drawing over other apps"}};
        for (String[] w : wanted) {
            try {
                if (dpm.getPermissionGrantState(admin, c.getPackageName(), w[0]) == DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED) continue;
                dpm.setPermissionGrantState(admin, c.getPackageName(), w[0], DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED);
            } catch (Exception ignored) {
            }
        }
        if (!Agent.usageAccessOn(c)) refused.append("usage access (screen time)");
        if (!android.provider.Settings.canDrawOverlays(c)) refused.append(refused.length() > 0 ? ", " : "").append("drawing over other apps");
        String now = refused.length() == 0 ? "ok" : refused.toString();
        if (now.equals(Agent.prefs(c).getString("selfSetupExtras", ""))) return;
        Agent.prefs(c).edit().putString("selfSetupExtras", now).apply();
        Agent.addEvent(c, "restriction", refused.length() == 0
                ? "The agent holds usage access and may draw over other apps"
                : "Android still needs a tap on the phone for: " + refused + " (Safety → Health check shows where)");
    }

    /** null when the agent now holds WRITE_SECURE_SETTINGS, otherwise why not. */
    private static String grantSecureSettings(Context c, DevicePolicyManager dpm, ComponentName admin) {
        if (c.checkSelfPermission(PERM) == PackageManager.PERMISSION_GRANTED) return null;
        try {
            boolean ok = dpm.setPermissionGrantState(admin, c.getPackageName(), PERM, DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED);
            if (ok && c.checkSelfPermission(PERM) == PackageManager.PERMISSION_GRANTED) return null;
            return ok ? "Android accepted the grant but it did not take effect" : "Android refused to let the agent grant itself the right to change settings";
        } catch (SecurityException e) {
            return "Android refused to let the agent grant itself the right to change settings (" + e.getMessage() + ")";
        }
    }

    /** For AccessGate's timer: switches the service on when LockGuard holds the right to (quietly does nothing otherwise). */
    static void tryEnableAccessibility(Context c) {
        try {
            if (EmergencyUnlock.isActive(c) || c.checkSelfPermission(PERM) != PackageManager.PERMISSION_GRANTED) return;
            if (enableAccessibility(c) == null) Agent.addEvent(c, "restriction", "LockGuard's accessibility was off: switched back on");
        } catch (Exception ignored) {
        }
    }

    /** Switches the accessibility service on, when allowed. null when it is on afterwards. */
    private static String enableAccessibility(Context c) {
        if (Agent.accessibilityServiceOn(c)) return null;
        String me = service(c).flattenToShortString();
        String cur = Settings.Secure.getString(c.getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
        String next = cur == null || cur.isEmpty() ? me : (cur.contains(me) ? cur : cur + ":" + me);
        try {
            Settings.Secure.putString(c.getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES, next);
            Settings.Secure.putInt(c.getContentResolver(), Settings.Secure.ACCESSIBILITY_ENABLED, 1);
        } catch (SecurityException e) {
            return "the accessibility service could not be switched on by the agent (" + e.getMessage() + ")";
        }
        return Agent.accessibilityServiceOn(c) ? null : "the accessibility switch did not turn on";
    }

    /** Writes to the activity log only when the outcome changes. */
    private static void note(Context c, String problem) {
        String now = problem == null ? "ok" : problem;
        String before = Agent.prefs(c).getString("selfSetupResult", "");
        if (now.equals(before)) return;
        Agent.prefs(c).edit().putString("selfSetupResult", now).apply();
        if (problem == null) Agent.addEvent(c, "restriction", "The agent set itself up: its accessibility service is on and is kept on");
        else if (android.os.Build.VERSION.SDK_INT >= 30) Agent.addEvent(c, "restriction", "Self set-up: LockGuard still needs its special right. It gives itself that once accessibility is on and the phone is unlocked on Wi-Fi (Safety → Health check)");
        else Agent.addEvent(c, "restriction", "Self set-up: " + problem + ". One tap on the phone is still needed (Safety → Health check).");
        Log.i(TAG, now);
    }

    /** Keeps the accessibility switch on: if it is turned off, it is turned back on. Started by the service. */
    static void watch(final Context c) {
        if (observer != null) return;
        final Context app = c.getApplicationContext();
        observer = new ContentObserver(new Handler(Looper.getMainLooper())) {
            @Override
            public void onChange(boolean selfChange, Uri uri) {
                try {
                    DevicePolicyManager dpm = Agent.dpm(app);
                    if (!dpm.isDeviceOwnerApp(app.getPackageName())) return;
                    if (EmergencyUnlock.isActive(app)) return; // an emergency unlock leaves the phone alone
                    if (app.checkSelfPermission(PERM) != PackageManager.PERMISSION_GRANTED) return;
                    if (!Agent.accessibilityServiceOn(app)) {
                        enableAccessibility(app);
                        Agent.addEvent(app, "restriction", "Someone switched the accessibility service off: it was switched back on");
                    }
                } catch (Exception ignored) {
                }
            }
        };
        try {
            app.getContentResolver().registerContentObserver(Settings.Secure.getUriFor(Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES), false, observer);
        } catch (Exception e) {
            observer = null;
        }
    }

    /** Set by release(): the agent is giving up the phone, so nothing switches the service back on any more. */
    static volatile boolean released = false;

    /**
     * The accessibility service calls this itself, the instant Android switches it off (onUnbind): the switch is written
     * back at once, and twice more a moment later in case Settings writes after us. This does not wait for the watcher
     * or the 30-second check.
     */
    static void reenableAtOnce(final Context c) {
        final Context app = c.getApplicationContext();
        final Handler h = new Handler(Looper.getMainLooper());
        final Runnable go = new Runnable() {
            @Override
            public void run() {
                try {
                    if (released || EmergencyUnlock.isActive(app)) return;
                    if (!Agent.dpm(app).isDeviceOwnerApp(app.getPackageName())) return;
                    if (app.checkSelfPermission(PERM) != PackageManager.PERMISSION_GRANTED) return;
                    if (Agent.accessibilityServiceOn(app)) return;
                    if (enableAccessibility(app) == null) Agent.addEvent(app, "restriction", "Someone switched the accessibility service off: it was switched back on at once");
                } catch (Exception ignored) {
                }
            }
        };
        go.run();
        h.postDelayed(go, 250);
        h.postDelayed(go, 1000);
    }

    static void stopWatching(Context c) {
        if (observer == null) return;
        try {
            c.getApplicationContext().getContentResolver().unregisterContentObserver(observer);
        } catch (Exception ignored) {
        }
        observer = null;
    }
}
