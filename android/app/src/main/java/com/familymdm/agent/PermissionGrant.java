package com.familymdm.agent;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.AccessibilityServiceInfo;
import android.app.AppOpsManager;
import android.app.KeyguardManager;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.PermissionInfo;
import android.content.pm.ResolveInfo;
import android.content.pm.ServiceInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.UserManager;
import android.provider.Settings;
import android.view.accessibility.AccessibilityManager;
import android.view.accessibility.AccessibilityNodeInfo;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * "Give it every permission": what the device owner can do for an app (the agent itself, an app installed from the
 * dashboard, or any app the parent names), with no question to the person holding the phone.
 *  1. Every runtime permission it asks for (camera, microphone, location, contacts, call log, SMS, notifications...) is
 *     granted AND locked, so it cannot be taken back in Settings (DevicePolicyManager.setPermissionGrantState).
 *  2. Its accessibility services, notification access and Do Not Disturb access are switched on (secure settings).
 *  3. Special access Android gives no manager a call for (draw over other apps, usage access, all files, install apps,
 *     change system settings, exact alarms, unrestricted battery): the agent opens that one switch for that one app
 *     and its own accessibility service turns it on, then goes back. This needs the screen on and unlocked: when the
 *     phone is locked it is done the next time it is unlocked.
 */
final class PermissionGrant {
    private PermissionGrant() {}

    /** Not a permission of Android's: LockGuard's own notification access, to clear two messages of the system away (QuietSystem). Never for another app. */
    private static final String NOTES = "lockguard.NOTES";

    /** {permission the app asks for, app-op, the screen with its one switch}. */
    private static final String[][] SPECIAL = {
            {"android.permission.SYSTEM_ALERT_WINDOW", "android:system_alert_window", Settings.ACTION_MANAGE_OVERLAY_PERMISSION, "draw over other apps"},
            {"android.permission.PACKAGE_USAGE_STATS", "android:get_usage_stats", Settings.ACTION_USAGE_ACCESS_SETTINGS, "usage access"},
            {"android.permission.MANAGE_EXTERNAL_STORAGE", "android:manage_external_storage", "android.settings.MANAGE_APP_ALL_FILES_ACCESS_PERMISSION", "all files"},
            {"android.permission.REQUEST_INSTALL_PACKAGES", "android:request_install_packages", Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, "install apps"},
            {"android.permission.WRITE_SETTINGS", "android:write_settings", Settings.ACTION_MANAGE_WRITE_SETTINGS, "change system settings"},
            {"android.permission.SCHEDULE_EXACT_ALARM", "android:schedule_exact_alarm", "android.settings.REQUEST_SCHEDULE_EXACT_ALARM", "alarms and reminders"},
            {"android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS", null, Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, "unrestricted battery"},
            {NOTES, null, "android.settings.NOTIFICATION_LISTENER_DETAIL_SETTINGS", "notification access"},
    };

    private static final ArrayDeque<String[]> todo = new ArrayDeque<>(); // {pkg, permission, action, label, "now" or "calm"}
    private static volatile String[] current;
    private static volatile long currentSince;
    private static long lastTapAt;
    private static final Handler main = new Handler(Looper.getMainLooper());

    /** True while the agent is working a settings switch: the phone's own blocks stay out of the way meanwhile. */
    static boolean busy() {
        return current != null && System.currentTimeMillis() - currentSince < 12_000;
    }

    /** Does everything it can for pkg; returns one line for the dashboard. withSpecial = also the switches in Settings. */
    static String grantAll(Context c, String pkg, boolean withSpecial) {
        return grantAll(c, pkg, withSpecial, true);
    }

