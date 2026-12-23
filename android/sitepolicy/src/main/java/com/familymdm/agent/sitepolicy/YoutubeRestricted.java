package com.familymdm.agent.sitepolicy;

/**
 * Pieces of the "restricted YouTube" setting that both browsers (the separate Browser app and the
 * browser built into the Agent) share, so there is one copy of them.
 *
 * Restricted YouTube means: YouTube opens and search works, but there is no recommendation feed
 * (the home page is replaced by a plain search box), no Shorts, no trending or other feeds, and the
 * recommendations and comments around a video are hidden. See SitePolicy.youtubeKind for which
 * pages are let through.
 */
public final class YoutubeRestricted {
    private YoutubeRestricted() {}

    /** Asks YouTube itself to filter more strictly. Best effort: sent on the first request of a page. */
    public static final String RESTRICT_HEADER = "YouTube-Restrict";
    public static final String RESTRICT_VALUE = "Strict";

    /** Shown instead of YouTube's home page: nothing but a search box. */
    public static String searchPageHtml() {
        return "<html><head><meta name='viewport' content='width=device-width,initial-scale=1'></head>"
                + "<body style='font-family:sans-serif;padding:24px'><h2>YouTube</h2>"
                + "<form action='https://www.youtube.com/results' method='get'>"
                + "<input name='search_query' type='search' placeholder='Search YouTube' autofocus "
                + "style='width:100%;font-size:18px;padding:14px;box-sizing:border-box;border:1px solid #999;border-radius:10px'>"
                + "<button type='submit' style='margin-top:14px;font-size:18px;padding:12px 24px;border-radius:10px'>Search</button>"
                + "</form></body></html>";
    }

    /**
     * Hides what YouTube would otherwise push at the viewer: suggestions beside and after a video,
     * comments, Shorts. Best effort: it relies on YouTube's page structure, which YouTube changes
     * from time to time. The pages that matter most (home, feeds, Shorts) are also blocked outright
     * by SitePolicy.youtubeKind, so this is cleanup, not the only protection.
     */
    /** The page-structure selectors for what to hide (plain CSS). */
    public static final String HIDE_CSS = String.join(",",
            "#related", "ytd-watch-next-secondary-results-renderer", "ytd-comments", "#comments",
            "ytm-watch-next-secondary-results-renderer", "ytm-comments-entry-point-header-renderer", "ytm-comment-section-renderer",
            ".ytp-endscreen-content", ".ytp-ce-element", ".ytp-autonav-endscreen-countdown-container",
            "ytd-reel-shelf-renderer", "ytm-reel-shelf-renderer", "ytm-shorts-lockup-view-model", "a[href^=\"/shorts\"]",
            "ytd-browse[page-subtype=\"home\"] ytd-rich-grid-renderer",
            // The home page keeps YouTube's own look (top bar, search, bottom bar) with its feed empty:
            "html.mdm-yt-home ytm-rich-grid-renderer", "html.mdm-yt-home ytm-section-list-renderer", "html.mdm-yt-home ytm-chip-cloud-renderer",
            "html.mdm-yt-home ytd-rich-grid-renderer", "html.mdm-yt-home #chips-wrapper",
            // The Shorts tab in the bottom bar:
            ".pivot-shorts", "ytm-pivot-bar-item-renderer:has(.pivot-shorts)", "ytd-guide-entry-renderer:has(a[title=\"Shorts\"])",
            "ytd-mini-guide-entry-renderer[aria-label=\"Shorts\"]") + "{display:none !important}";

    private static String jsString(String s) {
        return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"") + "\"";
    }

    /** The same rules as a script a browser can run once a page has loaded. */
    public static final String HIDE_SCRIPT = "(function(){if(window.__mdmYt)return;window.__mdmYt=true;"
            + "var st=document.createElement('style');st.textContent=" + jsString(HIDE_CSS)
            + ";(document.head||document.documentElement).appendChild(st);"
            // YouTube changes pages without reloading: mark the home page (and feeds) so only there the feed is emptied.
            + "var mark=function(){var p=location.pathname;document.documentElement.classList.toggle('mdm-yt-home',p==='/'||p==='/feed/trending'||p==='/feed/explore');"
            // "Open App": there is no YouTube app to open here.
            + "document.querySelectorAll('ytm-mobile-topbar-renderer a,ytm-mobile-topbar-renderer button,ytm-mobile-topbar-renderer ytm-button-renderer,header a,header button').forEach(function(b){if(/^\\s*open app\\s*$/i.test(b.textContent||''))b.style.setProperty('display','none','important');});};"
            + "mark();setInterval(mark,400);})();";
}
