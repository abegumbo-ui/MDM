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
 *
 * "No pictures" in Google Maps and Waze (picturesOffIn: [package, ...]) works the same way: only the servers their photos come from are closed,
 * for that app alone (AppPictureHosts knows which).
 */
final class AppSiteBlocks {
    private AppSiteBlocks() {}

    private static final String PREF = "appSiteBlocks", PICTURES = "picturesOffIn";
    private static volatile String parsedFrom;
    private static volatile JSONObject parsed = new JSONObject();

    static void apply(Context c, JSONObject policy) {
        JSONObject m = policy.optJSONObject(PREF);
        String now = m == null ? "{}" : m.toString();
        if (!now.equals(Agent.prefs(c).getString(PREF, "{}"))) Agent.prefs(c).edit().putString(PREF, now).apply();
        StringBuilder off = new StringBuilder(",");
        JSONArray p = policy.optJSONArray(PICTURES);
        for (int i = 0; p != null && i < p.length(); i++) if (com.familymdm.agent.sitepolicy.AppPictureHosts.knows(p.optString(i))) off.append(p.optString(i)).append(',');
        if (!off.toString().equals(Agent.prefs(c).getString(PICTURES, ","))) Agent.prefs(c).edit().putString(PICTURES, off.toString()).apply();
    }

    private static boolean noPictures(Context c, String pkg) {
        return Agent.prefs(c).getString(PICTURES, ",").contains("," + pkg + ",");
    }

    /** Is anything closed inside this app? Then it has to pass through the filter, also when it is "not filtered". */
    static boolean has(Context c, String pkg) {
        return map(c).has(pkg) || noPictures(c, pkg);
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
        return map(c).length() > 0 || Agent.prefs(c).getString(PICTURES, ",").length() > 1;
    }

    /** Is this site blocked inside this app? (the site itself or one of its sub-sites; "www." does not matter) */
    static boolean blocks(Context c, String pkg, String host) {
        if (pkg == null || host == null || EmergencyUnlock.isActive(c)) return false;
        if (com.familymdm.agent.sitepolicy.AppPictureHosts.picture(pkg, host) && noPictures(c, pkg)) return true;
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