    /** explicit = asked for from the dashboard; the agent's own hourly check (false) leaves a switch it failed on alone for a day. */
    static String grantAll(Context c, String pkg, boolean withSpecial, boolean explicit) {
        PackageManager pm = c.getPackageManager();
        DevicePolicyManager dpm = Agent.dpm(c);
        ComponentName admin = Agent.admin(c);
        PackageInfo info;
        try {
            info = pm.getPackageInfo(pkg, PackageManager.GET_PERMISSIONS);
        } catch (PackageManager.NameNotFoundException e) {
            return pkg + " is not on the phone";
        }
        if (!dpm.isDeviceOwnerApp(c.getPackageName())) return "The agent is not the phone's device owner, so it cannot give permissions";
        if (pkg.equals(c.getPackageName())) location(c, dpm, admin); // first, and in the right order
        String[] asked = info.requestedPermissions == null ? new String[0] : info.requestedPermissions;
        Set<String> askedSet = new LinkedHashSet<>(java.util.Arrays.asList(asked));
        int granted = 0, already = 0;
        List<String> refused = new ArrayList<>();
        // 1. Runtime permissions, granted and locked.
        for (String perm : asked) {
            PermissionInfo pi;
            try {
                pi = pm.getPermissionInfo(perm, 0);
            } catch (Exception e) {
                continue;
            }
            int base = Build.VERSION.SDK_INT >= 28 ? pi.getProtection() : (pi.protectionLevel & PermissionInfo.PROTECTION_MASK_BASE);
            if (base != PermissionInfo.PROTECTION_DANGEROUS) continue;
            if (pm.checkPermission(perm, pkg) == PackageManager.PERMISSION_GRANTED
                    && dpm.getPermissionGrantState(admin, pkg, perm) == DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED) {
                already++;
                continue;
            }
            // Call log / SMS / background location are "restricted": the installer of record (the agent, for apps it
            // installed) may let the app hold them first.
            if (Build.VERSION.SDK_INT >= 29) {
                try {
                    pm.addWhitelistedRestrictedPermission(pkg, perm, PackageManager.FLAG_PERMISSION_WHITELIST_INSTALLER);
                } catch (Exception ignored) {
                }
            }
            boolean ok = false;
            try {
                // Written down as given, but it is not (see location()): Android does nothing when asked for the same again, so clear it first.
                if (dpm.getPermissionGrantState(admin, pkg, perm) == DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED)
                    dpm.setPermissionGrantState(admin, pkg, perm, DevicePolicyManager.PERMISSION_GRANT_STATE_DEFAULT);
                ok = dpm.setPermissionGrantState(admin, pkg, perm, DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED);
            } catch (Exception ignored) {
            }
            if (ok && pm.checkPermission(perm, pkg) == PackageManager.PERMISSION_GRANTED) granted++;
            else refused.add(perm.substring(perm.lastIndexOf('.') + 1));
        }
        StringBuilder out = new StringBuilder();
        out.append(label(c, pkg)).append(": ").append(granted).append(" permission").append(granted == 1 ? "" : "s").append(" given");
        if (already > 0) out.append(", ").append(already).append(" already had");
        if (!refused.isEmpty()) out.append("; Android refused ").append(String.join(", ", refused));
        // 2. Accessibility, notification access, Do Not Disturb access.
        if (!pkg.equals(c.getPackageName())) {
            int a11y = enableAccessibility(c, pkg);
            if (a11y > 0) out.append("; accessibility on");
            if (enableListeners(c, pkg)) out.append("; notification access on");
            if (askedSet.contains("android.permission.ACCESS_NOTIFICATION_POLICY") && addToSecureList(c, "enabled_notification_policy_access_packages", pkg)) out.append("; Do Not Disturb access on");
        }
        // 3. The switches in Settings.
        List<String> queued = new ArrayList<>();
        if (withSpecial) {
            for (String[] s : SPECIAL) {
                if (NOTES.equals(s[0]) ? !pkg.equals(c.getPackageName()) || Build.VERSION.SDK_INT < 30 || !QuietSystem.wanted(c) || hasSpecial(c, pkg, s) : !askedSet.contains(s[0]) || hasSpecial(c, pkg, s)) continue;
                // Its own: the phone's manager installs without that switch, so Settings is not opened for it.
                if (s[0].endsWith("REQUEST_INSTALL_PACKAGES") && pkg.equals(c.getPackageName())) continue;
                if (!explicit && System.currentTimeMillis() - Agent.prefs(c).getLong("specialFail:" + pkg + ":" + s[0], 0) < 86400_000L) continue;
                if (s[0].endsWith("REQUEST_INSTALL_PACKAGES") && blockedByPolicy(c)) {
                    out.append("; \"install apps\" stays off (your Block installing apps setting)");
                    continue;
                }
                synchronized (todo) {
                    // Not twice: a second request for the same switch while one is queued or being worked is dropped.
                    boolean dup = current != null && pkg.equals(current[0]) && s[0].equals(current[1]);
                    for (String[] q : todo) if (pkg.equals(q[0]) && s[0].equals(q[1])) dup = true;
                    if (!dup) todo.add(new String[]{pkg, s[0], s[2], s[3], explicit || s[0].endsWith("PACKAGE_USAGE_STATS") ? "now" : "calm"});
                }
                queued.add(s[3]);
            }
            if (!queued.isEmpty()) {
                out.append("; the phone switches on by itself: ").append(String.join(", ", queued));
                kick(c);
            } else {
                kick(c); // already queued (or being worked): make sure it is moving
            }
        }
        boolean self = pkg.equals(c.getPackageName());
        if (!self || granted > 0 || !queued.isEmpty()) Agent.addEvent(c, "app", "Gave permissions: " + out); // the agent's own 6-hourly check stays quiet
        return out.toString();
    }

