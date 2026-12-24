package com.familymdm.agent;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Collections;
import java.util.Iterator;

/**
 * Does the parent limit time on this phone, or this app's? Only then is "More time" something to ask for: a button that asks for what nobody
 * took away is not shown.
 */
final class TimeRules {
    private TimeRules() {}

    static boolean any(Context c) {
        JSONObject policy = DayView.policy(c), st = policy.optJSONObject("screenTime"), hours = policy.optJSONObject("schedules");
        if (hours != null && hours.length() > 0 || SiteTime.limits(c).length() > 0) return true;
        return st != null && (phone(st) || some(st.optJSONObject("appLimits")) || someDays(st.optJSONObject("appDayLimits")) || group(st, null) != null);
    }

    /** This app's time is limited: by itself, together with others, or with the whole phone. */
    static boolean app(Context c, String pkg) {
        JSONObject policy = DayView.policy(c), st = policy.optJSONObject("screenTime"), hours = policy.optJSONObject("schedules");
        if (hours != null && hours.has(pkg)) return true;
        if (st == null) return false;
        JSONObject days = st.optJSONObject("appDayLimits"), limits = st.optJSONObject("appLimits");
        return phone(st) || limits != null && limits.optInt(pkg) > 0 || days != null && positive(days.optJSONArray(pkg)) || group(st, pkg) != null;
    }

    /** Apps that share an allowance: the group this app is in (null: any group). */
    static JSONObject group(JSONObject st, String pkg) {
        JSONArray all = st == null ? null : st.optJSONArray("groups");
        for (int i = 0; all != null && i < all.length(); i++) {
            JSONObject g = all.optJSONObject(i);
            JSONArray apps = g == null ? null : g.optJSONArray("apps");
            if (apps == null || g.optInt("minutes") <= 0 && !positive(g.optJSONArray("days"))) continue;
            for (int k = 0; k < apps.length(); k++) if (pkg == null || pkg.equals(apps.optString(k))) return g;
        }
        return null;
    }

    private static boolean phone(JSONObject st) {
        if (st.optJSONObject("schoolTime") != null || st.optJSONObject("bedtime") != null) return true;
        for (int d = 0; d < 7; d++) if (SchedulesActivity.dailyLimitToday(st, d) > 0) return true;
        return false;
    }

    private static Iterator<String> keys(JSONObject o) {
        return o == null ? Collections.<String>emptyIterator() : o.keys();
    }

    private static boolean some(JSONObject o) {
        for (Iterator<String> it = keys(o); it.hasNext(); ) if (o.optInt(it.next()) > 0) return true;
        return false;
    }

    private static boolean someDays(JSONObject o) {
        for (Iterator<String> it = keys(o); it.hasNext(); ) if (positive(o.optJSONArray(it.next()))) return true;
        return false;
    }

    private static boolean positive(JSONArray a) {
        for (int i = 0; a != null && i < a.length(); i++) if (!a.isNull(i) && a.optInt(i) > 0) return true;
        return false;
    }
}
