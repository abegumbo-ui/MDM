package com.familymdm.agent;

import android.accessibilityservice.AccessibilityServiceInfo;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.PowerManager;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityWindowInfo;

import com.familymdm.agent.sitepolicy.ScreenTimeRules;

import org.json.JSONObject;

import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Map;
import java.util.Set;

/**
 * Time in floating windows and split screen. Android counts only the app in front: a video that goes on in a small floating
 * window counts as put away, and of two apps side by side only one counts, so a time limit could be sat out that way. While
 * time limits are set, the screen watcher looks at every window once a tick, and what Android left out is added.
 */
final class Floating {
    private Floating() {}

    private static final String PREF = "floatToday";
    private static final long MAX_GAP = 90_000L; // the phone slept in between: nothing is guessed
    private static volatile boolean wanted;
    private static volatile long offAt;
    private static boolean receiver;
    private static long lastAt;
    private static String lastDay;
    private static Set<String> lastSeen = new HashSet<>();
    private static Map<String, Long> lastUsed = new HashMap<>();

    /** True while the watcher has to keep seeing every window (the others that switch that on leave it on then). */
    static boolean wanted() {
        return wanted;
    }

    private static boolean limited(JSONObject cfg) {
        if (cfg == null) return false;
        if (cfg.optJSONObject("today") != null || cfg.optInt("dailyLimit", 0) > 0 || cfg.optInt("weekendLimit", 0) > 0 || cfg.optJSONArray("dayLimits") != null) return true;
        for (String k : new String[]{"appLimits", "appDayLimits"}) if (cfg.optJSONObject(k) != null && cfg.optJSONObject(k).length() > 0) return true;
        return cfg.optJSONArray("groups") != null && cfg.optJSONArray("groups").length() > 0;
    }

    /** Adds today's floating time to `used`, app by app, and returns what it adds to the whole day. */
    static synchronized long add(Context c, JSONObject cfg, String day, long now, Map<String, Long> used, Set<String> excluded) {
        wanted = limited(cfg);
        Map<String, Long> raw = new HashMap<>(used);
        Map<String, Long> extra = new HashMap<>();
        long all = 0;
        try {
            JSONObject o = new JSONObject(Agent.prefs(c).getString(PREF, "{}"));
            if (day.equals(o.optString("day"))) {
                all = o.optLong("all", 0);
                JSONObject a = o.optJSONObject("apps");
                for (Iterator<String> it = a == null ? null : a.keys(); it != null && it.hasNext(); ) {
                    String p = it.next();
                    extra.put(p, a.optLong(p, 0));
                }
            }
            Set<String> seen = wanted ? windows(c) : new HashSet<>();
            long gap = now - lastAt;
            if (day.equals(lastDay) && gap > 0 && gap <= MAX_GAP && offAt < lastAt && !seen.isEmpty()) {
                long more = ScreenTimeRules.floating(gap, lastUsed, raw, lastSeen, seen, excluded, extra);
                if (more >= 0) {
                    all += more;
                    JSONObject a = new JSONObject();
                    for (Map.Entry<String, Long> e : extra.entrySet()) a.put(e.getKey(), e.getValue());
                    Agent.prefs(c).edit().putString(PREF, new JSONObject().put("day", day).put("all", all).put("apps", a).toString()).apply();
                }
            }
            lastSeen = seen;
        } catch (Exception e) {
            lastSeen = new HashSet<>();
        }
        lastAt = now;
        lastDay = day;
        lastUsed = raw;
        for (Map.Entry<String, Long> e : extra.entrySet()) {
            Long had = used.get(e.getKey());
            used.put(e.getKey(), (had == null ? 0 : had) + e.getValue());
        }
        return all;
    }

    /** The apps with a window on the screen now, floating ones and both halves of a split screen too. */
    private static Set<String> windows(Context c) {
        Set<String> out = new HashSet<>();
        BlockAccessibilityService s = BlockAccessibilityService.instance;
        PowerManager pm = c.getSystemService(PowerManager.class);
        if (s == null || pm == null || !pm.isInteractive()) return out;
        if (!receiver) {
            receiver = true;
            c.getApplicationContext().registerReceiver(new BroadcastReceiver() {
                @Override
                public void onReceive(Context ctx, Intent i) {
                    offAt = System.currentTimeMillis();
                }
            }, new IntentFilter(Intent.ACTION_SCREEN_OFF));
        }
        AccessibilityServiceInfo info = s.getServiceInfo();
        if (info == null) return out;
        if ((info.flags & AccessibilityServiceInfo.FLAG_RETRIEVE_INTERACTIVE_WINDOWS) == 0) {
            info.flags |= AccessibilityServiceInfo.FLAG_RETRIEVE_INTERACTIVE_WINDOWS;
            s.setServiceInfo(info); // the windows are there at the next tick
        }
        for (AccessibilityWindowInfo w : s.getWindows()) {
            if (w.getType() != AccessibilityWindowInfo.TYPE_APPLICATION) continue;
            AccessibilityNodeInfo r = w.getRoot();
            if (r != null && r.getPackageName() != null) out.add(r.getPackageName().toString());
        }
        return out;
    }
}
