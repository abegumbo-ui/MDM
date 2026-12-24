package com.familymdm.agent;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The apps that have a newer version, for the Updates page. The list is its own thing: it is kept on the phone (AppUpdatePolicy, which the
 * dashboard reads too), so it is there the moment the page opens, and looking again only adds to it or takes away from it. It is never emptied
 * while Google Play is being asked, and a check that fails leaves it as it was.
 */
final class AppUpdates {
    private AppUpdates() {}

    static final class App {
        final String pkg, label;
        final long size;
        /** They may update it themselves; otherwise the parent decides. */
        final boolean mine;

        App(String pkg, String label, long size, boolean mine) {
            this.pkg = pkg;
            this.label = label;
            this.size = size;
            this.mine = mine;
        }
    }

    private static final long FRESH_MS = 10 * 60_000L;
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static volatile boolean checking;
    private static volatile String problem;
    private static volatile Runnable page;
    /** Updated since the page was opened: they stay in the list, ticked off, until it is opened again. */
    private static final Map<String, App> finished = new LinkedHashMap<>();

    /** The Updates page that is open (told on the main thread when something changed), or null. */
    static void show(Runnable r) {
        page = r;
    }

    static void hide(Runnable r) {
        if (page == r) page = null;
    }

    private static void changed() {
        MAIN.post(() -> {
            Runnable r = page;
            if (r != null) r.run();
        });
    }

    static boolean checking() {
        return checking;
    }

    /** Why the last look did not work, or null. */
    static String problem() {
        return problem;
    }

    static long checkedAt(Context c) {
        JSONObject r = AppUpdatePolicy.report(c);
        return r == null ? 0 : r.optLong("at");
    }

    /** A new visit to the page: what was ticked off last time goes. */
    static void opened() {
        synchronized (finished) {
            if (!UpdateQueue.busy()) finished.clear();
        }
    }

    static boolean finished(String pkg) {
        synchronized (finished) {
            return finished.containsKey(pkg);
        }
    }

    /** Theirs to update first, then the ones the parent decides on (when the parent lets those be seen), each by name. */
    static List<App> list(Context c) {
        Map<String, App> all = new LinkedHashMap<>();
        JSONObject r = AppUpdatePolicy.report(c);
        JSONArray a = r == null ? null : r.optJSONArray("list");
        boolean others = AppUpdatePolicy.showOthers(c);
        for (int i = 0; a != null && i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            String pkg = o == null ? "" : o.optString("p");
            if (pkg.isEmpty() || AppUpdatePolicy.never(c, pkg)) continue;
            boolean mine = AppUpdatePolicy.userMay(c, pkg);
            if (!mine && !others) continue;
            UpdateQueue.Item it = UpdateQueue.get(pkg);
            if (it == null && Protection.crashes(c, pkg) && !Protection.scheduleLocked(c, pkg)) continue; // locked: nothing they could use the new version for (the parent sees it on the dashboard)
            // Updated some other way since (Google Play, the dashboard), taken off the phone, or a copy Google's version can't go over.
            long have = version(c, pkg);
            if (it == null && (have < 0 || have >= o.optLong("a", Long.MAX_VALUE) || UpdateQueue.otherKey(c, pkg))) continue;
            all.put(pkg, new App(pkg, o.optString("l", pkg), o.optLong("s"), mine));
        }
        List<App> out = new ArrayList<>(all.values());
        // Running or just finished, but no longer (or not) in the list.
        for (UpdateQueue.Item it : UpdateQueue.all()) {
            App known = all.get(it.pkg);
            if (it.state == UpdateQueue.State.DONE) synchronized (finished) {
                if (!finished.containsKey(it.pkg)) finished.put(it.pkg, known != null ? known : new App(it.pkg, it.label, it.total, true));
            }
            else if (known == null) out.add(new App(it.pkg, it.label, it.total, true));
        }
        synchronized (finished) {
            for (App f : finished.values()) {
                boolean in = false;
                for (App x : out) in |= x.pkg.equals(f.pkg);
                if (!in) out.add(f);
            }
        }
        Collections.sort(out, (x, y) -> x.mine != y.mine ? (x.mine ? -1 : 1) : x.label.compareToIgnoreCase(y.label));
        return out;
    }

    /** How many are waiting to be updated by the person themselves (the number on the Apps page). */
    static int waiting(Context c) {
        int n = 0;
        for (App a : list(c)) if (a.mine && !finished(a.pkg) && UpdateQueue.get(a.pkg) == null) n++;
        return n;
    }

    /** Asks Google Play again, unless that was just done; now: in any case. */
    static void check(Context c, boolean now) {
        if (checking || (!now && System.currentTimeMillis() - checkedAt(c) < FRESH_MS)) return;
        checking = true;
        problem = null;
        changed();
        final Context app = c.getApplicationContext();
        new Thread(() -> {
            List<String> eligible;
            try {
                eligible = PolicyApplier.eligiblePackagesForUpdates(app);
            } catch (Exception e) {
                eligible = PlayUpdates.CANDIDATE_PACKAGES;
            }
            PlayUpdates.checkForUpdates(app, eligible, (result, error) -> {
                if (result != null) AppUpdatePolicy.record(app, result); // the dashboard sees the same list
                problem = result != null ? null : error == null ? "Google Play did not answer." : error;
                checking = false;
                changed();
            });
        }, "updates-check").start();
    }

    private static long version(Context c, String pkg) {
        try {
            android.content.pm.PackageInfo p = c.getPackageManager().getPackageInfo(pkg, android.content.pm.PackageManager.MATCH_UNINSTALLED_PACKAGES); // also when held (hidden)
            return android.os.Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode;
        } catch (Exception e) {
            return -1;
        }
    }
}
