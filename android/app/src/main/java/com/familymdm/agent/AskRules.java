package com.familymdm.agent;

import android.content.Context;

import com.familymdm.agent.sitepolicy.SitePolicy;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * What may be asked for. A closed app or website whose kind is not up for discussion (the plan says which, the parent can change it: policy askOff)
 * shows the block page without "Ask to open it", and is not offered anywhere else in the app either. Nothing ever says why the button is missing.
 */
final class AskRules {
    private AskRules() {}

    /** Is there a parent to ask, and may they be asked at all (policy blockAppeal)? */
    static boolean any(Context c) {
        return !Agent.standalone(c) && Agent.prefs(c).getString("token", null) != null && AppBlockedActivity.appealOn(c);
    }

    private static JSONArray off(Context c, String what) {
        JSONObject o = DayView.policy(c).optJSONObject("askOff");
        JSONArray a = o == null ? null : o.optJSONArray(what);
        return a == null ? new JSONArray() : a;
    }

    private static boolean has(JSONArray a, String s) {
        for (int i = 0; i < a.length(); i++) if (s.equals(a.optString(i))) return true;
        return false;
    }

    /** May they ask for this closed app? */
    static boolean app(Context c, String pkg) {
        if (pkg == null || !any(c)) return false;
        if (StoreAccess.PKG.equals(pkg)) return UserActivity.menuOn(c, "store");
        if (askEnd(c, pkg) == 0) return false; // its group has a time to ask, and that is over for tonight
        return (UserActivity.menuOn(c, "app") || groupAsk(c, pkg)) && !AppBlockedActivity.look(c, pkg).optBoolean("noAsk", false) && !has(off(c, "apps"), pkg);
    }

    /** Closed right now by the hours of its group (policy groupHours)? */
    static boolean byGroup(Context c, String pkg) {
        JSONObject o = pkg == null ? null : DayView.policy(c).optJSONObject("groupHours");
        return o != null && o.has(pkg) && Protection.scheduleLocked(c, pkg);
    }

    /**
     * They can ask only from the closing time until a set time ("open till 1:00"): that moment, or 0 when it is not now. -1: no such rule for this app now.
     */
    static long askEnd(Context c, String pkg) {
        if (!byGroup(c, pkg)) return -1;
        JSONObject w = DayView.policy(c).optJSONObject("groupHours").optJSONObject(pkg);
        int from = w == null ? -1 : SchedulesActivity.minutesOf(w.optString("from")), to = w == null ? -1 : SchedulesActivity.minutesOf(w.optString("to"));
        if (from < 0 || to < 0) return -1;
        java.util.Calendar cal = java.util.Calendar.getInstance();
        int now = cal.get(java.util.Calendar.HOUR_OF_DAY) * 60 + cal.get(java.util.Calendar.MINUTE);
        if ((now - from + 1440) % 1440 >= (to - from + 1440) % 1440) return 0;
        long t = System.currentTimeMillis();
        return t - t % 60_000L + ((to - now + 1440) % 1440) * 60_000L;
    }

    /** The parent said: they get it as soon as they ask (policy askNow; once a night). */
    static boolean opensAtOnce(Context c, String pkg) {
        return has(DayView.policy(c).optJSONArray("askNow") == null ? new JSONArray() : DayView.policy(c).optJSONArray("askNow"), pkg);
    }

    /** What the button on its page says. */
    static String word(Context c, String pkg) {
        return byGroup(c, pkg) ? "Ask for more time" : "Ask to open it";
    }

    /** Closed by the hours of its group, and the parent said they may ask for more minutes: that counts, also when asking for apps is switched off in general. */
    private static boolean groupAsk(Context c, String pkg) {
        JSONObject o = DayView.policy(c).optJSONObject("askMinutes");
        return o != null && o.optInt(pkg, 0) > 0 && Protection.scheduleLocked(c, pkg);
    }

    /** Is there a closed app on this phone that they may ask for? */
    static boolean someApp(Context c) {
        if (!any(c) || !UserActivity.menuOn(c, "app")) return false;
        MyAppsActivity.Lists l = MyAppsActivity.Lists.of(c);
        for (String[] x : l.waiting) if (app(c, x[0])) return true;
        for (String[] x : l.locked) if (app(c, x[0])) return true;
        return false;
    }

    /** May they ask for websites at all? */
    static boolean sites(Context c) {
        return any(c) && UserActivity.menuOn(c, "site") && !has(off(c, "sites"), "*");
    }

    /** May they ask for this website? Its kind is the one of the filter's lists it is on. */
    static boolean site(Context c, String url) {
        if (!sites(c)) return false;
        JSONArray kinds = off(c, "sites");
        String host = SitePolicy.hostOf(url);
        if (kinds.length() == 0 || host == null) return true;
        if (has(kinds, "adult") && SitePolicy.isBlockedAdult(url)) return false;
        String kind = WebFilter.blockingList(c, host.toLowerCase(java.util.Locale.ROOT));
        return kind == null || !has(kinds, kind);
    }
}
