package com.familymdm.agent;

import android.content.Context;
import android.content.Intent;
import android.net.VpnService;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

/**
 * Keeps the website filter running. Found on the S25 (2026-12-06): right after LockGuard updated itself, Android restarted the
 * always-on filter and then, finishing the update, stopped it again; nothing started it after that, and the phone stayed
 * unfiltered (no tunnel at all) until someone noticed. The filter used to be started only when it was first switched on;
 * from then on Android's always-on setting was trusted to keep it up, and that is not enough.
 *
 * Now: a few seconds after this app starts (after an update or a restart) and every 30 seconds after that, if the filter
 * should be on and is not running, it is started again and the event goes to the dashboard. Started by AgentService, which
 * runs all the time.
 */
final class FilterGuard {
    private FilterGuard() {}

    private static final String TAG = "FilterGuard";
    private static final long EVERY_MS = 30_000;
    private static Handler handler;
    private static Context app;

    private static final Runnable CHECK = new Runnable() {
        @Override
        public void run() {
            try {
                ensure(app);
            } catch (Throwable t) {
                Log.w(TAG, "check failed: " + t);
            }
            try {
                ensureAgent(app);
            } catch (Throwable t) {
                Log.w(TAG, "check-in check failed: " + t);
            }
            try {
                AccessGate.check(app); Requests.checkAppsUntil(app); Plans.check(app); SelfRights.maybe(app); // LockGuard's accessibility must be on too (switched on, or asked for on the phone)
            } catch (Throwable t) {
                Log.w(TAG, "accessibility check failed: " + t);
            }
            try {
                PolicyApplier.setupHold(app);
                if (Agent.prefs(app).getBoolean("reapplySoon", false)) { // setup is over: the locks that waited go on now
                    Agent.prefs(app).edit().putBoolean("reapplySoon", false).apply();
                    final Context a = app;
                    new Thread(() -> PolicyApplier.applyStored(a), "after-setup").start();
                }
            } catch (Throwable t) {
                Log.w(TAG, "after-setup check failed: " + t);
            }
            handler.postDelayed(this, EVERY_MS);
        }
    };

    /** Starts the checks (once; later calls do nothing). */
    static synchronized void start(Context c) {
        if (handler != null) return;
        app = c.getApplicationContext();
        handler = new Handler(Looper.getMainLooper());
        // First look soon after start: after an update Android may stop the filter a moment after starting it.
        handler.postDelayed(CHECK, 5_000);
    }

    private static long agentRestartedAt;

    /**
     * The check-in service must always run on a set-up phone. On the S25 (2026-12-15) it did not come back after an update while the
     * rest of the app did, and the phone dropped off the dashboard. Now, if it is down, it is started again (and the dashboard told).
     */
    static void ensureAgent(Context c) {
        if (AgentService.isRunning()) return;
        if (!Agent.enrolled(c) && !Agent.standalone(c)) return;
        if (System.currentTimeMillis() - agentRestartedAt < 25_000) return;
        agentRestartedAt = System.currentTimeMillis();
        Agent.startServiceIfEnrolled(c);
        Agent.addEvent(c, "warning", "LockGuard's check-in had stopped; it was started again by itself");
    }

    /** True when the dashboard's rules want the filter on (the same flag PolicyApplier.applyDnsFilter keeps). */
    static boolean wanted(Context c) {
        return Agent.prefs(c).getBoolean("dnsFilterApplied", false);
    }

    /**
     * "Fix my internet" on the User screen: stops the website filter and starts it again 2 seconds later (a fresh tunnel, as after a
     * restart of the phone). Only when the filter should be on; if anything goes wrong the 30-second check starts it again anyway.
     */
    static void restart(Context c) {
        if (c == null || !wanted(c)) return;
        final Context a = c.getApplicationContext();
        try {
            a.stopService(new Intent(a, DnsFilterVpnService.class));
        } catch (Exception ignored) {
        }
        new Handler(Looper.getMainLooper()).postDelayed(() -> ensure(a), 2_000);
        Agent.addEvent(a, "local", "Website filter restarted from the User screen (Fix my internet)");
    }

    /** Starts the filter if it should be running and is not. Returns true when it had to start it. */
    static boolean ensure(Context c) {
        if (c == null || !wanted(c) || DnsFilterVpnService.filterRunning) return false;
        if (VpnService.prepare(c) != null) {
            // Not allowed to run a VPN (should not happen for the device owner, which allows itself): say so once.
            Log.w(TAG, "filter should be on but this app may not run a VPN");
            return false;
        }
        Log.i(TAG, "filter should be on but was not running: starting it");
        c.startForegroundService(new Intent(c, DnsFilterVpnService.class));
        long last = Agent.prefs(c).getLong("filterGuardEventAt", 0);
        if (System.currentTimeMillis() - last > 10 * 60_000L) { // at most one event every 10 minutes, so a loop cannot flood the dashboard
            Agent.prefs(c).edit().putLong("filterGuardEventAt", System.currentTimeMillis()).apply();
            Agent.addEvent(c, "error", "Website filter was not running: started it again");
        }
        return true;
    }
}
