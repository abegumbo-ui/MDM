package com.familymdm.agent;

import android.content.Context;
import android.content.SharedPreferences;

import com.familymdm.agent.sitepolicy.AiSite;

import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** AI websites no list has yet, while "AI" is one of the kinds of websites the parent closed: by the name (AiSite), and by the front page (read by PageLook). Only in browsers. */
final class AiLook {
    private AiLook() {}

    private static final long KEEP_MS = 60L * 24 * 3600_000;
    private static volatile Map<String, Long> closed; // site -> until when

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("aiLook", Context.MODE_PRIVATE);
    }

    private static Map<String, Long> closed(Context c) {
        Map<String, Long> m = closed;
        if (m != null) return m;
        synchronized (AiLook.class) {
            if (closed == null) {
                m = new ConcurrentHashMap<>();
                long now = System.currentTimeMillis();
                for (Map.Entry<String, ?> e : prefs(c).getAll().entrySet()) if (e.getValue() instanceof Long && (Long) e.getValue() > now) m.put(e.getKey(), (Long) e.getValue());
                closed = m;
            }
            return closed;
        }
    }

    private static String clean(String host) {
        String h = host.toLowerCase(Locale.ROOT);
        if (h.endsWith(".")) h = h.substring(0, h.length() - 1);
        return h.startsWith("www.") ? h.substring(4) : h;
    }

    static boolean on(Context c) {
        return WebFilter.closes(c, "ai");
    }

    /** An AI by its name or by its page? Asked while "AI" is closed. */
    static boolean known(Context c, String host) {
        if (host == null) return false;
        if (AiSite.says(host)) return true;
        Map<String, Long> m = closed(c);
        if (!m.isEmpty()) for (String h = clean(host); h.indexOf('.') > 0; h = h.substring(h.indexOf('.') + 1)) if (m.containsKey(h)) return true;
        return false;
    }

    /** Is this one to look at? Not a well-known site (the list has those), and nothing the parent opened. */
    static boolean judges(Context c, String host) {
        return host != null && on(c) && Agent.prefs(c).getBoolean("pageLook", true) && !Protection.paused(c) && !WebFilter.wellKnown(c, host)
                && !com.familymdm.agent.sitepolicy.ConnectivityProbe.isProbeHost(host.toLowerCase(Locale.ROOT))
                && !DnsAllowlist.allows(c, host) && !DashboardHost.isDashboardHost(c, host) && !BrowserCategoryFilter.approvedSite(c, host);
    }

    static void close(Context c, String host) {
        String h = clean(host);
        Map<String, Long> m = closed(c);
        if (m.size() >= 1500) return;
        long until = System.currentTimeMillis() + KEEP_MS;
        if (m.put(h, until) != null) return;
        prefs(c).edit().putLong(h, until).apply();
        Agent.addEvent(c, "restriction", "Closed " + h + ": its own page says it is an AI. No list has it yet.");
        AgentService.requestSync();
    }
}
