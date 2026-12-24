package com.familymdm.agent;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;

import com.familymdm.agent.sitepolicy.ScreenTimeRules;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Screen time without Android's usage access: LockGuard's accessibility service (which LockGuard keeps switched on by
 * itself) sees every app that comes to the front, and the screen going off. Those are written down for today, so the
 * daily limit, app limits and app groups keep counting even if usage access was taken away (only a computer can do that
 * on a managed phone, and switching it back on by itself is not dependable on every Samsung). ScreenTime uses Android's
 * own count when it has usage access, and this otherwise.
 */
final class FgLog {
    private FgLog() {}

    private static final String PREF = "fgLog";
    private static final int MAX = 3000;
    private static String lastPkg;
    private static boolean receiver;

    private static String today() {
        Calendar c = Calendar.getInstance();
        return String.format(Locale.US, "%04d-%02d-%02d", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH));
    }

    /** Keyboards and the status bar come to the front over an app; the app is still the one being used. */
    private static boolean skip(String pkg) {
        return pkg.startsWith("com.android.systemui") || pkg.contains("inputmethod") || pkg.contains("keyboard") || pkg.contains("honeyboard");
    }

    /** An app came to the front (from the accessibility service). */
    static void front(Context c, String pkg) {
        if (pkg == null || skip(pkg)) return;
        ensureReceiver(c);
        add(c, pkg);
    }

    private static synchronized void add(Context c, String pkg) {
        if (pkg.equals(lastPkg)) return;
        lastPkg = pkg;
        try {
            JSONObject o = new JSONObject(Agent.prefs(c).getString(PREF, "{}"));
            String day = today();
            if (!day.equals(o.optString("day"))) o = new JSONObject().put("day", day).put("t", new JSONArray()).put("p", new JSONArray());
            JSONArray t = o.getJSONArray("t"), p = o.getJSONArray("p");
            if (t.length() >= MAX) return;
            t.put(System.currentTimeMillis());
            p.put(pkg);
            Agent.prefs(c).edit().putString(PREF, o.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    private static synchronized void ensureReceiver(Context c) {
        if (receiver) return;
        receiver = true;
        try {
            c.getApplicationContext().registerReceiver(new BroadcastReceiver() {
                @Override
                public void onReceive(Context ctx, Intent i) {
                    add(ctx, "#off"); // the screen went off: nothing counts until an app comes to the front again
                }
            }, new IntentFilter(Intent.ACTION_SCREEN_OFF));
        } catch (Exception e) {
            receiver = false;
        }
    }

    /** Today's time per app from the log, or null when there is no log for today. */
    static synchronized Map<String, Long> tally(Context c, String day, long now, boolean screenOn) {
        try {
            JSONObject o = new JSONObject(Agent.prefs(c).getString(PREF, "{}"));
            if (!day.equals(o.optString("day"))) return null;
            JSONArray t = o.getJSONArray("t"), p = o.getJSONArray("p");
            int n = Math.min(t.length(), p.length());
            long[] ts = new long[n];
            String[] ps = new String[n];
            int[] ty = new int[n];
            for (int i = 0; i < n; i++) {
                ts[i] = t.getLong(i);
                ps[i] = p.getString(i);
                ty[i] = "#off".equals(ps[i]) ? ScreenTimeRules.SCREEN_OFF : ScreenTimeRules.FOREGROUND;
            }
            return ScreenTimeRules.tally(ts, ps, ty, now, screenOn);
        } catch (Exception e) {
            return null;
        }
    }

    /** When this app was in front today, from the log. */
    static synchronized java.util.List<long[]> parts(Context c, String pkg, long now, boolean screenOn) {
        try {
            JSONObject o = new JSONObject(Agent.prefs(c).getString(PREF, "{}"));
            if (!today().equals(o.optString("day"))) return new java.util.ArrayList<>();
            JSONArray t = o.getJSONArray("t"), p = o.getJSONArray("p");
            int n = Math.min(t.length(), p.length());
            long[] ts = new long[n];
            String[] ps = new String[n];
            int[] ty = new int[n];
            for (int i = 0; i < n; i++) {
                ts[i] = t.getLong(i);
                ps[i] = p.getString(i);
                ty[i] = "#off".equals(ps[i]) ? ScreenTimeRules.SCREEN_OFF : ScreenTimeRules.FOREGROUND;
            }
            return com.familymdm.agent.sitepolicy.UseTimes.parts(ts, ps, ty, pkg, now, screenOn);
        } catch (Exception e) {
            return new java.util.ArrayList<>();
        }
    }

    static Map<String, Long> empty() {
        return new HashMap<>();
    }
}
