package com.familymdm.agent;

import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;

import com.familymdm.agent.sitepolicy.AdultName;
import com.familymdm.agent.sitepolicy.AppHosts;
import com.familymdm.agent.sitepolicy.BadSearch;

import org.json.JSONObject;

import java.io.InputStream;
import java.util.Enumeration;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

/**
 * Porn through an app, while adult sites are closed on this phone. The filter already refuses every app those sites; this finds the app itself. A new app
 * that did not come from an app store is looked into: is it called that, or are such sites written inside it? Then it is closed and the parent decides.
 * And any app that keeps asking for such sites is reported once a day.
 */
final class AppCheck {
    private AppCheck() {}

    private static final Set<String> STORES = new HashSet<>(java.util.Arrays.asList("com.android.vending", "com.sec.android.app.samsungapps", "com.amazon.venezia"));
    private static final ExecutorService LOOK = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "mdm-app-check");
        t.setDaemon(true);
        t.setPriority(Thread.MIN_PRIORITY);
        return t;
    });

    static void later(Context c, final String pkg) {
        final Context app = c.getApplicationContext();
        LOOK.execute(() -> {
            try {
                String why = why(app, pkg);
                if (why == null || !PolicyApplier.hold(app, pkg, why)) return;
                AgentService.requestSync();
            } catch (Throwable ignored) {
            }
        });
    }

    /** Why this app is one for porn, in words for the parent; null when nothing says so. */
    private static String why(Context c, String pkg) throws Exception {
        if (pkg.startsWith("com.familymdm.") || Protection.paused(c) || !WebFilter.closes(c, "adult")) return null;
        PackageManager pm = c.getPackageManager();
        ApplicationInfo ai = pm.getApplicationInfo(pkg, 0);
        if ((ai.flags & ApplicationInfo.FLAG_SYSTEM) != 0) return null;
        String label = String.valueOf(ai.loadLabel(pm)), turned = turned(pkg);
        if (BadSearch.isPorn(label) || AdultName.says(turned)) return "its name says it is for adults only";
        if (STORES.contains(String.valueOf(pm.getInstallerPackageName(pkg)))) return null; // app stores do not take such apps
        Set<String> names = AppHosts.names();
        look(ai.sourceDir, names);
        if (ai.splitSourceDirs != null) for (String s : ai.splitSourceDirs) look(s, names);
        int adult = 0;
        for (String h : names) if ("adult".equals(WebFilter.blockingList(c, h))) adult++;
        return AppHosts.madeFor(adult, names.size()) ? adult + (adult == 1 ? " adult site is" : " adult sites are") + " written inside it" : null;
    }

    /** com.site.app as a website would be called: app.site.com. */
    private static String turned(String pkg) {
        String[] p = pkg.split("\\.");
        StringBuilder s = new StringBuilder();
        for (int i = p.length - 1; i >= 0; i--) s.append(p[i]).append(i > 0 ? "." : "");
        return s.toString();
    }

    private static void look(String apk, Set<String> names) {
        try (ZipFile z = new ZipFile(apk)) {
            for (Enumeration<? extends ZipEntry> e = z.entries(); e.hasMoreElements() && names.size() < 5000; ) {
                ZipEntry f = e.nextElement();
                String n = f.getName();
                boolean code = n.endsWith(".dex") || n.equals("resources.arsc") || n.endsWith("/libapp.so") || n.startsWith("assets/") && n.matches(".*\\.(?:js|json|html?|bundle|txt|xml|properties)");
                if (!code || f.getSize() > 80_000_000L) continue;
                try (InputStream in = z.getInputStream(f)) {
                    AppHosts.collect(in, names, 5000);
                }
            }
        } catch (Exception ignored) {
            // an app that cannot be read says nothing
        }
    }

    private static final Map<String, Set<String>> REFUSED = new ConcurrentHashMap<>();
    private static volatile int day;

    /** The filter just refused this app a site. Three different porn sites on one day are worth telling the parent; a browser is where people type them, and has its own log. */
    static void refused(Context c, String pkg, String host) {
        if (pkg == null || host == null || BrowserSites.isBrowser(pkg) || pkg.equals(c.getPackageName())) return;
        if (!"adult".equals(WebFilter.blockingList(c, host))) return;
        int today = (int) (System.currentTimeMillis() / 86_400_000L);
        if (today != day) {
            day = today;
            REFUSED.clear();
        }
        Set<String> s = REFUSED.computeIfAbsent(pkg, k -> ConcurrentHashMap.newKeySet());
        if (s.size() >= 3 || !s.add(host) || s.size() < 3) return;
        String label = MyAppsActivity.labelOf(c.getPackageManager(), pkg);
        Agent.addEvent(c, "security", (label == null ? pkg : label) + " keeps trying to open adult sites. They were blocked; you may want to close the app itself");
        AgentService.requestSync();
    }

    /** What the dashboard says next to an app that waits: {package: why}. */
    static void remember(Context c, String pkg, String why) {
        try {
            JSONObject o = new JSONObject(Agent.prefs(c).getString("heldWhy", "{}"));
            Agent.prefs(c).edit().putString("heldWhy", o.put(pkg, why).toString()).apply();
        } catch (Exception ignored) {
        }
    }

    static JSONObject reasons(Context c) {
        JSONObject out = new JSONObject();
        try {
            JSONObject o = new JSONObject(Agent.prefs(c).getString("heldWhy", "{}"));
            for (String p : Agent.getSet(c, "storeHeld")) if (o.has(p)) out.put(p, o.optString(p));
        } catch (Exception ignored) {
        }
        return out;
    }
}
