package com.familymdm.agent;

import android.accessibilityservice.AccessibilityService;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.view.accessibility.AccessibilityNodeInfo;
import android.widget.Toast;

import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * The daily time per site ("YouTube 2 hours a day") in other browsers: Chrome, Samsung Internet, Firefox, Edge,
 * Brave and Opera. Our own Browser counts it itself; these show their address in their address bar, which the
 * accessibility service reads (the same way other parental-control apps do it). While such a browser is on screen
 * with a limited site open, every 5 seconds count; when the day's time is used up the phone goes to the home screen
 * with a "Time is up" message, each time that site comes back. Shares the allowance with our Browser and the YouTube icon.
 */
final class BrowserSites {
    private BrowserSites() {}

    private static final Map<String, String[]> BARS = new HashMap<>();
    static {
        BARS.put("com.android.chrome", new String[]{"com.android.chrome:id/url_bar"});
        BARS.put("com.chrome.beta", new String[]{"com.chrome.beta:id/url_bar"});
        BARS.put("com.sec.android.app.sbrowser", new String[]{"com.sec.android.app.sbrowser:id/location_bar_edit_text"});
        BARS.put("org.mozilla.firefox", new String[]{"org.mozilla.firefox:id/mozac_browser_toolbar_url_view", "org.mozilla.firefox:id/url_bar_title"});
        BARS.put("com.microsoft.emmx", new String[]{"com.microsoft.emmx:id/url_bar"});
        BARS.put("com.brave.browser", new String[]{"com.brave.browser:id/url_bar"});
        BARS.put("com.opera.browser", new String[]{"com.opera.browser:id/url_field"});
    }

    private static volatile String curPkg, curHost;
    private static long lastLook, lastNote;
    private static final Handler main = new Handler(Looper.getMainLooper());
    private static Runnable tick;

