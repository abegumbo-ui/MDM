package com.familymdm.agent;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;

/**
 * Our page for a closed website in a browser that does not go through Inspection. There the filter can only say "no such site", and the browser shows its own
 * puzzling error. So when a browser was refused a name, a look at its address bar: if the site it shows is a closed one, our page comes over the browser.
 * Nothing on the way of a page that is allowed: an ad or a picture that is refused is not in the address bar.
 */
final class SiteShut {
    private SiteShut() {}

    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static final long LOOK_MS = 5000; // a browser asks a few times before it gives up and shows its error
    private static volatile long lookUntil;
    private static boolean looking;
    private static String shown = "";
    private static long shownAt, toldAt;
    private static volatile String lastRefused;

    /** The filter refused this name to this app (null: it could not tell which one). Any thread. */
    static void refused(Context c, String pkg) {
        refused(c, pkg, null);
    }

    /** host: the name that was refused, for a browser whose address bar cannot be read. */
    static void refused(Context c, String pkg, String host) {
        if (pkg != null && !BrowserSites.isBrowser(pkg)) return;
        if (host != null) lastRefused = host.toLowerCase(java.util.Locale.ROOT);
        lookUntil = SystemClock.elapsedRealtime() + LOOK_MS;
        MAIN.post(() -> {
            if (looking) return;
            looking = true;
            MAIN.postDelayed(LOOK, 120);
        });
    }

    private static final Runnable LOOK = new Runnable() {
        @Override
        public void run() {
            BlockAccessibilityService s = BlockAccessibilityService.running();
            long now = SystemClock.elapsedRealtime();
            if (s == null || now > lookUntil || !look(s, now)) {
                looking = false;
                return;
            }
            MAIN.postDelayed(this, 200);
        }
    };

    /** True: look again in a moment. */
    private static boolean look(BlockAccessibilityService s, long now) {
        String host = BrowserSites.siteShown(s);
        if (host == null) {
            String r = lastRefused;
            if (r == null || !BrowserSites.noSuchSite(s, r)) return true; // still being typed, or the page is on its way
            host = r.startsWith("www.") ? r.substring(4) : r;
        }
        if (host.equals(shown) && now - shownAt < 2500) return false;
        String why = why(s, host);
        if (why == null) return true;
        shown = host;
        shownAt = now;
        AppBlockedActivity.site(s, host, why);
        MAIN.postDelayed(() -> {
            long at = SystemClock.elapsedRealtime();
            if (!BrowserSites.isBrowser(s.frontApp()) || toldAt != 0 && at - toldAt < 3600_000L) return;
            toldAt = at; // written down, so that it can be seen on the dashboard why a phone shows the browser's own error
            Agent.addEvent(s, "warning", "A closed site was refused, but our page did not come over the browser.");
        }, 2000);
        return false;
    }

    /** Why this site is closed on this phone, in a word or two for the page; null when it is not. */
    private static String why(Context c, String host) {
        String w = BrowserCategoryFilter.refusal(c, host);
        return w != null ? w : TlsInspection.hostRuleRefusal(c, host, null);
    }
}
