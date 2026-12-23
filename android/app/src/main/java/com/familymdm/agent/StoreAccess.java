package com.familymdm.agent;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;

/**
 * A timed "Play Store is open" window, for a phone whose Play Store is normally blocked.
 *
 * Started by the administrator (a dashboard command, or the master code on the phone) or by a
 * one-time code typed on the phone's User screen. While it is open, PolicyApplier leaves the Play
 * Store un-hidden and pauses the "no installing apps" restrictions; when the time is up everything
 * goes back exactly as the policy says. Apps installed meanwhile are treated like any newly
 * installed app (held for approval if that setting is on).
 */
final class StoreAccess {
    private StoreAccess() {}

    static final String PKG = "com.android.vending";
    private static final long UNTIL_CLOSED = Long.MAX_VALUE;

    private static long until(Context c) {
        return Agent.prefs(c).getLong("storeUntil", 0);
    }

    static boolean open(Context c) {
        return until(c) > System.currentTimeMillis();
    }

    /** What the dashboard is told: 0 = not open, -1 = open until closed, otherwise the end time. */
    static long reportUntil(Context c) {
        long u = until(c);
        if (u <= System.currentTimeMillis()) return 0;
        return u == UNTIL_CLOSED ? -1 : u;
    }

    static int minutesLeft(Context c) {
        long u = until(c);
        if (u == UNTIL_CLOSED) return -1;
        return (int) Math.max(0, (u - System.currentTimeMillis() + 59_999) / 60_000);
    }

    /** minutes <= 0 means "until it is closed again". Applies right away. */
    static void start(Context c, int minutes, String by) {
        startMs(c, minutes <= 0 ? 0 : minutes * 60_000L, by);
    }

    /** Open for this long (to the second: "10 minutes and 30 seconds"); ms <= 0 means "until it is closed again". */
    static void startMs(Context c, long ms, String by) {
        int minutes = (int) Math.max(0, (ms + 59_999) / 60_000);
        String howLong = ms <= 0 ? "until it is closed again" : ms % 60_000 == 0 ? "for " + minutes + " minutes" : "for " + (ms / 60_000) + " min " + (ms / 1000 % 60) + " s";
        long u = ms <= 0 ? UNTIL_CLOSED : System.currentTimeMillis() + ms;
        Agent.prefs(c).edit().putLong("storeUntil", u).putInt("storeGraceMin", 0).apply();
        // Opened with a code (not by the parent): any app newly installed while it's open waits for the parent's OK,
        // even when "New apps wait for your OK" is off.
        boolean byCode = by != null && by.contains("code") && !by.contains("administrator");
        Agent.prefs(c).edit().putLong("storeHoldFrom", byCode ? System.currentTimeMillis() : 0)
                .putLong("storeHoldUntil", byCode ? (u == UNTIL_CLOSED ? Long.MAX_VALUE : u + 30 * 60_000L) : 0).apply();
        Agent.addEvent(c, "restriction", "Play Store opened " + howLong + " (" + by + ")");
        PolicyApplier.applyStored(c);
    }

    static void stop(Context c, String by) {
        if (until(c) == 0) return;
        Agent.prefs(c).edit().putLong("storeUntil", 0).apply();
        Agent.addEvent(c, "restriction", "Play Store closed again (" + by + ")");
        PolicyApplier.applyStored(c);
    }

    /** Called whenever the policy is applied: notices a window that has run out and says so once. */
    static void expireIfDue(Context c) {
        long u = until(c);
        if (u != 0 && u <= System.currentTimeMillis()) {
            // An update the Play Store is in the middle of gets to finish: 5 more minutes at a time, at most 15 in all.
            UpdateWatch.Running busy = UpdateWatch.playStoreBusy(c);
            int extra = Agent.prefs(c).getInt("storeGraceMin", 0);
            if (busy != null && extra < 15) {
                Agent.prefs(c).edit().putLong("storeUntil", System.currentTimeMillis() + 5 * 60_000L).putInt("storeGraceMin", extra + 5).apply();
                Agent.addEvent(c, "restriction", "Play Store kept open 5 more minutes to finish updating " + busy.label);
                return;
            }
            Agent.prefs(c).edit().putInt("storeGraceMin", 0).apply();
            Agent.prefs(c).edit().putLong("storeUntil", 0).apply();
            Agent.addEvent(c, "restriction", "Play Store closed again (time is up)");
        }
    }

    /**
     * Closed, but still working in the background (policy storeBackground): on the phone instead of hidden. Apps that ask it something when they
     * open (a licence, "is this phone all right?") get their answer. Its own screen is covered by LockGuard's block page, and Android lets nothing
     * be installed meanwhile (no_install_apps, PolicyApplier). Android refuses to freeze the Play Store: it is what checks installs.
     */
    static boolean frozen(Context c) {
        return Agent.prefs(c).getBoolean("storeFrozen", false) && !open(c);
    }

    /** Is the Play Store closed on this phone right now? */
    static boolean hidden(Context c) {
        if (frozen(c)) return true;
        try {
            return Agent.dpm(c).isApplicationHidden(Agent.admin(c), PKG);
        } catch (Exception e) {
            return false; // not device owner (preview): nothing is enforced, so it is not hidden
        }
    }

    static boolean launch(Activity a) {
        try {
            Intent i = a.getPackageManager().getLaunchIntentForPackage(PKG);
            if (i == null) return false;
            a.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            return true;
        } catch (Exception e) {
            return false;
        }
    }
}
