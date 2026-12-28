package com.familymdm.agent;

import android.accessibilityservice.AccessibilityServiceInfo;
import android.app.KeyguardManager;
import android.app.admin.DevicePolicyManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.PermissionInfo;
import android.content.res.Resources;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.util.Log;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityWindowInfo;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The one right a device owner cannot give itself: WRITE_SECURE_SETTINGS, with which LockGuard keeps its own accessibility
 * switched on. Android only hands it out over "debugging". The setup programs do that; a phone set up with a QR code has
 * none, so here LockGuard does it on its own phone, once, after a person switched accessibility on:
 *
 *  1. its accessibility service opens Developer options (switching them on when they are hidden) and Wireless debugging,
 *  2. it reads the pairing code Android shows, and LockGuard pairs with its own phone (AdbSelf, 127.0.0.1 only),
 *  3. it gives itself the right, then wireless debugging and Developer options go back to how they were and the key is deleted.
 *
 * Not only that one: whatever a later version asks for in its manifest that Android hands out this way only is found by itself
 * (missing()) and fetched the same way after the update. No computer, and no list to keep up.
 *
 * Needs Android 11+, Wi-Fi, and the screen on and unlocked. When the phone asks for its own screen lock on the way, the
 * person has a minute to type it; LockGuard never does. The debugging block is lifted only while this runs.
 */
final class SelfRights {
    private SelfRights() {}

    private static final String TAG = "SelfRights";
    static final String PERM = "android.permission.WRITE_SECURE_SETTINGS";
    private static final long MAX_MS = 150_000;
    private static final int MAX_TRIES = 4;
    private static final Pattern PORT = Pattern.compile("^\\S+:(\\d{4,5})$"), CODE = Pattern.compile("^\\d{6}$");

    private static volatile boolean running;
    private static volatile long until;

    /** True while it works in Settings: LockGuard's own blocks stay out of the way, and debugging is not blocked. */
    static boolean busy() {
        return running && System.currentTimeMillis() < until;
    }

    static boolean has(Context c) {
        return missing(c).isEmpty();
    }

    private static boolean holds(Context c, String perm) {
        return c.checkSelfPermission(perm) == PackageManager.PERMISSION_GRANTED;
    }

    /**
     * The permissions in LockGuard's own manifest that only debugging can give ("development" ones) and that it does not hold.
     * Those that are a switch in Settings as well (usage access) are left out: PermissionGrant works those.
     */
    static List<String> missing(Context c) {
        List<String> out = new ArrayList<>();
        try {
            PackageManager pm = c.getPackageManager();
            String[] asked = pm.getPackageInfo(c.getPackageName(), PackageManager.GET_PERMISSIONS).requestedPermissions;
            for (String p : asked == null ? new String[0] : asked) {
                if (holds(c, p)) continue;
                try {
                    int level = pm.getPermissionInfo(p, 0).protectionLevel;
                    if ((level & PermissionInfo.PROTECTION_FLAG_DEVELOPMENT) != 0 && (level & PermissionInfo.PROTECTION_FLAG_APPOP) == 0) out.add(p);
                } catch (PackageManager.NameNotFoundException unknownHere) {
                    // this Android has no such permission
                }
            }
        } catch (Exception e) {
            if (!holds(c, PERM)) out.add(PERM);
        }
        return out;
    }

    /** From the 30-second timer: starts by itself when the phone is ready, a few times at most. */
    static void maybe(Context c) {
        if (running || has(c) || Build.VERSION.SDK_INT < 30 || !Agent.isOwner(c)) return;
        if (Agent.prefs(c).getString("token", null) == null && !Agent.standalone(c)) return; // not set up yet
        // An update that needs something new starts counting afresh.
        String need = String.join(",", missing(c));
        if (!need.equals(Agent.prefs(c).getString("selfRightsFor", PERM))) Agent.prefs(c).edit().putString("selfRightsFor", need).remove("selfRightsTries").remove("selfRightsAt").apply();
        if (Agent.prefs(c).getInt("selfRightsTries", 0) >= MAX_TRIES) return;
        if (System.currentTimeMillis() - Agent.prefs(c).getLong("selfRightsAt", 0) < 30 * 60_000L) return;
        if (notReady(c) == null) start(c, false);
    }

