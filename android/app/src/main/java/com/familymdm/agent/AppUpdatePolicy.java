package com.familymdm.agent;

import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.os.BatteryManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * The parent's App updates settings (dashboard → Device → Updates), and the phone's own list of
 * apps with a newer version waiting, reported to the dashboard so a parent sees who isn't updating.
 *
 * policy.appUpdates = {user: "all" | "chosen" | "off", userApps: [pkg], never: [pkg], auto: "off" | "night"}
 *  - user: what the person may update themselves on the Apps screen. The dashboard can always update.
 *  - never: apps kept on their current version (left out of the user's list and the overnight run).
 *  - auto "night": updates everything waiting between 1 and 5 AM, on Wi-Fi, while charging.
 */
final class AppUpdatePolicy {
    private AppUpdatePolicy() {}

    private static final long CHECK_EVERY_MS = 12 * 60 * 60_000L;
    private static final long NIGHT_GAP_MS = 20 * 60 * 60_000L;
    private static final String PENDING = "appUpdatesPending";
    private static final String CHECKED_AT = "appUpdatesCheckedAt";
    private static volatile boolean checking;

    private static JSONObject cfg(Context c) {
        try {
            JSONObject o = new JSONObject(Agent.prefs(c).getString("policy", "{}")).optJSONObject("appUpdates");
            return o == null ? new JSONObject() : o;
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    private static Set<String> set(JSONArray a) {
        Set<String> s = new HashSet<>();
        if (a != null) for (int i = 0; i < a.length(); i++) s.add(a.optString(i));
        return s;
    }

    /** "all", "chosen" or "off". */
    static String userMode(Context c) {
        String m = cfg(c).optString("user", "all");
        return "chosen".equals(m) || "off".equals(m) ? m : "all";
    }

    static boolean never(Context c, String pkg) {
        return set(cfg(c).optJSONArray("never")).contains(pkg);
    }

    /** Apps they may not update: shown with an Ask button ("ask", the default) or left out ("hide"). */
    static boolean showOthers(Context c) {
        return !"hide".equals(cfg(c).optString("others", "ask"));
    }

    /**
     * Abe answers an update request by himself when the parent turned that on and it's safe: the app is already on the
     * phone (an update, never a new app) and the parent didn't pin it on its current version (the Never list).
     */
    static boolean abeMayApprove(Context c, String pkg) {
        if (!cfg(c).optBoolean("abeApproves", false) || never(c, pkg)) return false;
        try {
            c.getPackageManager().getPackageInfo(pkg, 0);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /** May the person update this app themselves from the Apps screen? */
    static boolean userMay(Context c, String pkg) {
        if (never(c, pkg)) return false;
        if (set(cfg(c).optJSONArray("ask")).contains(pkg)) return false; // the parent wants to OK these updates
        String m = userMode(c);
        if ("off".equals(m)) return false;
        return !"chosen".equals(m) || set(cfg(c).optJSONArray("userApps")).contains(pkg);
    }

    /** Keeps what a check found, remembering since when each new version has been waiting. */
    static synchronized void record(Context c, List<PlayUpdates.UpdateInfo> found) {
        JSONObject old = pendingMap(c);
        JSONArray out = new JSONArray();
        long now = System.currentTimeMillis();
        try {
            for (PlayUpdates.UpdateInfo u : found) {
                JSONObject prev = old.optJSONObject(u.getPkg());
                // Still waiting since the first time an update showed up, even if an even newer version came
                // out since: that shows how long the app has gone without updating.
                long since = prev != null ? prev.optLong("since", now) : now;
                out.put(new JSONObject().put("p", u.getPkg()).put("l", u.getLabel())
                        .put("i", u.getInstalledVersion()).put("a", u.getAvailableVersion())
                        .put("s", u.getSize()).put("since", since));
            }
        } catch (Exception ignored) {
        }
        Agent.prefs(c).edit().putString(PENDING, out.toString()).putLong(CHECKED_AT, now).apply();
    }

    /** An app finished updating: drop it from the waiting list straight away. */
    static synchronized void done(Context c, String pkg) {
        try {
            JSONArray a = new JSONArray(Agent.prefs(c).getString(PENDING, "[]"));
            JSONArray out = new JSONArray();
            for (int i = 0; i < a.length(); i++) if (!pkg.equals(a.getJSONObject(i).optString("p"))) out.put(a.get(i));
            Agent.prefs(c).edit().putString(PENDING, out.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    private static JSONObject pendingMap(Context c) {
        JSONObject m = new JSONObject();
        try {
            JSONArray a = new JSONArray(Agent.prefs(c).getString(PENDING, "[]"));
            for (int i = 0; i < a.length(); i++) m.put(a.getJSONObject(i).optString("p"), a.getJSONObject(i));
        } catch (Exception ignored) {
        }
        return m;
    }

    /** For the check-in: {at, list: [{p, l, i, a, s, since}]}; null before the first check. */
    static JSONObject report(Context c) {
        long at = Agent.prefs(c).getLong(CHECKED_AT, 0);
        if (at == 0) return null;
        try {
            return new JSONObject().put("at", at).put("list", new JSONArray(Agent.prefs(c).getString(PENDING, "[]")));
        } catch (Exception e) {
            return null;
        }
    }

    /** Packages waiting for an update (for "Update all" from the dashboard). */
    static List<String[]> waiting(Context c, boolean skipNever) {
        List<String[]> l = new ArrayList<>();
        try {
            JSONArray a = new JSONArray(Agent.prefs(c).getString(PENDING, "[]"));
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                if (skipNever && never(c, o.optString("p"))) continue;
                l.add(new String[]{o.optString("p"), o.optString("l", o.optString("p"))});
            }
        } catch (Exception ignored) {
        }
        return l;
    }

    /** On every check-in: look for updates every 12 hours, and run the overnight updates when it's time. */
    static void maybeRun(Context c) {
        if (checking) return;
        long now = System.currentTimeMillis();
        long checkedAt = Agent.prefs(c).getLong(CHECKED_AT, 0);
        boolean night = nightNow(c);
        if (now - checkedAt < CHECK_EVERY_MS && !night) return;
        checking = true;
        Context app = c.getApplicationContext();
        List<String> eligible;
        try {
            eligible = PolicyApplier.eligiblePackagesForUpdates(app);
        } catch (Exception e) {
            eligible = PlayUpdates.CANDIDATE_PACKAGES;
        }
        PlayUpdates.checkForUpdates(app, eligible, (result, error) -> {
            checking = false;
            if (result == null) return;
            record(app, result);
            if (night && nightNow(app)) {
                Agent.prefs(app).edit().putLong("appUpdatesNightAt", System.currentTimeMillis()).apply();
                int n = 0;
                for (PlayUpdates.UpdateInfo u : result) {
                    if (never(app, u.getPkg())) continue;
                    UpdateQueue.add(app, u.getPkg(), u.getLabel());
                    n++;
                }
                if (n > 0) Agent.addEvent(app, "local", "Overnight updates: " + n + (n == 1 ? " app" : " apps"));
            }
        });
    }

    /** Overnight updates are on, it's between 1 and 5 AM, on Wi-Fi, charging, and not done in the last 20 hours. */
    private static boolean nightNow(Context c) {
        if (!"night".equals(cfg(c).optString("auto"))) return false;
        if (System.currentTimeMillis() - Agent.prefs(c).getLong("appUpdatesNightAt", 0) < NIGHT_GAP_MS) return false;
        int hour = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY);
        if (hour < 1 || hour >= 5) return false;
        try {
            Intent b = c.registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            int plugged = b == null ? 0 : b.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0);
            if (plugged == 0) return false;
            ConnectivityManager cm = c.getSystemService(ConnectivityManager.class);
            NetworkCapabilities nc = cm.getNetworkCapabilities(cm.getActiveNetwork());
            return nc != null && nc.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED);
        } catch (Exception e) {
            return false;
        }
    }
}