    /** The site the browser in front shows, read from its address bar now (for remote control), or null. */
    static String hostNow(AccessibilityService s) {
        try {
            AccessibilityNodeInfo root = s.getRootInActiveWindow();
            if (root == null || root.getPackageName() == null) return null;
            String pkg = root.getPackageName().toString();
            if (!isBrowser(pkg)) return null;
            for (String id : BARS.get(pkg)) {
                List<AccessibilityNodeInfo> found = root.findAccessibilityNodeInfosByViewId(id);
                if (found == null || found.isEmpty()) continue;
                CharSequence t = found.get(0).getText();
                return hostOf(t == null ? null : t.toString());
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    static boolean isBrowser(String pkg) {
        return pkg != null && BARS.containsKey(pkg);
    }

    /** The site the browser in front stands on, as its address bar says; null while an address is being typed, and in a browser we cannot read. */
    static String siteShown(AccessibilityService s) {
        try {
            AccessibilityNodeInfo root = s.getRootInActiveWindow();
            if (root == null || root.getPackageName() == null || !isBrowser(root.getPackageName().toString())) return null;
            for (String id : BARS.get(root.getPackageName().toString())) {
                List<AccessibilityNodeInfo> found = root.findAccessibilityNodeInfosByViewId(id);
                if (found == null || found.isEmpty()) continue;
                CharSequence t = found.get(0).getText();
                return t == null || found.get(0).isFocused() ? null : hostOf(t.toString());
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    /**
     * Does the browser in front show its own "no such site" page for this site? For a browser whose address bar cannot be read (its parts are named
     * differently in another version). The browser's own code for it is the same in every language; an allowed page with a refused ad in it has none.
     */
    static boolean noSuchSite(AccessibilityService s, String host) {
        try {
            AccessibilityNodeInfo root = s.getRootInActiveWindow();
            if (host == null || root == null || root.getPackageName() == null || !isBrowser(root.getPackageName().toString())) return false;
            for (String id : BARS.get(root.getPackageName().toString())) {
                List<AccessibilityNodeInfo> bar = root.findAccessibilityNodeInfosByViewId(id);
                if (bar != null && !bar.isEmpty() && bar.get(0).isFocused()) return false; // the next address is being typed
            }
            boolean code = false;
            for (String c : new String[]{"DNS_PROBE_FINISHED_NXDOMAIN", "ERR_NAME_NOT_RESOLVED"}) {
                List<AccessibilityNodeInfo> found = root.findAccessibilityNodeInfosByText(c);
                code |= found != null && !found.isEmpty();
            }
            if (!code) return false;
            List<AccessibilityNodeInfo> named = root.findAccessibilityNodeInfosByText(host);
            return named != null && !named.isEmpty();
        } catch (Exception e) {
            return false;
        }
    }

    /**
     * The YouTube apps: their time counts as time on youtube.com, so one allowance ("YouTube 2 hours a day") covers the app,
     * Morphe/ReVanced YouTube, our YouTube icon, our Browser and every browser. YouTube Music and YouTube Kids are not in it.
     */
    static final java.util.Set<String> YOUTUBE_APPS = new java.util.HashSet<>(java.util.Arrays.asList(
            "com.google.android.youtube", "app.morphe.android.youtube", "app.revanced.android.youtube", "com.vanced.android.youtube"));

    private static boolean counted(String pkg) {
        return isBrowser(pkg) || (pkg != null && YOUTUBE_APPS.contains(pkg));
    }

    /** Called with the service's screen events: remembers which site the browser on screen shows. */
    static void look(AccessibilityService s, String pkg, boolean newScreen) {
        if (pkg != null && YOUTUBE_APPS.contains(pkg)) {
            curPkg = pkg;
            curHost = "youtube.com";
            if (newScreen && SiteTime.limits(s).length() > 0) check(s, curHost);
            return;
        }
        if (!isBrowser(pkg)) {
            if (newScreen && pkg != null && !pkg.equals(s.getPackageName()) && !pkg.startsWith("com.android.systemui")) {
                curPkg = pkg;
                curHost = null; // another app is in front: nothing counts
            }
            return;
        }
        long now = System.currentTimeMillis();
        if (!newScreen && now - lastLook < 1500) return;
        lastLook = now;
        if (SiteTime.limits(s).length() == 0 && !SiteSchedules.any(s)) return;
        try {
            AccessibilityNodeInfo root = s.getRootInActiveWindow();
            if (root == null) return;
            for (String id : BARS.get(pkg)) {
                List<AccessibilityNodeInfo> found = root.findAccessibilityNodeInfosByViewId(id);
                if (found == null || found.isEmpty()) continue;
                CharSequence t = found.get(0).getText();
                if (found.get(0).isFocused()) return; // being typed in: not an address yet
                String url = t == null ? null : t.toString();
                enforceSafeSearch(s, pkg, url, found.get(0));
                String host = hostOf(url);
                if (host != null) {
                    curPkg = pkg;
                    curHost = host;
                    if (newScreen) check(s, host);
                }
                return;
            }
        } catch (Exception ignored) {
        }
    }

    private static long lastSafeRedirect;

    private static void enforceSafeSearch(AccessibilityService s, String pkg, String url, AccessibilityNodeInfo bar) {
        if (url == null || !Agent.prefs(s).getBoolean("safesearch", false)) return;
        long now = System.currentTimeMillis();
        if (now - lastSafeRedirect < 3000) return;
        String safe = com.familymdm.agent.sitepolicy.ChromeSafe.enforceSafe(url);
        if (safe == null) return;
        lastSafeRedirect = now;
        try {
            android.os.Bundle args = new android.os.Bundle();
            args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, safe);
            bar.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args);
            bar.performAction(AccessibilityNodeInfo.ACTION_CLICK);
        } catch (Exception ignored) {
        }
    }

    private static String hostOf(String text) {
        if (text == null) return null;
        String t = text.trim().toLowerCase(Locale.ROOT);
        if (t.isEmpty() || t.contains(" ")) return null;
        int scheme = t.indexOf("://");
        if (scheme >= 0) t = t.substring(scheme + 3);
        int cut = t.length();
        for (char ch : new char[]{'/', '?', '#', ':'}) {
            int i = t.indexOf(ch);
            if (i >= 0 && i < cut) cut = i;
        }
        t = t.substring(0, cut);
        if (t.startsWith("www.")) t = t.substring(4);
        return t.contains(".") ? t : null;
    }

    /** Starts the 5-second count (once, from the service). */
    static void start(final AccessibilityService s) {
        if (tick != null) return;
        tick = new Runnable() {
            @Override
            public void run() {
                try {
                    String host = curHost;
                    if (host != null && counted(curPkg) && screenOn(s)) {
                        if (SiteTime.limits(s).length() > 0) SiteTime.add(s, host, 5000);
                        if (SiteTime.limits(s).length() > 0 || SiteSchedules.any(s)) check(s, host);
                    }
                } catch (Exception ignored) {
                }
                main.postDelayed(this, 5000);
            }
        };
        main.postDelayed(tick, 5000);
    }

    static void stop() {
        if (tick != null) main.removeCallbacks(tick);
        tick = null;
    }

    private static void check(AccessibilityService s, String host) {
        // Website hours first (closed at this hour), then the day's time for the site.
        String closed = SiteSchedules.closedNow(s, host);
        if (closed == null && !SiteTime.exhausted(s, host)) return;
        // Another page comes in front in the browser first: with Home alone the closed site was still there the next time the browser opened, so it
        // could not be used for anything else either. (The same tab each time: a browser keeps one for each app that asks.)
        String browser = curPkg;
        if (isBrowser(browser) && !host.equals("google.com") && !host.endsWith(".google.com")) {
            try {
                s.startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse("https://www.google.com/")).setPackage(browser)
                        .putExtra(android.provider.Browser.EXTRA_APPLICATION_ID, s.getPackageName())
                        .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK | android.content.Intent.FLAG_ACTIVITY_NO_ANIMATION));
            } catch (Exception ignored) {
            }
        }
        s.performGlobalAction(AccessibilityService.GLOBAL_ACTION_HOME);
        long now = System.currentTimeMillis();
        if (now - lastNote > 4000) {
            lastNote = now;
            if (closed != null) {
                final String text = "Closed right now. " + closed;
                main.post(() -> Say.it(s.getApplicationContext(), text, true));
            } else {
                TimeUpActivity.show(s, host); // full screen: "Your time is up. Please ask a parent to give more."
            }
        }
        curHost = null;
    }

    private static boolean screenOn(AccessibilityService s) {
        try {
            return s.getSystemService(PowerManager.class).isInteractive();
        } catch (Exception e) {
            return false;
        }
    }
}
