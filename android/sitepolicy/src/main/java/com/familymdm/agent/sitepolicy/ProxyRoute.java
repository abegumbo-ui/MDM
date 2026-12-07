package com.familymdm.agent.sitepolicy;

/**
 * What the inspection proxy does with one connection, the way filter companies do it: only browsers are looked inside.
 * Every other app is judged by the name of the site it connects to and is never opened up, because apps such as
 * WhatsApp only accept their own certificate and break when anything else is handed to them (picture uploads stuck on
 * "Retry", found on the S25). An app set to "Not filtered" is not checked at all.
 *
 * Plain function so it is checked on a computer. See ProxyRouteCheck.
 */
public final class ProxyRoute {
    private ProxyRoute() {}

    /** Open the connection and apply page rules (browsers only). */
    public static final int INSPECT = 0;
    /** Pass it through untouched, but refuse a site that is blocked for this app (by its name, like the name filter). */
    public static final int NAME_ONLY = 1;
    /** Pass it through untouched with no check: an app set to "Not filtered". */
    public static final int FREE = 2;

    /**
     * @param pkg          the app that opened the connection, or null when it could not be told
     * @param isBrowser    pkg is a web browser (an app that opens any web link)
     * @param notFiltered  pkg is set to "Not filtered" on the dashboard
     * @param isSelf       pkg is LockGuard itself (its own Browser goes through here)
     * @param userAgent    the User-Agent the connection request carried, may be null
     * @param tunnelUp     the phone's filter tunnel is running. Android only names the app behind a connection for apps that go
     *                     through that tunnel, and every browser does; so while it runs, an app that cannot be named is one
     *                     set to "Not filtered" (left out of the tunnel). Found on the S25: Gboard's voice typing, Not filtered,
     *                     came back unnamed, called itself a browser and was opened up, which Google refuses.
     */
    public static int decide(String pkg, boolean isBrowser, boolean notFiltered, boolean isSelf, String userAgent, boolean tunnelUp) {
        boolean downloader = appDownloader(userAgent);
        if (pkg != null) {
            if (notFiltered) return FREE;
            if (isSelf) return downloader ? FREE : INSPECT; // LockGuard's own downloads vs. its own Browser
            if (isBrowser && !downloader) return INSPECT;
            return NAME_ONLY;
        }
        if (tunnelUp) return FREE;
        // The app could not be told and the tunnel is off: only something that calls itself a web browser is opened.
        return browserEngine(userAgent) && !downloader ? INSPECT : NAME_ONLY;
    }

    /** Android's built-in downloader, OkHttp or plain Java: an app's own client, never a browser. */
    public static boolean appDownloader(String ua) {
        if (ua == null) return false;
        String u = ua.trim().toLowerCase(java.util.Locale.ROOT);
        return u.startsWith("dalvik/") || u.startsWith("okhttp/") || u.startsWith("java/");
    }

    /** Every browser engine (Chrome, Samsung Internet, Edge, Firefox, web pages in apps) introduces itself as "Mozilla/...". */
    public static boolean browserEngine(String ua) {
        return ua != null && ua.trim().startsWith("Mozilla/");
    }
}
