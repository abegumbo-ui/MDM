package com.familymdm.agent;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Installing an app from a file (an APK): the person does it alone, the parent says yes first, or not at all. The first is simply a phone without
 * the "unknown sources" lock; with the lock a file comes to LockGuard (InstallCatcherActivity), which asks, or with fileNoAsk only says no.
 */
final class AppFiles {
    private AppFiles() {}

    static final String SELF = "self", ASK = "ask", OFF = "off";

    static String mode(Context c) {
        try {
            JSONObject p = new JSONObject(Agent.prefs(c).getString("policy", "{}"));
            JSONArray r = p.optJSONArray("restrictions");
            boolean locked = false;
            for (int i = 0; r != null && i < r.length(); i++) {
                String s = r.optString(i);
                if ("no_install_apps".equals(s)) return OFF;
                if (s.startsWith("no_install_unknown_sources")) locked = true;
            }
            return !locked ? SELF : p.optBoolean("fileNoAsk", false) ? OFF : ASK;
        } catch (Exception e) {
            return ASK;
        }
    }

    /** Is there a line for it on this phone's pages? */
    static boolean shown(Context c) {
        return !OFF.equals(mode(c)) && UserActivity.menuOn(c, "install");
    }
}
