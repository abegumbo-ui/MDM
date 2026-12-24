package com.familymdm.agent;

import android.app.ActivityOptions;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ResolveInfo;
import android.os.Build;
import android.provider.Settings;
import android.util.Log;

import java.util.LinkedHashSet;
import java.util.Set;

/**
 * LockGuard's accessibility service has to be on: it closes blocked screens, counts screen time and switches usage access on.
 * Found on the S25 (2026-12-07): it was off, nothing could switch it on, and the dashboard kept showing "Fix now" that could
 * never work.
 *
 * First LockGuard switches it on by itself (SelfSetup, when the setup program gave it the right to). When it cannot, and the
 * service stays off for a minute, the phone shows AccessGateActivity: one screen that asks for it and leads to the switch,
 * locked so the phone cannot be used for anything else until it is on (calls still work). It goes away by itself the moment
 * the service is on.
 *
 * Ways out without the switch: emergency unlock from the dashboard, and the administrator's master code on the phone, which
 * leaves the phone alone for an hour.
 */
final class AccessGate {
    private AccessGate() {}

    private static final String TAG = "AccessGate";
    private static final long GRACE_MS = 60_000;
    private static long offSince;

    /** True when the gate should be showing now. */
    static boolean needed(Context c) {
        if (!Agent.isOwner(c) || EmergencyUnlock.isActive(c)) return false;
        if (Agent.prefs(c).getString("token", null) == null && !Agent.standalone(c)) return false; // not set up yet
        if (Agent.prefs(c).getLong("accessGateOffUntil", 0) > System.currentTimeMillis()) return false; // master code
        if (Kiosk.active(c) || Actions.timedLockActive(c)) return false; // those hold the phone already
        if (!policyWants(c)) return false; // turned off from the dashboard
        return !Agent.accessibilityServiceOn(c);
    }

    /** The dashboard's "Ask for Accessibility full screen" switch (policy accessGate, on unless turned off). */
    private static boolean policyWants(Context c) {
        try {
            return new org.json.JSONObject(Agent.prefs(c).getString("policy", "{}")).optBoolean("accessGate", true);
        } catch (Exception e) {
            return true;
        }
    }

    /** Called every 30 s (FilterGuard's timer): tries to switch the service on, then shows the gate if still needed. */
    static void check(Context c) {
        SelfSetup.connect(c); // switched on, but Android never connected it
        if (Agent.accessibilityServiceOn(c)) {
            offSince = 0;
            return;
        }
        SelfSetup.tryEnableAccessibility(c);
        if (!needed(c)) {
            offSince = 0;
            return;
        }
        long now = System.currentTimeMillis();
        if (offSince == 0) offSince = now;
        if (now - offSince < GRACE_MS || AccessGateActivity.alive) return;
        Log.i(TAG, "accessibility is off and LockGuard cannot switch it on: asking on the phone");
        Agent.addEvent(c, "restriction", "LockGuard's accessibility is off: the phone asks for it and cannot be used until it is on");
        show(c);
    }

    /** The packages the phone may use while the gate shows: LockGuard, the screens that hold the switch, and the phone app. */
    static String[] allowed(Context c) {
        Set<String> s = new LinkedHashSet<>();
        s.add(c.getPackageName());
        s.add("com.android.settings");
        for (Intent i : new Intent[] {new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS), new Intent(Settings.ACTION_SETTINGS),
                new Intent(Intent.ACTION_DIAL), new Intent("android.settings.ACCESSIBILITY_DETAILS_SETTINGS")}) {
            try {
                for (ResolveInfo ri : c.getPackageManager().queryIntentActivities(i, 0)) {
                    if (ri.activityInfo != null) s.add(ri.activityInfo.packageName);
                }
            } catch (Exception ignored) {
            }
        }
        for (String p : new String[] {"com.samsung.accessibility", "com.samsung.android.incallui", "com.android.server.telecom"}) s.add(p);
        return s.toArray(new String[0]);
    }

    static void show(Context c) {
        try {
            DevicePolicyManager dpm = Agent.dpm(c);
            ComponentName admin = Agent.admin(c);
            dpm.setLockTaskPackages(admin, allowed(c));
            if (Build.VERSION.SDK_INT >= 28) dpm.setLockTaskFeatures(admin, DevicePolicyManager.LOCK_TASK_FEATURE_GLOBAL_ACTIONS);
            Intent i = new Intent(c, AccessGateActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            ActivityOptions opts = ActivityOptions.makeBasic();
            opts.setLockTaskEnabled(true);
            c.startActivity(i, opts.toBundle());
        } catch (Exception e) {
            Log.w(TAG, "could not show: " + e);
        }
    }

    /** Puts the phone's lock-task list back to what it was before the gate (home-screen mode or nothing). */
    static void release(Context c) {
        try {
            boolean kiosk = Kiosk.active(c);
            Agent.dpm(c).setLockTaskPackages(Agent.admin(c), kiosk ? Kiosk.lockTaskPackages(c) : new String[0]);
            if (!kiosk && Build.VERSION.SDK_INT >= 28) Agent.dpm(c).setLockTaskFeatures(Agent.admin(c), 0);
        } catch (Exception ignored) {
        }
    }
}
