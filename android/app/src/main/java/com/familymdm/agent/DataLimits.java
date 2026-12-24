package com.familymdm.agent;

import android.app.usage.NetworkStats;
import android.app.usage.NetworkStatsManager;
import android.content.Context;
import android.net.ConnectivityManager;

import org.json.JSONObject;

import java.util.Calendar;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Set;

/**
 * Daily data limit per app (dashboard: Internet -> Internet for apps). Android counts each app's data (Wi-Fi and
 * mobile); every few minutes the agent looks, and an app past its limit gets no internet until midnight. The app
 * itself still opens and works offline. The count starts again each day.
 */
final class DataLimits {
    private DataLimits() {}

    private static volatile JSONObject limits;
    private static volatile Set<String> over;
    private static volatile String overDay = "";
    private static long checkedAt;

    static void apply(Context c, JSONObject policy) {
        JSONObject l = policy.optJSONObject("dataLimits");
        Agent.prefs(c).edit().putString("dataLimits", l == null ? "{}" : l.toString()).apply();
        limits = null;
        checkedAt = 0;
    }

    private static JSONObject limits(Context c) {
        JSONObject j = limits;
        if (j != null) return j;
        try {
            j = new JSONObject(Agent.prefs(c).getString("dataLimits", "{}"));
        } catch (Exception e) {
            j = new JSONObject();
        }
        limits = j;
        return j;
    }

    /** Does this app have a limit of its own? */
    static boolean has(Context c, String pkg) {
        return limits(c).has(pkg);
    }

    static boolean any(Context c) {
        return limits(c).length() > 0;
    }

    private static String today() {
        Calendar c = Calendar.getInstance();
        return c.get(Calendar.YEAR) + "-" + c.get(Calendar.DAY_OF_YEAR);
    }

    /** The apps past their limit today. */
    private static Set<String> overSet(Context c) {
        String day = today();
        Set<String> s = over;
        if (s != null && day.equals(overDay)) return s;
        s = new HashSet<>();
        if (day.equals(Agent.prefs(c).getString("dataOverDay", ""))) s.addAll(Agent.getSet(c, "dataOver"));
        over = s;
        overDay = day;
        return s;
    }

    static boolean anyOver(Context c) {
        return !overSet(c).isEmpty();
    }

    static boolean over(Context c, String pkg) {
        if (pkg == null || !any(c) || Protection.paused(c)) return false;
        return overSet(c).contains(pkg) && limits(c).has(pkg);
    }

    /** Looks at today's data for each limited app (at most every 3 minutes; from the agent's loop). */
    static void check(Context c) {
        long now = System.currentTimeMillis();
        if (!any(c) || now - checkedAt < 180_000L) return;
        checkedAt = now;
        Calendar mid = Calendar.getInstance();
        mid.set(Calendar.HOUR_OF_DAY, 0);
        mid.set(Calendar.MINUTE, 0);
        mid.set(Calendar.SECOND, 0);
        mid.set(Calendar.MILLISECOND, 0);
        long start = mid.getTimeInMillis();
        JSONObject l = limits(c);
        Set<String> s = new HashSet<>(overSet(c));
        boolean changed = false;
        for (Iterator<String> it = l.keys(); it.hasNext(); ) {
            String pkg = it.next();
            if (s.contains(pkg)) continue;
            long limit = l.optLong(pkg, 0) * 1024L * 1024L;
            if (limit <= 0) continue;
            long used;
            try {
                int uid = c.getPackageManager().getApplicationInfo(pkg, 0).uid;
                used = bytes(c, uid, start, now);
            } catch (Exception e) {
                continue;
            }
            if (used >= limit) {
                s.add(pkg);
                changed = true;
                Agent.addEvent(c, "restriction", label(c, pkg) + " used its " + l.optLong(pkg) + " MB for today: no internet for it until midnight");
            }
        }
        if (changed) {
            over = s;
            overDay = today();
            Agent.putSet(c, "dataOver", s);
            Agent.prefs(c).edit().putString("dataOverDay", overDay).apply(); // the tunnel's own 30-second check now looks at each app
        }
    }

    /** Bytes sent and received by this app since start, on Wi-Fi and mobile data together. */
    private static long bytes(Context c, int uid, long start, long end) {
        long total = 0;
        NetworkStatsManager nsm = c.getSystemService(NetworkStatsManager.class);
        for (int type : new int[]{ConnectivityManager.TYPE_WIFI, ConnectivityManager.TYPE_MOBILE}) {
            try (NetworkStats st = nsm.querySummary(type, null, start, end)) {
                NetworkStats.Bucket b = new NetworkStats.Bucket();
                while (st.hasNextBucket()) {
                    st.getNextBucket(b);
                    if (b.getUid() == uid) total += b.getRxBytes() + b.getTxBytes();
                }
            } catch (Exception ignored) {
                // no counts for this kind of network (no SIM, or Android refused): the other still counts
            }
        }
        return total;
    }

    private static String label(Context c, String pkg) {
        try {
            return String.valueOf(c.getPackageManager().getApplicationLabel(c.getPackageManager().getApplicationInfo(pkg, 0)));
        } catch (Exception e) {
            return pkg;
        }
    }
}
