package com.familymdm.agent;

import android.content.Context;
import android.content.pm.PackageManager;

import com.familymdm.agent.sitepolicy.CertRefusals;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Set;

/**
 * Browsers that do not take the filter's certificate. Firefox keeps a list of its own and has no switch for it: nothing opens in it on a phone
 * with Inspection, and every page only says "secure connection". Such a browser shows LockGuard's own page instead ("Firefox doesn't work
 * here"), and the dashboard names it. Found out by itself, for any browser (see CertRefusals), and tried again after an update or a day.
 */
final class BrowserCheck {
    private BrowserCheck() {}

    private static final String PREF = "noCertBrowsers"; // {package: {t: its version on the phone, at: when it was found out}}
    private static final long AGAIN_MS = 24 * 60 * 60_000L;
    private static final CertRefusals SEEN = new CertRefusals();
    /** Known to take it; a page about them could only be a mistake. */
    private static final Set<String> FINE = new HashSet<>(Arrays.asList("com.android.chrome", "com.sec.android.app.sbrowser", "com.familymdm.browser", "com.familymdm.agent"));

    /** A browser took or refused the certificate for one site. */
    static void shake(Context c, String pkg, String host, boolean took) {
        if (pkg == null || FINE.contains(pkg)) return;
        if (took) {
            if (SEEN.took(pkg) && drop(c, pkg)) AgentService.requestSync();
            return;
        }
        if (!SEEN.refused(pkg, host)) return;
        try {
            JSONObject m = map(c);
            m.put(pkg, new JSONObject().put("t", version(c, pkg)).put("at", System.currentTimeMillis()));
            Agent.prefs(c).edit().putString(PREF, m.toString()).apply();
        } catch (Exception ignored) {
        }
        String label = MyAppsActivity.labelOf(c.getPackageManager(), pkg);
        Agent.addEvent(c, "app", (label == null ? pkg : label) + " does not take the filter's certificate, so no website opens in it");
        AgentService.requestSync();
        BlockAccessibilityService.browserFoundOut(pkg);
    }

    /** No website opens in this browser on this phone. */
    static boolean useless(Context c, String pkg) {
        if (pkg == null || !TlsInspection.running() || Agent.prefs(c).getString(PREF, "{}").length() < 5 || Protection.skips(c, pkg)) return false;
        JSONObject o = map(c).optJSONObject(pkg);
        if (o == null) return false;
        if (System.currentTimeMillis() - o.optLong("at") < AGAIN_MS && o.optLong("t") == version(c, pkg)) return true;
        SEEN.forget(pkg);
        drop(c, pkg);
        return false;
    }

    /** It was put on or updated. */
    static void changed(Context c, String pkg) {
        SEEN.forget(pkg);
        drop(c, pkg);
    }

    static JSONArray report(Context c) {
        JSONArray out = new JSONArray();
        for (Iterator<String> it = map(c).keys(); it.hasNext(); ) {
            String p = it.next();
            if (useless(c, p)) out.put(p);
        }
        return out;
    }

    private static synchronized boolean drop(Context c, String pkg) {
        JSONObject m = map(c);
        if (m.remove(pkg) == null) return false;
        Agent.prefs(c).edit().putString(PREF, m.toString()).apply();
        return true;
    }

    private static JSONObject map(Context c) {
        try {
            return new JSONObject(Agent.prefs(c).getString(PREF, "{}"));
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    private static long version(Context c, String pkg) {
        try {
            return c.getPackageManager().getPackageInfo(pkg, PackageManager.MATCH_UNINSTALLED_PACKAGES).lastUpdateTime;
        } catch (Exception e) {
            return 0;
        }
    }
}
