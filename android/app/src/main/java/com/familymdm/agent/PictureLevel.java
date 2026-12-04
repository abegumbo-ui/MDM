package com.familymdm.agent;

import android.content.Context;

import com.familymdm.agent.sitepolicy.NudityPrep;

import org.json.JSONObject;

import java.util.Locale;

/**
 * How strict the picture check is (pictureLevel: strict / normal / light), and a different level for single apps
 * (pictureLevelApps: {package: level}). Every place that checks a picture asks here for its cut-off: Chrome and the other
 * browsers through Inspection (told apart by the browser name they send), our Browser, the screen checks in any app and
 * the photo alerts. Kept in its own small setting and parsed once, because it is asked for every picture.
 */
final class PictureLevel {
    private PictureLevel() {}

    /** Our own Browser (and YouTube icons) in the per-app list. */
    static final String OUR_BROWSER = "com.familymdm.browser";

    private static final String PREF = "pictureLevels";
    private static volatile String parsedFrom;
    private static volatile JSONObject parsed = new JSONObject();

    static boolean valid(String level) {
        return "strict".equals(level) || "normal".equals(level) || "light".equals(level);
    }

    /** The level for this app: its own one, else the phone's, else normal. */
    static String levelFor(JSONObject policy, String pkg) {
        JSONObject m = policy == null ? null : policy.optJSONObject("pictureLevelApps");
        String own = m == null || pkg == null ? null : m.optString(pkg, null);
        if (valid(own)) return own;
        String all = policy == null ? null : policy.optString("pictureLevel", "normal");
        return valid(all) ? all : "normal";
    }

    static void apply(Context c, JSONObject policy) {
        try {
            JSONObject m = policy.optJSONObject("pictureLevelApps");
            JSONObject o = new JSONObject(m == null ? "{}" : m.toString());
            o.put("_", levelFor(policy, null));
            String now = o.toString();
            if (!now.equals(Agent.prefs(c).getString(PREF, ""))) Agent.prefs(c).edit().putString(PREF, now).apply();
        } catch (Exception ignored) {
        }
    }

    private static JSONObject levels(Context c) {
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

    /** The score at or above which a picture counts as "may show nudity", for pictures shown by this app (null = the phone's level). */
    static float threshold(Context c, String pkg) {
        JSONObject l = levels(c);
        String own = pkg == null ? null : l.optString(pkg, null);
        return NudityPrep.threshold(valid(own) ? own : l.optString("_", "normal"));
    }

    /** Which browser sent a request, from the name it gives itself (User-Agent); null when it cannot be told. */
    static String packageForUserAgent(String ua) {
        if (ua == null) return null;
        String u = ua.toLowerCase(Locale.ROOT);
        if (u.contains("mdmaddon/") || u.contains("lgpanel/") || u.contains("familybrowser")) return OUR_BROWSER;
        if (u.contains("samsungbrowser/")) return "com.sec.android.app.sbrowser";
        if (u.contains("edga/") || u.contains("edg/")) return "com.microsoft.emmx";
        if (u.contains("opr/") || u.contains("opera")) return "com.opera.browser";
        if (u.contains("firefox/")) return "org.mozilla.firefox";
        if (u.contains("brave")) return "com.brave.browser";
        if (u.contains("; wv)")) return null; // a page inside some other app
        if (u.contains("chrome/")) return "com.android.chrome";
        return null;
    }
}
