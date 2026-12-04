package com.familymdm.agent;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Locale;

/**
 * Websites blocked inside single apps (appSiteBlocks from the dashboard: {package: [site, ...]}), for example
 * youtube.com closed in Instagram's built-in browser, or a game's chat server closed in that game. The same list shows on
 * the app's own page and on the Websites page of the dashboard. Checked by the phone's filter for every lookup and every
 * secure connection of that app (it sees which app asks), so it also covers pages the app opens inside itself.
 * Kept in its own small setting and parsed once, because the filter asks for every lookup.
 */
final class AppSiteBlocks {
    private AppSiteBlocks() {}

    private static final String PREF = "appSiteBlocks";
    private static volatile String parsedFrom;
    private static volatile JSONObject parsed = new JSONObject();

    static void apply(Context c, JSONObject policy) {
        JSONObject m = policy.optJSONObject(PREF);
        String now = m == null ? "{}" : m.toString();
        if (!now.equals(Agent.prefs(c).getString(PREF, "{}"))) Agent.prefs(c).edit().putString(PREF, now).apply();
    }

    private static JSONObject map(Context c) {
        String raw = Agent.prefs(c).getString(PREF, "{}");
        if (!raw.equals(parsedFrom)) {
            try {
                parsed = new JSONObject(raw);
            } catch (Exception e) {
                parsed = new JSONObject();
            }
            parsedFrom = raw;
        }
        return parsed;
    }

    static boolean any(Context c) {
        return map(c).length() > 0;
    }

    /** Is this site blocked inside this app? (the site itself or one of its sub-sites; "www." does not matter) */
    static boolean blocks(Context c, String pkg, String host) {
        if (pkg == null || host == null || EmergencyUnlock.isActive(c)) return false;
        JSONArray list = map(c).optJSONArray(pkg);
        if (list == null || list.length() == 0) return false;
        String h = host.toLowerCase(Locale.ROOT);
        if (h.endsWith(".")) h = h.substring(0, h.length() - 1);
        if (h.startsWith("www.")) h = h.substring(4);
        for (int i = 0; i < list.length(); i++) {
            String s = list.optString(i, "");
            if (!s.isEmpty() && (h.equals(s) || h.endsWith("." + s))) return true;
        }
        return false;
    }
}
