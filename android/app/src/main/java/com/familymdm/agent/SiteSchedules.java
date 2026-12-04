package com.familymdm.agent;

import android.content.Context;

import com.familymdm.agent.sitepolicy.SiteSchedule;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;

/**
 * Website hours (siteSchedules from the dashboard): a site that opens only at set hours, or is closed at set hours,
 * by the phone's own clock. The rules are in SiteSchedule (shared with our Browser); this keeps the list ready for the
 * phone's filter, which asks for every address an app looks up, so it is read from its own small setting and parsed once.
 * "All restrictions off" lifts it, like every other rule.
 */
final class SiteSchedules {
    private SiteSchedules() {}

    private static final String PREF = "siteSchedules";
    private static volatile String parsedFrom;
    private static volatile JSONArray parsed = new JSONArray();

    static void apply(Context c, JSONObject policy) {
        JSONArray list = policy.optJSONArray(PREF);
        String now = list == null ? "[]" : list.toString();
        if (!now.equals(Agent.prefs(c).getString(PREF, "[]"))) Agent.prefs(c).edit().putString(PREF, now).apply();
    }

    static JSONArray list(Context c) {
        String raw = Agent.prefs(c).getString(PREF, "[]");
        if (!raw.equals(parsedFrom)) {
            try {
                parsed = new JSONArray(raw);
            } catch (Exception e) {
                parsed = new JSONArray();
            }
            parsedFrom = raw;
        }
        return parsed;
    }

    static boolean any(Context c) {
        return list(c).length() > 0;
    }

    /** Why this host is closed right now (words for the child), or null when it is open. */
    static String closedNow(Context c, String host) {
        JSONArray l = list(c);
        if (l.length() == 0 || host == null || EmergencyUnlock.isActive(c)) return null;
        Calendar cal = Calendar.getInstance();
        return SiteSchedule.closedNow(l, host, cal.get(Calendar.DAY_OF_WEEK) - 1, cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE));
    }

    static boolean closed(Context c, String host) {
        return closedNow(c, host) != null;
    }
}
