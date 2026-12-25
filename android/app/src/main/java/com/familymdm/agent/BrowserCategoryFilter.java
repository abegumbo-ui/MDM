package com.familymdm.agent;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;

import com.familymdm.agent.sitepolicy.CategoryFilterRules;
import com.familymdm.agent.sitepolicy.SitePolicy;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Applies the browser filter level (Moderate / Strict) to the whole phone through the DNS/TLS filter
 * (DnsFilterVpnService and TcpRelay), so it covers Chrome, Firefox, Samsung Internet and the rest,
 * not only our own browsers, and needs no certificate.
 *
 * It uses the same compact category lists the Browser app uses (WebFilter downloads and verifies
 * them). The rule itself lives in CategoryFilterRules; this class supplies its inputs.
 *
 * What it can and cannot do, honestly:
 *  - It sees the name of a site (a DNS lookup, or the name in the secure-connection hello), never
 *    the page. So it blocks whole sites by category, not parts of a page.
 *  - If a browser looks sites up through its own encrypted DNS, the lookup is not seen; the
 *    secure-connection name still is (unless the site hides it), and QUIC is dropped while this is
 *    on so browsers fall back to the kind of connection the filter can see.
 *  - Until the lists are downloaded and verified it blocks nothing (it cannot fail closed without
 *    cutting off the whole phone's internet).
 */
final class BrowserCategoryFilter {
    private BrowserCategoryFilter() {}

    private static final long BROWSER_LIST_TTL_MS = 10 * 60 * 1000;
    private static Set<String> browsers;
    private static long browsersAt;
    private static String sitesPolicyRef;
    private static List<SitePolicy.Site> sites = new ArrayList<>();

    private static boolean on(Context c) {
        return !"off".equals(WebFilter.tier(c)) && WebFilter.active(c);
    }

    /** Should this host be refused for this app? `pkg` may be null when the app is not known. */
    static boolean blocks(Context c, String pkg, String host) {
        if (approvedOnlyBlocks(c, pkg, host)) return true;
        if (host == null || "off".equals(WebFilter.tier(c)) || !WebFilter.active(c)) return false;
        boolean core = WebFilter.blocksCore(c, host);
        // An app that breaks with ads blocked (chosen on the dashboard) gets its ad servers; nothing else is let through.
        if (core && Protection.adsAllowedFor(c, pkg) && WebFilter.blockedOnlyAsAd(c, host)) return false;
        // A website's own address (phonearena.com, www.phonearena.com) that is on the ad list only, opened in a browser (or by an app the phone could not tell, as when the phone itself looks the name up for one): that
        // is the page itself, not an ad server, so it opens. Ad lists carry whole sites by mistake; ad servers are their
        // sub-addresses (ads.example.com, pagead2.googlesyndication.com) and those stay blocked.
        if (core && (pkg == null || isBrowser(c, pkg)) && WebFilter.blockedOnlyAsAd(c, host)) {
            String root = rootOf(host);
            long now = System.currentTimeMillis();
            if (siteRoot(host)) {
                if (root != null) OPENED.put(root, now);
                return false;
            }
            // Its pictures, styles and scripts (i-cdn.site.com...) open too, for a while after the site itself was opened.
            // Ad networks nobody opens as a page (doubleclick.net) never get here, so they stay blocked.
            Long at = root == null ? null : OPENED.get(root);
            if (at != null && now - at < 30 * 60 * 1000L) return false;
        }        boolean social = !core && WebFilter.blocksSocial(c, host);
        if (!core && !social) return false;
        return CategoryFilterRules.blocks(approvedSite(c, host), core, social, browses(c, pkg));
    }

    /** A browser, or Android's downloader while an app without internet is on the phone: it fetches for whoever asks, so it only opens what a browser could. */
    private static boolean browses(Context c, String pkg) {
        return isBrowser(c, pkg) || (AppOrigin.DOWNLOADER.equals(pkg) && AppOrigin.anyClosed(c));
    }

    /** Sites on the ad list that a browser opened as a page, and when (see blocks()). */
    private static final java.util.concurrent.ConcurrentHashMap<String, Long> OPENED = new java.util.concurrent.ConcurrentHashMap<>();

    /** "i-cdn.site.com" -> "site.com", "a.b.site.co.uk" -> "site.co.uk"; null for something that is not a name. */
    static String rootOf(String host) {
        if (host == null) return null;
        String h = host.toLowerCase(java.util.Locale.ROOT);
        if (h.endsWith(".")) h = h.substring(0, h.length() - 1);
        String[] p = h.split("\\.");
        if (p.length < 2) return null;
        boolean twoPart = p.length >= 3 && p[p.length - 1].length() == 2 && p[p.length - 2].matches("co|com|org|net|gov|ac|edu|ne|or");
        int keep = twoPart ? 3 : 2;
        StringBuilder b = new StringBuilder();
        for (int i = p.length - keep; i < p.length; i++) b.append(i > p.length - keep ? "." : "").append(p[i]);
        return b.toString();
    }
    /** A website's own address: "site.com", "www.site.com", "site.co.uk" or "www.site.co.uk" (not "ads.site.com"). */
    static boolean siteRoot(String host) {
        if (host == null) return false;
        String h = host.toLowerCase(java.util.Locale.ROOT);
        if (h.endsWith(".")) h = h.substring(0, h.length() - 1);
        if (h.startsWith("www.")) h = h.substring(4);
        String[] p = h.split("\\.");
        if (p.length == 2) return !p[0].isEmpty();
        // two-part endings such as co.uk, com.au, org.il
        return p.length == 3 && p[2].length() == 2 && p[1].matches("co|com|org|net|gov|ac|edu|ne|or");
    }

    /**
     * A request that came through the Agent's inspection proxy. Only browsers (and web views) send their traffic there, and the proxy looks the
     * site up itself (as the Agent), so the DNS filter never sees which browser asked: everything a browser may not open is refused here too.
     */
    static boolean blocksViaProxy(Context c, String host) {
        return refusalViaProxy(c, host) != null;
    }

    /** Why a request through the proxy is refused, in words for the blocked page; null when it is allowed. */
    static String refusalViaProxy(Context c, String host) {
        return refusal(c, host, true);
    }

    /** The same from what the phone knows already, without asking anybody. */
    static String refusal(Context c, String host) {
        return refusal(c, host, false);
    }

    private static String refusal(Context c, String host, boolean ask) {
        if (host == null || Protection.paused(c)) return null;
        String h = host.toLowerCase(java.util.Locale.ROOT);
        // Android's own internet check must always get through, or every Wi-Fi says "Sign in to the network" (see ConnectivityProbe).
        if (com.familymdm.agent.sitepolicy.ConnectivityProbe.isProbeHost(h)) return null;
        if (approvedOnly(c)) {
            for (String p : PAGE_PARTS) if (h.equals(p) || h.endsWith("." + p)) return null;
            return !approvedSite(c, h) && !DnsAllowlist.allows(c, h) ? "Only the sites that were approved open on this phone." : null;
        }
        if ("off".equals(WebFilter.tier(c)) || !WebFilter.active(c)) return null;
        if (ask && FamilyDns.closes(c, h) && !WebFilter.blocksCore(c, h)) return "This site is closed on this phone."; // harmful (what is adult is known from here on)
        boolean core = WebFilter.blocksCore(c, h);
        boolean browserOnly = !core && WebFilter.blocksSocial(c, h);
        if (!core && !browserOnly) return null;
        if (approvedSite(c, h) || DnsAllowlist.allows(c, h)) return null;
        String kind = WebFilter.listWords(WebFilter.blockingList(c, h));
        // A child reads this: the kind in a word or two, and nothing about where it can be changed. (BlockedPage leaves the second one out.)
        return kind != null ? kind.substring(0, 1).toUpperCase(java.util.Locale.ROOT) + kind.substring(1) + "." : "This site is closed on this phone.";
    }

    /** True when the app's connections need identifying (only Strict's social rule depends on which app it is). */
    static boolean needsUid(Context c) {
        if (approvedOnly(c)) return true;
        return WebFilter.active(c) && (WebFilter.tier(c).startsWith("strict") || WebFilter.hasBrowserOnly(c));
    }

    /** Does anything on this phone go by a site's name right now? Then nobody may look names up past the filter. */
    static boolean byName(Context c) {
        return !Protection.paused(c) && (on(c) || approvedOnly(c) || !DnsBlocklist.list(c).isEmpty() || !BlockedWords.list(c).isEmpty() || SiteSchedules.any(c) || AppSiteBlocks.any(c) || YoutubeOnly.on(c)
                || Agent.prefs(c).getBoolean("safeSearch", false) || !"off".equals(Agent.prefs(c).getString("youtubeDns", "off")));
    }

    /**
     * QUIC (UDP 443) hides the site name from the filter, so it is dropped whenever a rule goes by site name: category
     * filtering, approved sites only, the block list, blocked words, website hours, sites blocked in single apps. Browsers
     * then use the ordinary secure connection, whose site name the filter checks. Without this a browser that still knew
     * a site's address (Chrome keeps its own) opened a blocked site over QUIC: seen on the A16 with website hours.
     */
    static boolean blockQuic(Context c) {
        long now = System.currentTimeMillis();
        if (now - quicAt < 2000) return quicVal; // asked for every QUIC packet: worked out at most every 2 seconds
        boolean v = on(c) || approvedOnly(c) || !DnsBlocklist.list(c).isEmpty() || !BlockedWords.list(c).isEmpty()
                || SiteSchedules.any(c) || AppSiteBlocks.any(c) || YoutubeOnly.on(c) || TlsInspection.running(); // it cannot be looked inside either
        quicVal = v;
        quicAt = now;
        return v;
    }

    private static volatile long quicAt;
    private static volatile boolean quicVal;

    // ---- "Approved sites only" in every browser ----

    private static boolean approvedOnly(Context c) {
        return Agent.prefs(c).getBoolean("approvedOnlyBrowsers", false);
    }

    /** What every web page needs to show (fonts, scripts, pictures from the big content networks), and the browsers' own update and safety checks. */
    private static final String[] PAGE_PARTS = {"gstatic.com", "googleapis.com", "cdnjs.cloudflare.com", "jsdelivr.net", "unpkg.com",
            "cloudfront.net", "akamaihd.net", "akamaized.net", "fastly.net", "bootstrapcdn.com", "jquery.com"};

    /**
     * "Approved sites only": Chrome, Samsung Internet, Edge, Firefox and every other browser open only the
     * approved sites (whole sites on the allowed list, and the phone's own allow list), the same as our
     * Browser. Our Browser and this app decide by page themselves; other apps are not affected.
     */
    static boolean approvedOnlyBlocks(Context c, String pkg, String host) {
        if (host == null || pkg == null || !approvedOnly(c)) return false;
        if (pkg.equals(c.getPackageName()) || pkg.equals("com.familymdm.browser") || !browses(c, pkg)) return false;
        String h = host.toLowerCase(java.util.Locale.ROOT);
        for (String p : PAGE_PARTS) if (h.equals(p) || h.endsWith("." + p)) return false;
        return !approvedSite(c, h) && !DnsAllowlist.allows(c, h);
    }

    private static void loadSites(Context c) {
        String policy = Agent.prefs(c).getString("policy", null);
        if (policy != sitesPolicyRef) { // same String object until the policy changes, so this is cheap
            sitesPolicyRef = policy;
            try {
                sites = policy == null ? new ArrayList<SitePolicy.Site>() : SitePolicy.parse(new JSONObject(policy).optJSONArray("sites"));
            } catch (Exception e) {
                sites = new ArrayList<>();
            }
        }
    }

    /** A site on this phone's approved list always wins over a category. */
    static synchronized boolean approvedSite(Context c, String host) {
        loadSites(c);
        return !sites.isEmpty() && SitePolicy.allowed("https://" + host + "/", sites);
    }

    /** Is any page or site approved on this phone? Then a closed host is inspected (each request decided on its own) instead of refused before anything is seen. */
    static synchronized boolean anyApprovedSite(Context c) {
        loadSites(c);
        for (SitePolicy.Site s : sites) if (!"youtube".equals(s.type) && s.live()) return true;
        return false;
    }

    /** Is this exact address approved (the page itself, or its whole site)? The proxy sees the whole address, which the DNS filter never does. */
    static synchronized boolean approvedUrl(Context c, String url) {
        loadSites(c);
        return !sites.isEmpty() && SitePolicy.allowed(url, sites);
    }

    /** Was a file asked for by an approved page's site? (The browser says who asked in the Referer header, often only the site's name.) */
    static synchronized boolean approvedReferer(Context c, String referer) {
        if (referer == null || referer.isEmpty()) return false;
        loadSites(c);
        return SitePolicy.approvedSiteFor(sites, referer);
    }

    /** An app was put on or taken off: a new browser counts as one from its first second. */
    static synchronized void appsChanged() {
        browsersAt = 0;
    }

    /** Browsers are the apps that open ordinary web links for every address, or say they are the phone's browser. Re-checked every few minutes. */
    static synchronized boolean isBrowser(Context c, String pkg) {
        if (pkg == null) return false;
        long now = System.currentTimeMillis();
        if (browsers == null || now - browsersAt > BROWSER_LIST_TTL_MS) {
            Set<String> s = new HashSet<>();
            try {
                Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com/")).addCategory(Intent.CATEGORY_BROWSABLE);
                Intent plain = new Intent(Intent.ACTION_VIEW, Uri.parse("http://example.com/")).addCategory(Intent.CATEGORY_BROWSABLE);
                Intent own = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_APP_BROWSER);
                for (Intent one : new Intent[] {i, plain, own}) {
                    for (ResolveInfo ri : c.getPackageManager().queryIntentActivities(one, PackageManager.MATCH_ALL)) {
                        if (ri.activityInfo != null) s.add(ri.activityInfo.packageName);
                    }
                }
            } catch (Exception ignored) {
            }
            browsers = s;
            browsersAt = now;
        }
        return browsers.contains(pkg);
    }
}