    /** Does this app have "Install unknown apps" switched on? */
    static boolean hasInstallSwitch(Context c, String pkg) {
        for (String[] s : SPECIAL) if (s[0].endsWith("REQUEST_INSTALL_PACKAGES")) return hasSpecial(c, pkg, s);
        return false;
    }

    /**
     * Only the "Install unknown apps" switch of one app (for an app allowed to update itself, see SelfUpdates); no other
     * permission is touched. The caller lifts "unknown sources" first, or Settings shows that switch greyed out.
     */
    static void grantInstallSwitch(Context c, String pkg) {
        for (String[] s : SPECIAL) {
            if (!s[0].endsWith("REQUEST_INSTALL_PACKAGES") || hasSpecial(c, pkg, s)) continue;
            synchronized (todo) {
                boolean dup = current != null && pkg.equals(current[0]) && s[0].equals(current[1]);
                for (String[] q : todo) if (pkg.equals(q[0]) && s[0].equals(q[1])) dup = true;
                if (!dup) todo.add(new String[]{pkg, s[0], s[2], s[3], "calm"});
            }
            kick(c);
        }
    }

    private static String label(Context c, String pkg) {
        try {
            PackageManager pm = c.getPackageManager();
            return String.valueOf(pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)));
        } catch (Exception e) {
            return pkg;
        }
    }

    private static boolean blockedByPolicy(Context c) {
        try {
            UserManager um = c.getSystemService(UserManager.class);
            return um.hasUserRestriction(UserManager.DISALLOW_INSTALL_UNKNOWN_SOURCES)
                    || (Build.VERSION.SDK_INT >= 29 && um.hasUserRestriction(UserManager.DISALLOW_INSTALL_UNKNOWN_SOURCES_GLOBALLY));
        } catch (Exception e) {
            return false;
        }
    }

    static boolean hasSpecial(Context c, String pkg, String[] s) {
        if (NOTES.equals(s[0])) return QuietSystem.on(c);
        try {
            if (s[1] == null) return c.getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(pkg);
            int uid = c.getPackageManager().getApplicationInfo(pkg, 0).uid;
            AppOpsManager ops = c.getSystemService(AppOpsManager.class);
            int mode = Build.VERSION.SDK_INT >= 29 ? ops.unsafeCheckOpNoThrow(s[1], uid, pkg) : ops.checkOpNoThrow(s[1], uid, pkg);
            if (mode == AppOpsManager.MODE_ALLOWED) return true;
            // "Default" for alarms means Android decides by itself (allowed before Android 14): not worth a trip to Settings.
            return mode == AppOpsManager.MODE_DEFAULT && s[1].equals("android:schedule_exact_alarm");
        } catch (Exception e) {
            return true; // this Android has no such switch
        }
    }

    /** Switches on the app's accessibility services; also lets them through the accessibility lock. Returns how many. */
    private static int enableAccessibility(Context c, String pkg) {
        int n = 0;
        try {
            AccessibilityManager am = c.getSystemService(AccessibilityManager.class);
            for (AccessibilityServiceInfo s : am.getInstalledAccessibilityServiceList()) {
                ServiceInfo si = s.getResolveInfo().serviceInfo;
                if (!pkg.equals(si.packageName)) continue;
                if (addToSecureList(c, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES, new ComponentName(si.packageName, si.name).flattenToString())) n++;
                else n++; // already on
            }
            if (n > 0) {
                Settings.Secure.putInt(c.getContentResolver(), Settings.Secure.ACCESSIBILITY_ENABLED, 1);
                Set<String> allowed = Agent.getSet(c, "a11yGranted");
                allowed.add(pkg);
                Agent.putSet(c, "a11yGranted", allowed);
                PolicyApplier.applyStored(c); // the accessibility lock (if on) now lets this app's service run
            }
        } catch (Exception ignored) {
        }
        return n;
    }

    private static boolean enableListeners(Context c, String pkg) {
        boolean any = false;
        try {
            List<ResolveInfo> l = c.getPackageManager().queryIntentServices(
                    new Intent("android.service.notification.NotificationListenerService").setPackage(pkg), 0);
            for (ResolveInfo r : l) {
                ServiceInfo si = r.serviceInfo;
                if (!"android.permission.BIND_NOTIFICATION_LISTENER_SERVICE".equals(si.permission)) continue;
                addToSecureList(c, "enabled_notification_listeners", new ComponentName(si.packageName, si.name).flattenToString());
                any = true;
            }
        } catch (Exception ignored) {
        }
        return any;
    }

    /** The agent's own Do Not Disturb access (to keep the ringer on when "never silent" is set and Do Not Disturb is on). */
    static void allowDndAccess(Context c) {
        addToSecureList(c, "enabled_notification_policy_access_packages", c.getPackageName());
    }

    /** Adds one entry to a ':'-separated secure setting. True when it was added (false: already there, or refused). */
    private static boolean addToSecureList(Context c, String key, String entry) {
        try {
            String cur = Settings.Secure.getString(c.getContentResolver(), key);
            if (cur != null) {
                for (String e : cur.split(":")) {
                    if (e.equals(entry) || ComponentName.unflattenFromString(e) != null && entry.equals(ComponentName.unflattenFromString(e).flattenToString())) return false;
                }
            }
            String next = cur == null || cur.isEmpty() ? entry : cur + ":" + entry;
            return Settings.Secure.putString(c.getContentResolver(), key, next);
        } catch (Exception e) {
            return false;
        }
    }

    // ---------- the switches in Settings, worked by the accessibility service ----------

    /** Starts the next switch if the phone is ready (screen on, unlocked, accessibility on). Cheap to call often. */
    private static volatile boolean retryPosted;

    static void kick(Context c) {
        if (busy()) return;
        synchronized (todo) {
            if (todo.isEmpty()) {
                current = null;
                return;
            }
        }
        boolean calm;
        synchronized (todo) {
            calm = !todo.isEmpty() && "calm".equals(todo.peek()[4]);
        }
        if (BlockAccessibilityService.instance == null) { android.util.Log.i("PermissionGrant", "waiting: accessibility not running"); return; }
        try {
            if (!c.getSystemService(PowerManager.class).isInteractive() || c.getSystemService(KeyguardManager.class).isKeyguardLocked() || calm && inUse(c)) {
                android.util.Log.i("PermissionGrant", "waiting: screen off, locked or in use");
                // Look again in 5 seconds: the phone may be unlocked without any new screen opening.
                if (!retryPosted) {
                    retryPosted = true;
                    final Context app = c.getApplicationContext();
                    main.postDelayed(() -> { retryPosted = false; kick(app); }, 5000);
                }
                return;
            }
        } catch (Exception e) {
            return;
        }
        final Context app = c.getApplicationContext();
        main.post(() -> next(app));
    }

    /** May LockGuard open a system question by itself now: it can answer it, the phone is unlocked, and nobody is in an app. */
    static boolean quiet(Context c) {
        try {
            return BlockAccessibilityService.instance != null && !busy() && c.getSystemService(PowerManager.class).isInteractive()
                    && !c.getSystemService(KeyguardManager.class).isKeyguardLocked() && !inUse(c);
        } catch (Exception e) {
            return false;
        }
    }

    /** Is somebody in an app right now? What LockGuard wants by itself waits for the home screen (Settings opened over Instagram, 2026-12-29). */
    private static boolean inUse(Context c) {
        BlockAccessibilityService s = BlockAccessibilityService.instance;
        String front = s == null ? "" : s.frontApp();
        return !front.isEmpty() && !front.equals(c.getPackageName()) && !front.equals("com.android.settings") && !s.atHome();
    }

    private static void next(Context c) {
        String[] j;
        synchronized (todo) {
            j = todo.poll();
        }
        if (j == null) {
            current = null;
            return;
        }
        if (hasSpecial(c, j[0], find(j[1]))) {
            next(c);
            return;
        }
        current = j;
        currentSince = System.currentTimeMillis();
        // LockGuard's own switches are greyed out in Settings (it marks itself "not user-controllable", so nobody can
        // switch them off): for its own repair that is lifted for these few seconds, and put back in done().
        final boolean own = j[0].equals(c.getPackageName());
        if (own) setOwnControlLocked(c, false);
        // "Install unknown apps" for an app allowed to update itself (SelfUpdates): the switch is greyed out ("Disabled by
        // admin") while unknown sources is blocked, so the block is lifted now, as the page opens, for one minute.
        final boolean unknownLift = j[1].endsWith("REQUEST_INSTALL_PACKAGES") && SelfUpdates.allowed(c).contains(j[0]);
        final String[] mine = j;
        // Its own: Settings is opened a moment after the lock is lifted, or it may still draw the switch greyed out.
        Runnable open = () -> {
            if (current != mine) return;
            try {
                // Usage access: the list, then this app's row. Samsung sends the per-app shortcut to App info, whose one switch
                // ("remove permissions if unused") is the wrong one.
                Intent i = (NOTES.equals(mine[1]) ? new Intent(mine[2]).putExtra("android.provider.extra.NOTIFICATION_LISTENER_COMPONENT_NAME", QuietSystem.name(c).flattenToString())
                        : Settings.ACTION_USAGE_ACCESS_SETTINGS.equals(mine[2]) ? new Intent(mine[2]) : new Intent(mine[2], Uri.parse("package:" + mine[0]))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_HISTORY | Intent.FLAG_ACTIVITY_CLEAR_TASK); // a fresh Settings window: an old one (another page, a search typed in it) hid the switch
                c.startActivity(i);
            } catch (Exception e) {
                done(c, false, "this phone has no screen for it");
                return;
            }
            // Look again every second: Settings may draw the page (or un-grey the switch) without telling the service.
            for (int k = 1; k <= 8; k++) {
                main.postDelayed(() -> {
                    BlockAccessibilityService s = BlockAccessibilityService.instance;
                    if (current != mine || s == null) return;
                    AccessibilityNodeInfo r = settingsRoot(s);
                    if (r != null && r.getPackageName() != null) onScreen(s, r.getPackageName().toString());
                }, k * 1000L);
            }
            main.postDelayed(() -> {
                if (current == mine) done(c, false, "the switch was not found");
            }, 9500);
        };
        if (unknownLift) {
            currentSince = System.currentTimeMillis() + 5000; // the policy pass below takes a moment: still "busy"
            new Thread(() -> {
                Agent.prefs(c).edit().putLong("selfUpdateWindowUntil", System.currentTimeMillis() + 60_000L).apply();
                PolicyApplier.applyStored(c);
                main.postDelayed(open, 600);
            }, "unknown-lift").start();
        } else {
            main.postDelayed(open, own ? 900 : 0);
        }
    }

    private static String[] find(String perm) {
        for (String[] s : SPECIAL) if (s[0].equals(perm)) return s;
        return SPECIAL[0];
    }

    /** Greys LockGuard's own controls out in Settings again (true), or lifts that for a moment (false). */
    static void setOwnControlLocked(Context c, boolean locked) {
        if (Build.VERSION.SDK_INT < 30) return;
        try {
            List<String> pkgs = new ArrayList<>();
            if (locked) pkgs.add(c.getPackageName());
            Agent.dpm(c).setUserControlDisabledPackages(Agent.admin(c), pkgs);
        } catch (Exception ignored) {
        }
    }

    private static void done(Context c, boolean ok, String why) {
        String[] j = current;
        stopSeeingAllWindows();
        if (j != null && j[0].equals(c.getPackageName())) setOwnControlLocked(c, true);
        android.util.Log.i("PermissionGrant", "done " + (j == null ? "-" : j[0] + " " + j[3]) + ": " + (ok ? "on" : why));
        current = null;
        if (j != null) {
            Agent.addEvent(c, "app", label(c, j[0]) + ": " + j[3] + (ok ? " switched on" : " still off (" + why + "); Remote control can do it by hand"));
            if (!ok) Agent.prefs(c).edit().putLong("specialFail:" + j[0] + ":" + j[1], System.currentTimeMillis()).apply();
            // "Unknown sources" lifted for this switch (see next()): blocked again at once.
            if (j[1].endsWith("REQUEST_INSTALL_PACKAGES") && System.currentTimeMillis() < Agent.prefs(c).getLong("selfUpdateWindowUntil", 0)) {
                Agent.prefs(c).edit().putLong("selfUpdateWindowUntil", 0).apply();
                new Thread(() -> PolicyApplier.applyStored(c), "unknown-back").start();
            }
            BlockAccessibilityService s = BlockAccessibilityService.instance;
            if (s != null) s.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK);
        }
        main.postDelayed(() -> kick(c), 700);
    }

    /** For the accessibility service, on every screen change: works the switch on the screen the agent opened. */
    static void onScreen(AccessibilityService s, String pkg) {
        final String[] j = current;
        if (j == null || pkg == null) return;
        if (!pkg.contains("settings") && !pkg.contains("permissioncontroller") && !pkg.contains("packageinstaller") && !pkg.equals("android")) return;
        long now = System.currentTimeMillis();
        if (now - lastTapAt < 800) return;
        Context c = s.getApplicationContext();
        if (hasSpecial(c, j[0], find(j[1]))) {
            done(c, true, "");
            return;
        }
        AccessibilityNodeInfo root = settingsRoot(s);
        if (root == null) return;
        try {
            if (j[1].endsWith("REQUEST_IGNORE_BATTERY_OPTIMIZATIONS")) {
                List<AccessibilityNodeInfo> buttons = root.findAccessibilityNodeInfosByText("Allow");
                for (AccessibilityNodeInfo b : buttons == null ? new ArrayList<AccessibilityNodeInfo>() : buttons) {
                    CharSequence t = b.getText();
                    if (t == null || !t.toString().trim().equalsIgnoreCase("allow")) continue;
                    if (clickUp(b)) {
                        lastTapAt = now;
                        main.postDelayed(() -> { if (current == j) done(c, hasSpecial(c, j[0], find(j[1])), "Android did not take it"); }, 900);
                    }
                    return;
                }
                return;
            }
            // The one-app screen has exactly one switch. A list of apps has many: then nothing is touched (it could be
            // the wrong app's switch).
            List<AccessibilityNodeInfo> switches = new ArrayList<>();
            collectSwitches(root, switches, 0);
            if (NOTES.equals(j[1])) { // the switch, then Android asks once more
                AccessibilityNodeInfo yes = switches.isEmpty() ? allowButton(root) : null, one = switches.size() == 1 ? switches.get(0) : null;
                boolean tapped = yes != null ? clickUp(yes) : one != null ? !one.isChecked() && one.isEnabled() && clickUp(one)
                        : switches.size() > 1 && openOwnRow(root, label(c, j[0])); // Samsung: the list of all apps, a switch in each row
                if (tapped) lastTapAt = now;
                return; // seen above (hasSpecial) once Android took it
            }
            // No switch yet on a page opened for this one app: it is still drawing. Wait (next() looks again every second)
            // instead of tapping the app's name, which is the page's title here and opens App info.
            android.util.Log.i("PermissionGrant", "on " + pkg + " (root " + root.getPackageName() + " " + root.getClassName() + "): " + switches.size() + " switch(es)"
                    + (switches.size() == 1 ? ", checked=" + switches.get(0).isChecked() + " enabled=" + switches.get(0).isEnabled() : ""));
            if (switches.isEmpty() && !Settings.ACTION_USAGE_ACCESS_SETTINGS.equals(j[2])) return;
            if (switches.size() != 1) {
                // A list of apps (Samsung opens the whole list instead of this app's own page): tap this app's row by
                // its name, which opens its own page with one switch; scroll down when it is not on the screen yet.
                if (openOwnRow(root, label(c, j[0]))) lastTapAt = now;
                return;
            }
            AccessibilityNodeInfo sw = switches.get(0);
            if (sw.isChecked() || !sw.isEnabled()) return;
            if (clickUp(sw)) {
                lastTapAt = now;
                main.postDelayed(() -> { if (current == j) done(c, hasSpecial(c, j[0], find(j[1])), "Android did not take it"); }, 1200);
            }
        } catch (Exception ignored) {
        }
    }

    /** The "Allow" of Android's question: the button that says so, or in another language the last one of the two. */
    private static AccessibilityNodeInfo allowButton(AccessibilityNodeInfo root) {
        List<AccessibilityNodeInfo> hits = root.findAccessibilityNodeInfosByText("Allow");
        for (AccessibilityNodeInfo b : hits == null ? new ArrayList<AccessibilityNodeInfo>() : hits) {
            if (b.getText() != null && b.getText().toString().trim().equalsIgnoreCase("allow") && b.isVisibleToUser()) return b;
        }
        List<AccessibilityNodeInfo> last = root.findAccessibilityNodeInfosByViewId("android:id/button1");
        return last == null || last.isEmpty() ? null : last.get(0);
    }

    private static int listTries;
    private static String[] listJob;

    /** In a list of apps: taps the row whose text is exactly this app's name, or scrolls on (at most 12 steps per job). */
    private static boolean openOwnRow(AccessibilityNodeInfo root, String appLabel) {
        if (listJob != current) {
            listJob = current;
            listTries = 0;
        }
        if (appLabel == null || appLabel.isEmpty() || ++listTries > 12) return false;
        // Something typed in the list's search box hides the app: clear it first.
        List<AccessibilityNodeInfo> clear = root.findAccessibilityNodeInfosByText("Clear search");
        for (AccessibilityNodeInfo x : clear == null ? new ArrayList<AccessibilityNodeInfo>() : clear) {
            if (x.isVisibleToUser() && clickUp(x)) return true;
        }
        List<AccessibilityNodeInfo> hits = root.findAccessibilityNodeInfosByText(appLabel);
        for (AccessibilityNodeInfo h : hits == null ? new ArrayList<AccessibilityNodeInfo>() : hits) {
            CharSequence t = h.getText();
            if (t == null || !t.toString().trim().equalsIgnoreCase(appLabel) || !h.isVisibleToUser()) continue;
            // Samsung's lists have a switch in every row: flip the one in this app's row (walk up to the row, find its switch).
            AccessibilityNodeInfo row = h;
            for (int up = 0; up < 4 && row != null; up++) {
                List<AccessibilityNodeInfo> sw = new ArrayList<>();
                collectSwitches(row, sw, 0);
                if (sw.size() == 1) {
                    AccessibilityNodeInfo s = sw.get(0);
                    android.util.Log.i("PermissionGrant", "list row switch for " + appLabel + ": checked=" + s.isChecked() + " enabled=" + s.isEnabled());
                    if (s.isChecked() || !s.isEnabled()) return false;
                    return clickUp(s);
                }
                if (sw.size() > 1) break; // reached the whole list
                row = row.getParent();
            }
            android.util.Log.i("PermissionGrant", "opening the row of " + appLabel);
            if (clickUp(h)) return true;
        }
        AccessibilityNodeInfo sc = findScrollable(root, 0);
        android.util.Log.i("PermissionGrant", appLabel + " not on screen; scrolling " + (sc != null));
        if (sc != null && sc.performAction(AccessibilityNodeInfo.ACTION_SCROLL_FORWARD)) return true;
        // Samsung's lists do not take the scroll command: swipe the list up with a finger instead.
        BlockAccessibilityService svc = BlockAccessibilityService.instance;
        if (svc == null) return false;
        android.util.DisplayMetrics dm = svc.getResources().getDisplayMetrics();
        android.graphics.Path p = new android.graphics.Path();
        p.moveTo(dm.widthPixels / 2f, dm.heightPixels * 0.78f);
        p.lineTo(dm.widthPixels / 2f, dm.heightPixels * 0.38f);
        try {
            return svc.dispatchGesture(new android.accessibilityservice.GestureDescription.Builder()
                    .addStroke(new android.accessibilityservice.GestureDescription.StrokeDescription(p, 0, 350)).build(), null, null);
        } catch (Exception e) {
            return false;
        }
    }

    private static AccessibilityNodeInfo findScrollable(AccessibilityNodeInfo n, int depth) {
        if (n == null || depth > 30) return null;
        if (n.isScrollable() && n.isVisibleToUser()) return n;
        for (int i = 0; i < n.getChildCount(); i++) {
            AccessibilityNodeInfo f = findScrollable(n.getChild(i), depth + 1);
            if (f != null) return f;
        }
        return null;
    }

    private static boolean settingsPkg(CharSequence p) {
        if (p == null) return false;
        String s = p.toString();
        return s.contains("settings") || s.contains("permissioncontroller") || s.contains("packageinstaller") || s.equals("android");
    }

    /**
     * The Settings page being worked. Android sometimes still calls the home screen the "active" window after LockGuard opened
     * Settings itself (seen on the Galaxy A16): then every window on the screen is looked at and the top Settings one is used.
     */
    private static AccessibilityNodeInfo settingsRoot(AccessibilityService s) {
        // Android keeps a copy of each page for the service, and on Samsung's Settings it can miss a row drawn a moment
        // later (the switch row, once "unknown sources" is lifted): read the page fresh every time.
        if (Build.VERSION.SDK_INT >= 34) {
            try {
                s.clearCache();
            } catch (Exception ignored) {
            }
        }
        AccessibilityNodeInfo r = s.getRootInActiveWindow();
        if (r != null && settingsPkg(r.getPackageName())) return r;
        try {
            if (!seeAllWindows) {
                android.accessibilityservice.AccessibilityServiceInfo info = s.getServiceInfo();
                info.flags |= android.accessibilityservice.AccessibilityServiceInfo.FLAG_RETRIEVE_INTERACTIVE_WINDOWS;
                s.setServiceInfo(info);
                seeAllWindows = true;
            }
            AccessibilityNodeInfo best = null;
            int bestLayer = Integer.MIN_VALUE;
            for (android.view.accessibility.AccessibilityWindowInfo w : s.getWindows()) {
                AccessibilityNodeInfo wr = w.getRoot();
                if (w.getType() != android.view.accessibility.AccessibilityWindowInfo.TYPE_APPLICATION) continue;
                if (wr != null && settingsPkg(wr.getPackageName()) && w.getLayer() > bestLayer) {
                    best = wr;
                    bestLayer = w.getLayer();
                }
            }
            if (best != null) return best;
        } catch (Exception ignored) {
        }
        return r;
    }

    private static boolean seeAllWindows;

    /** Back to the service's normal view once the switch is done (the black screen of remote control keeps its own). */
    private static void stopSeeingAllWindows() {
        if (!seeAllWindows || Blackout.on()) return;
        seeAllWindows = false;
        BlockAccessibilityService s = BlockAccessibilityService.instance;
        if (s == null) return;
        try {
            android.accessibilityservice.AccessibilityServiceInfo info = s.getServiceInfo();
            if (!Floating.wanted()) info.flags &= ~android.accessibilityservice.AccessibilityServiceInfo.FLAG_RETRIEVE_INTERACTIVE_WINDOWS;
            s.setServiceInfo(info);
        } catch (Exception ignored) {
        }
    }

    private static void collectSwitches(AccessibilityNodeInfo n, List<AccessibilityNodeInfo> out, int depth) {
        if (n == null || depth > 40 || out.size() > 3) return;
        if (Build.VERSION.SDK_INT < 34) n.refresh(); // older Android has no clearCache(): each piece is read again
        // Samsung's Settings switch may not report itself as checkable or visible to the service: its kind and name count too.
        CharSequence cls = n.getClassName();
        boolean looksLikeSwitch = "android:id/switch_widget".equals(n.getViewIdResourceName())
                || (cls != null && (cls.toString().endsWith(".Switch") || cls.toString().endsWith("SwitchCompat") || cls.toString().endsWith("SeslSwitch")));
        if ((n.isCheckable() && n.isVisibleToUser()) || looksLikeSwitch) out.add(n);
        for (int i = 0; i < n.getChildCount(); i++) collectSwitches(n.getChild(i), out, depth + 1);
    }

    private static boolean clickUp(AccessibilityNodeInfo n) {
        AccessibilityNodeInfo t = n;
        while (t != null && !t.isClickable()) t = t.getParent();
        return t != null && t.performAction(AccessibilityNodeInfo.ACTION_CLICK);
    }

    private static final String[] LOCATION = {"android.permission.ACCESS_COARSE_LOCATION", "android.permission.ACCESS_FINE_LOCATION", "android.permission.ACCESS_BACKGROUND_LOCATION"};

    private static boolean asksForLocation(Context c) {
        try {
            String[] asked = c.getPackageManager().getPackageInfo(c.getPackageName(), PackageManager.GET_PERMISSIONS).requestedPermissions;
            return asked != null && java.util.Arrays.asList(asked).contains(LOCATION[1]);
        } catch (Exception e) {
            return false;
        }
    }

    private static boolean locationOn(Context c) {
        for (String p : LOCATION) {
            if (Build.VERSION.SDK_INT < 29 && p.endsWith("BACKGROUND_LOCATION")) continue; // not a permission of its own yet
            if (c.checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) return false;
        }
        return true;
    }

    /**
     * LockGuard's own location permission; true when it came on now. What counts is whether the phone really gave it, not what is written down.
     * A new phone starts with the small "enroll" build, which does not ask for location. Granting it there made Android 16 write down "granted"
     * for a permission the app did not have, and after the update to the full build asking for the same again changed nothing (Galaxy A16).
     * So: not in the small build, and what was written down is cleared first. When it does not work: again after an hour.
     */
    static synchronized boolean location(Context c, DevicePolicyManager dpm, ComponentName admin) {
        if (locationOn(c) || !asksForLocation(c)) return false;
        android.content.SharedPreferences s = Agent.prefs(c);
        long now = System.currentTimeMillis(), last = s.getLong("locationTried", 0);
        if (last <= now && now - last < 3600_000L) return false;
        s.edit().putLong("locationTried", now).apply();
        for (int state : new int[]{DevicePolicyManager.PERMISSION_GRANT_STATE_DEFAULT, DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED}) {
            for (String p : LOCATION) {
                try {
                    if (state == DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED && Build.VERSION.SDK_INT >= 29)
                        c.getPackageManager().addWhitelistedRestrictedPermission(c.getPackageName(), p, PackageManager.FLAG_PERMISSION_WHITELIST_INSTALLER);
                } catch (Exception ignored) {
                }
                try {
                    dpm.setPermissionGrantState(admin, c.getPackageName(), p, state);
                } catch (Exception ignored) {
                }
            }
        }
        return locationOn(c);
    }
}