    /** null when it can start now, otherwise what is missing. */
    private static String notReady(Context c) {
        if (Build.VERSION.SDK_INT < 30) return "this phone's Android is older than 11: use one of the setup programs";
        if (BlockAccessibilityService.instance == null) return "LockGuard's accessibility has to be switched on first";
        if (EmergencyUnlock.isActive(c)) return "the emergency unlock is on";
        if (RemoteControl.active() || PermissionGrant.busy()) return "LockGuard is busy with something else";
        try {
            if (!c.getSystemService(PowerManager.class).isInteractive() || c.getSystemService(KeyguardManager.class).isKeyguardLocked())
                return "the phone has to be unlocked with its screen on";
        } catch (Exception ignored) {
        }
        return onWifi(c) ? null : "the phone has to be on Wi-Fi";
    }

    private static boolean onWifi(Context c) {
        try {
            ConnectivityManager cm = c.getSystemService(ConnectivityManager.class);
            for (Network n : cm.getAllNetworks()) {
                NetworkCapabilities k = cm.getNetworkCapabilities(n);
                if (k != null && k.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) && !k.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) return true;
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    /** Starts it (once at a time). Returns one line for the dashboard. asked = from the dashboard's "Fix now". */
    static synchronized String start(Context ctx, boolean asked) {
        final Context c = ctx.getApplicationContext();
        if (has(c)) return "LockGuard already holds the special right";
        if (running) return "LockGuard is giving itself the special right now";
        if (!Agent.isOwner(c)) return "LockGuard is not the phone's manager";
        String no = notReady(c);
        if (no != null) return "The special right was not given: " + no;
        running = true;
        until = System.currentTimeMillis() + MAX_MS;
        Agent.prefs(c).edit().putLong("selfRightsAt", System.currentTimeMillis())
                .putInt("selfRightsTries", asked ? 0 : Agent.prefs(c).getInt("selfRightsTries", 0) + 1).apply();
        new Thread(() -> work(c), "self-rights").start();
        return "LockGuard is giving itself the special right (about half a minute)";
    }

    private static void work(Context c) {
        String problem;
        boolean devWas = flag(c, Settings.Global.DEVELOPMENT_SETTINGS_ENABLED), wifiWas = flag(c, "adb_wifi_enabled");
        try {
            Say.it(c, "LockGuard is finishing its setup. Please don't touch the phone for half a minute.", true);
            try {
                Agent.dpm(c).clearUserRestriction(Agent.admin(c), "no_debugging_features");
            } catch (Exception ignored) {
            }
            seeAll(true);
            if (!flag(c, Settings.Global.DEVELOPMENT_SETTINGS_ENABLED)) showDeveloperOptions(c);
            pairAndGrant(c);
            problem = has(c) ? null : "Android did not take " + String.join(", ", missing(c)).replace("android.permission.", "");
        } catch (Exception e) {
            problem = e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
            Log.w(TAG, "stopped: " + e);
        }
        // Everything back to how it was, whatever happened.
        if (holds(c, PERM)) {
            put(c, "adb_wifi_enabled", wifiWas);
            put(c, Settings.Global.DEVELOPMENT_SETTINGS_ENABLED, devWas);
        } else if (!wifiWas) {
            try {
                Agent.dpm(c).setGlobalSetting(Agent.admin(c), "adb_wifi_enabled", "0");
            } catch (Exception e) {
                Log.w(TAG, "wireless debugging could not be switched off here: " + e);
            }
        }
        AdbSelf.forget(c);
        BlockAccessibilityService s = BlockAccessibilityService.instance;
        if (s != null) s.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_HOME);
        seeAll(false);
        running = false;
        Agent.addEvent(c, "restriction", problem == null
                ? "LockGuard gave itself the special right: it now keeps its own accessibility switched on"
                : "LockGuard could not give itself the special right: " + problem);
        if (problem == null) Say.it(c, "LockGuard's setup is finished.", false);
        PolicyApplier.applyStored(c); // the debugging block (if set) goes back on
    }

    // ---------------- the screens ----------------

    /** Developer options are hidden on a new phone: About phone > (Software information >) Build number, tapped seven times. */
    private static void showDeveloperOptions(Context c) throws Exception {
        String build = words(c, "build_number", "Build number");
        open(c, new Intent(Settings.ACTION_DEVICE_INFO_SETTINGS));
        int scrolls = 0;
        boolean inner = false;
        while (!flag(c, Settings.Global.DEVELOPMENT_SETTINGS_ENABLED)) {
            tick(700);
            AccessibilityNodeInfo ok = lockScreenAsked(c) ? null : button(build);
            if (ok != null) { // Samsung asks "Allow development settings?"
                click(ok);
                continue;
            }
            AccessibilityNodeInfo row = exact(build);
            if (row != null) {
                for (int i = 0; i < 7 && !flag(c, Settings.Global.DEVELOPMENT_SETTINGS_ENABLED) && button(build) == null; i++) {
                    click(row);
                    Thread.sleep(180);
                }
                Thread.sleep(700);
                continue;
            }
            AccessibilityNodeInfo sw = inner ? null : exact("Software information", "Software info", "Android version", "Version");
            if (sw != null && !"Android version".contentEquals(sw.getText()) && click(sw)) {
                inner = true;
                scrolls = 0;
                Thread.sleep(700);
                continue;
            }
            if (!lockScreenAsked(c) && (++scrolls > 12 || !scroll())) if (scrolls > 12) throw new Exception("the build number was not found in Settings");
        }
    }

    private static void pairAndGrant(Context c) throws Exception {
        String wireless = words(c, "adb_wireless_settings", "Wireless debugging");
        String pair = words(c, "adb_pair_method_code_title", "Pair device with pairing code");
        Intent dev = new Intent(Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS);
        Bundle args = new Bundle();
        args.putString(":settings:fragment_args_key", "toggle_adb_wireless"); // Settings scrolls to this row by itself
        dev.putExtra(":settings:fragment_args_key", "toggle_adb_wireless").putExtra(":settings:show_fragment_args", args);
        open(c, dev);
        int port = 0, pairPort = 0, scrolls = 0;
        String code = null;
        while (code == null) {
            tick(700);
            if (lockScreenAsked(c)) continue;
            // The pairing window: the 6 digits, and the address it listens on.
            for (AccessibilityNodeInfo n : texts()) if (CODE.matcher(n.getText().toString().trim()).matches()) code = n.getText().toString().trim();
            if (code != null) {
                for (AccessibilityNodeInfo n : texts()) {
                    int p = portIn(n);
                    if (p > 0 && p != port) pairPort = p; // the page behind it shows the other port
                }
                if (pairPort == 0) code = null; // still drawing
                continue;
            }
            // "Allow wireless debugging on this network?"
            AccessibilityNodeInfo allow = systemAllow();
            if (allow != null) {
                click(allow);
                continue;
            }
            AccessibilityNodeInfo pairRow = exact(pair);
            if (pairRow != null) {
                for (AccessibilityNodeInfo n : texts()) if (portIn(n) > 0) port = portIn(n);
                if (port > 0) click(pairRow);
                continue;
            }
            AccessibilityNodeInfo row = exact(wireless);
            if (row != null) {
                List<AccessibilityNodeInfo> sw = switches();
                // Its own page while it is off: one switch. The list of Developer options has many: open the row there.
                if (sw.size() == 1) {
                    if (!flag(c, "adb_wifi_enabled")) click(sw.get(0));
                } else {
                    click(row);
                }
                Thread.sleep(600);
                continue;
            }
            if (++scrolls > 25) throw new Exception("Wireless debugging was not found in Settings");
            if (scrolls > 3) scroll();
        }
        Log.i(TAG, "pairing");
        AdbSelf.grant(c, pairPort, code, port);
        for (int i = 0; i < 10 && !has(c); i++) Thread.sleep(300);
    }

    /** Waits, and ends it when the time is up, the screen went off or the service stopped. */
    private static void tick(long ms) throws Exception {
        Thread.sleep(ms);
        BlockAccessibilityService s = BlockAccessibilityService.instance;
        if (s == null) throw new Exception("accessibility was switched off");
        if (System.currentTimeMillis() > until) throw new Exception("it took too long");
        if (!s.getSystemService(PowerManager.class).isInteractive()) throw new Exception("the screen went off");
    }

    private static void open(Context c, Intent i) throws Exception {
        try {
            c.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK | Intent.FLAG_ACTIVITY_NO_HISTORY));
        } catch (Exception e) {
            throw new Exception("this phone has no such screen in Settings");
        }
        Thread.sleep(1200);
    }

    /** Settings' own words in the phone's language, else the English ones. */
    private static String words(Context c, String name, String english) {
        try {
            Resources r = c.getPackageManager().getResourcesForApplication("com.android.settings");
            int id = r.getIdentifier(name, "string", "com.android.settings");
            if (id != 0 && !r.getString(id).trim().isEmpty()) return r.getString(id).trim();
        } catch (Exception ignored) {
        }
        return english;
    }

    private static List<AccessibilityNodeInfo> roots() {
        List<AccessibilityNodeInfo> out = new ArrayList<>();
        BlockAccessibilityService s = BlockAccessibilityService.instance;
        if (s == null) return out;
        if (Build.VERSION.SDK_INT >= 34) s.clearCache();
        for (AccessibilityWindowInfo w : s.getWindows()) {
            AccessibilityNodeInfo r = w.getRoot();
            CharSequence p = r == null ? null : r.getPackageName();
            if (p != null && ("com.android.settings".contentEquals(p) || "com.android.systemui".contentEquals(p))) out.add(r);
        }
        return out;
    }

    private static void collect(AccessibilityNodeInfo n, List<AccessibilityNodeInfo> out, int depth) {
        if (n == null || depth > 40) return;
        if (Build.VERSION.SDK_INT < 34) n.refresh();
        out.add(n);
        for (int i = 0; i < n.getChildCount(); i++) collect(n.getChild(i), out, depth + 1);
    }

    private static List<AccessibilityNodeInfo> nodes(String pkg) {
        List<AccessibilityNodeInfo> out = new ArrayList<>();
        for (AccessibilityNodeInfo r : roots()) if (pkg.contentEquals(r.getPackageName())) collect(r, out, 0);
        return out;
    }

    /** Everything written on the Settings screens showing now. */
    private static List<AccessibilityNodeInfo> texts() {
        List<AccessibilityNodeInfo> out = new ArrayList<>();
        for (AccessibilityNodeInfo n : nodes("com.android.settings")) if (n.getText() != null && n.isVisibleToUser()) out.add(n);
        return out;
    }

    private static AccessibilityNodeInfo exact(String... wanted) {
        List<AccessibilityNodeInfo> all = texts();
        for (String w : wanted) for (AccessibilityNodeInfo n : all) {
            // A page's own title has the same words as its row: only something that can be tapped counts.
            if (w.equalsIgnoreCase(n.getText().toString().trim()) && clickable(n) != null) return n;
        }
        return null;
    }

    /** The OK of the question over the page with the build number. Never a button of any other page. */
    private static AccessibilityNodeInfo button(String build) {
        for (AccessibilityNodeInfo n : nodes("com.android.settings"))
            if ("android:id/button1".equals(n.getViewIdResourceName()) && n.isVisibleToUser() && n.getText() != null) return n;
        return null;
    }

    /** "Allow" on Android's own wireless debugging question, recognised by its "Always allow on this network" box. */
    private static AccessibilityNodeInfo systemAllow() {
        AccessibilityNodeInfo ok = null;
        boolean question = false;
        for (AccessibilityNodeInfo n : nodes("com.android.systemui")) {
            String id = n.getViewIdResourceName();
            if (id == null) continue;
            if (id.endsWith(":id/alwaysUse")) question = true;
            if (id.equals("android:id/button1")) ok = n;
        }
        return question ? ok : null;
    }

    private static List<AccessibilityNodeInfo> switches() {
        List<AccessibilityNodeInfo> out = new ArrayList<>();
        for (AccessibilityNodeInfo n : nodes("com.android.settings")) {
            String cls = String.valueOf(n.getClassName());
            if (n.isVisibleToUser() && (n.isCheckable() || cls.endsWith("Switch") || cls.endsWith("SwitchCompat"))) out.add(n);
        }
        return out;
    }

    private static int portIn(AccessibilityNodeInfo n) {
        Matcher m = PORT.matcher(n.getText().toString().trim());
        return m.matches() ? Integer.parseInt(m.group(1)) : 0;
    }

    /** The phone wants its own screen lock first: only the person can type that, so just wait. */
    private static boolean lockScreenAsked(Context c) {
        for (AccessibilityNodeInfo n : nodes("com.android.settings")) if (n.isPassword() || String.valueOf(n.getViewIdResourceName()).endsWith(":id/lockPattern")) return true;
        return false;
    }

    private static AccessibilityNodeInfo clickable(AccessibilityNodeInfo n) {
        AccessibilityNodeInfo t = n;
        while (t != null && !t.isClickable()) t = t.getParent();
        return t;
    }

    private static boolean click(AccessibilityNodeInfo n) {
        AccessibilityNodeInfo t = clickable(n);
        return t != null && t.performAction(AccessibilityNodeInfo.ACTION_CLICK);
    }

    /** One step down the list: the scroll command, or a finger where the phone ignores that. */
    private static boolean scroll() {
        BlockAccessibilityService s = BlockAccessibilityService.instance;
        if (s == null) return false;
        android.util.DisplayMetrics dm = s.getResources().getDisplayMetrics();
        android.graphics.Path p = new android.graphics.Path();
        p.moveTo(dm.widthPixels / 2f, dm.heightPixels * 0.75f);
        p.lineTo(dm.widthPixels / 2f, dm.heightPixels * 0.35f);
        return s.dispatchGesture(new android.accessibilityservice.GestureDescription.Builder()
                .addStroke(new android.accessibilityservice.GestureDescription.StrokeDescription(p, 0, 400)).build(), null, null);
    }

    private static void seeAll(boolean on) {
        BlockAccessibilityService s = BlockAccessibilityService.instance;
        if (s == null || (!on && Blackout.on())) return;
        try {
            AccessibilityServiceInfo info = s.getServiceInfo();
            if (on) info.flags |= AccessibilityServiceInfo.FLAG_RETRIEVE_INTERACTIVE_WINDOWS;
            else if (!Floating.wanted()) info.flags &= ~AccessibilityServiceInfo.FLAG_RETRIEVE_INTERACTIVE_WINDOWS;
            s.setServiceInfo(info);
        } catch (Exception ignored) {
        }
    }

    private static boolean flag(Context c, String name) {
        return Settings.Global.getInt(c.getContentResolver(), name, 0) == 1;
    }

    private static void put(Context c, String name, boolean on) {
        try {
            Settings.Global.putInt(c.getContentResolver(), name, on ? 1 : 0);
        } catch (Exception e) {
            Log.w(TAG, name + ": " + e);
        }
    }
}
