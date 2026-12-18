package com.familymdm.agent;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;

import java.util.HashSet;
import java.util.Set;

/**
 * "Freeze apps if the filter stops" (dashboard: Internet -> Internet for apps; off by default). When the website filter should be
 * on but has been down for 20 seconds (stopped, revoked, crashed, another VPN took over), every one of the person's own apps is
 * frozen (suspended by Android, so it can't open) until the filter is back. Never system apps (calls, texts, Settings, the home
 * screen), never LockGuard, never the apps set to go online without the filter. The idea is from Offline MDM's "VPN lost:
 * suspending enforced apps": no filter, no apps.
 *
 * Checked every 5 seconds while the option is on (cheap: one boolean and a time), and straight away when the filter stops.
 */
final class VpnFreeze {
    private VpnFreeze() {}

    private static final long GRACE_MS = 20_000; // a normal restart of the filter (after an update) takes a few seconds
    private static final long EVERY_MS = 5_000;
    private static Handler handler;
    private static Context app;
    private static long downSince;

    private static final Runnable TICK = new Runnable() {
        @Override
        public void run() {
            try {
                check(app);
            } catch (Throwable ignored) {
            }
            if (on(app)) handler.postDelayed(this, EVERY_MS);
            else handler = null;
        }
    };

    static boolean on(Context c) {
        return c != null && Agent.prefs(c).getBoolean("freezeOnVpnDrop", false);
    }

    /** Called when the rules are applied and when the filter stops: starts the 5-second check if the option is on. */
    static synchronized void kick(Context c) {
        if (c == null) return;
        app = c.getApplicationContext();
        if (!on(app)) {
            thaw(app, "the option is off");
            return;
        }
        if (handler == null) {
            handler = new Handler(Looper.getMainLooper());
            handler.post(TICK);
        }
    }

    static void check(Context c) {
        if (c == null) return;
        boolean wantFilter = FilterGuard.wanted(c);
        if (!on(c) || !wantFilter || DnsFilterVpnService.filterRunning || EmergencyUnlock.isActive(c)) {
            downSince = 0;
            thaw(c, DnsFilterVpnService.filterRunning ? "the filter is back" : "nothing to guard");
            return;
        }
        long now = System.currentTimeMillis();
        if (downSince == 0) downSince = now;
        if (now - downSince < GRACE_MS) return;
        if (!Agent.getSet(c, "vpnFrozen").isEmpty()) return; // already frozen
        freeze(c);
    }

    private static void freeze(Context c) {
        try {
            android.app.admin.DevicePolicyManager dpm = Agent.dpm(c);
            if (!dpm.isDeviceOwnerApp(c.getPackageName())) return;
            android.content.pm.PackageManager pm = c.getPackageManager();
            Set<String> skip = new HashSet<>();
            for (String p : Agent.prefs(c).getString("filterSkipApps", "").split(",")) if (!p.isEmpty()) skip.add(p);
            Set<String> out = new HashSet<>();
            android.content.Intent main = new android.content.Intent(android.content.Intent.ACTION_MAIN).addCategory(android.content.Intent.CATEGORY_LAUNCHER);
            for (android.content.pm.ResolveInfo ri : pm.queryIntentActivities(main, 0)) {
                String p = ri.activityInfo.packageName;
                if (p.equals(c.getPackageName()) || skip.contains(p)) continue;
                if ((ri.activityInfo.applicationInfo.flags & android.content.pm.ApplicationInfo.FLAG_SYSTEM) != 0) continue;
                out.add(p);
            }
            out.removeAll(Agent.getSet(c, "heldSuspend")); // already frozen for their own reason; left as they are
            if (out.isEmpty()) return;
            Set<String> failed = new HashSet<>();
            for (String f : dpm.setPackagesSuspended(Agent.admin(c), out.toArray(new String[0]), true)) failed.add(f);
            out.removeAll(failed);
            Agent.putSet(c, "vpnFrozen", out);
            Agent.addEvent(c, "warning", "The website filter stopped, so " + out.size() + " apps were frozen until it's back (Freeze apps if the filter stops)");
            FilterGuard.ensure(c); // and try to bring it back right away
        } catch (Exception ignored) {
        }
    }

    static void thaw(Context c, String why) {
        try {
            Set<String> frozen = Agent.getSet(c, "vpnFrozen");
            if (frozen.isEmpty()) return;
            frozen.removeAll(Agent.getSet(c, "heldSuspend")); // those stay frozen ("looks broken")
            if (!frozen.isEmpty()) Agent.dpm(c).setPackagesSuspended(Agent.admin(c), frozen.toArray(new String[0]), false);
            Agent.putSet(c, "vpnFrozen", new HashSet<>());
            Agent.addEvent(c, "local", "Apps unfrozen: " + why);
        } catch (Exception ignored) {
        }
    }

    static boolean frozen(Context c, String pkg) {
        return Agent.getSet(c, "vpnFrozen").contains(pkg);
    }
}
