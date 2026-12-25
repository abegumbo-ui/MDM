package com.familymdm.browser;

import android.content.Context;
import android.content.Intent;
import android.content.RestrictionsManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;

import com.familymdm.agent.sitepolicy.ProtectionRules;
import com.familymdm.agent.sitepolicy.SitePolicy;
import com.familymdm.agent.sitepolicy.WordFilter;
import com.familymdm.agent.sitepolicy.YoutubeRestricted;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * The family dashboard's rules for this browser, in one place. The browser (Jelly) sends every
 * address it opens, every link tapped and every file a page loads through here:
 *  - {@link #check}: may this page open? If not, the page to show instead.
 *  - {@link #intercept}: blocked-category files and the picture setting (PictureGuard).
 *  - {@link #searchUrl}: typed words become a Google search (SafeSearch unless switched off), when allowed.
 * Who decides: the MDM Agent on a managed phone (AGENT), or the dashboard this Browser was connected
 * to with a code (ONLINE). Not connected yet (UNCONFIGURED): nothing opens except the connect page.
 * Everything here is switchable on the dashboard.
 */
public final class Guard {
    private Guard() {}

    public enum Mode { AGENT, ONLINE, UNCONFIGURED }

    public static final String SCHEME = "mdmguard";
    private static final String AGENT_PACKAGE = "com.familymdm.agent";
    private static final String SITE_REQUEST_ACTION = "com.familymdm.agent.action.SITE_REQUEST";
    private static final long ONLINE_SYNC_MIN_MS = 30_000;

    private static volatile boolean syncing;
    private static volatile List<SitePolicy.Site> sitesCache = new ArrayList<>();
    private static volatile long sitesAt;
    private static final Set<String> reportedHosts = new HashSet<>();

    // ---------- who is in charge ----------

    public static Mode mode(Context c) {
        if (agentBundle(c) != null) return Mode.AGENT;
        if (BrowserState.isOnline(c)) return Mode.ONLINE;
        return Mode.UNCONFIGURED;
    }

    /** True whenever the dashboard's rules apply (always, except before connecting, when nothing opens at all). */
    public static boolean locked(Context c) {
        return true;
    }

    private static Bundle agentBundle(Context c) {
        try {
            RestrictionsManager rm = (RestrictionsManager) c.getSystemService(Context.RESTRICTIONS_SERVICE);
            Bundle b = rm == null ? null : rm.getApplicationRestrictions();
            return b != null && b.containsKey("sites") ? b : null;
        } catch (Exception e) {
            return null;
        }
    }

    // ---------- settings from the Agent or the dashboard ----------

    /** Call when the browser comes to the front. */
    public static void applyPolicy(Context ctx) {
        Context c = ctx.getApplicationContext();
        Mode m = mode(c);
        if (m == Mode.AGENT) {
            Bundle b = agentBundle(c);
            FilterStore.setPolicy(c, b.getString("filterTier", "off"), b.getString("filterBase", ""));
            FilterStore.setYoutubeMode(c, b.getString("youtubeMode", "channels"));
        FilterStore.setYoutubeKinds(c, b.getString("youtubeKinds", ""));
        FilterStore.setAskOff(c, b.getString("askOff", ""));
            FilterStore.setBlockImages(c, b.getBoolean("blockImages", false));
            FilterStore.setBlockedWords(c, b.getStringArray("blockedWords"));
            FilterStore.setBlockImageSearch(c, b.getBoolean("blockImageSearch", false));
            FilterStore.setPictureGuard(c, b.getString("pictureGuard", "off"));
            FilterStore.setPictureLevel(c, b.getString("pictureLevel", "normal"));
            FilterStore.setSiteMedia(c, b.getString("pictureSiteModes", ""), b.getString("videoSiteModes", ""));
            FilterStore.setSwitches(c, b.getBoolean("safeSearch", true), b.getBoolean("adultBlock", true), b.getBoolean("allowSearch", true));
            FilterStore.setNoPictureSites(c, b.getStringArray("noPictureSites"));
            FilterStore.setSkinWho(c, b.getString("skinWho", "all"));
            FilterStore.setPictureRemove(c, b.getString("pictureRemove", "nudity"));
            FilterStore.setPictureChipOff(c, b.getBoolean("pictureChipOff", false));
            FilterStore.setCoverWhole(c, b.getBoolean("coverWhole", false));
            FilterStore.setBlockAds(c, b.getBoolean("blockAds", false));
            FilterStore.setCoveredFromDashboard(c, b.getStringArray("adsCoveredSites"));
            FilterStore.setAdsAutoCover(c, b.getBoolean("adsAutoCover", true));
            FilterStore.setYoutubeSearch(c, b.getBoolean("youtubeSearch", true));
            FilterStore.setYoutubeSearchPictures(c, b.getString("youtubeSearchPictures", "hide"));
            FilterStore.setYoutubeSignIn(c, b.getBoolean("youtubeSignIn", false));
            FilterStore.setDownloads(c, b.getBoolean("downloads", true));
            FilterStore.setYoutubeOffMessage(c, b.getString("youtubeOffMessage", ""));
        } else if (m == Mode.ONLINE) {
            sync(c, false);
        } else {
            FilterStore.setPolicy(c, "off", "");
            FilterStore.setPictureGuard(c, "off");
            FilterStore.setSwitches(c, true, true, false);
        }
        FilterStore.refreshAsync(c, false);
    }

    private static final Handler timer = new Handler(Looper.getMainLooper());
    private static Runnable tick;

    /** While the browser is open it checks with the dashboard every 30 seconds. */
    public static void resume(Context ctx) {
        final Context c = ctx.getApplicationContext();
        applyPolicy(c);
        pause();
        tick = new Runnable() {
            @Override
            public void run() {
                if (mode(c) == Mode.ONLINE) sync(c, true);
                timer.postDelayed(this, ONLINE_SYNC_MIN_MS);
            }
        };
        timer.postDelayed(tick, ONLINE_SYNC_MIN_MS);
        startSiteTick(c);
    }

    public static void pause() {
        if (tick != null) timer.removeCallbacks(tick);
        tick = null;
        if (siteTick != null) timer.removeCallbacks(siteTick);
        siteTick = null;
    }

    // ---------- a daily time allowance per site ("YouTube 2 hours a day"; the Agent passes screenTime.siteLimits in the bundle) ----------

    private static volatile WebView pageView;
    private static Runnable siteTick;

    /** The page that is on screen (set while the browser is in front), so its time can be counted and a "Time is up" page shown in it. */
    public static void setPageView(WebView v) {
        pageView = v;
    }

    /** host -> minutes a day, or null when this Browser has no limits (always, outside the MDM app). */
    private static JSONObject siteLimits(Context c) {
        Bundle b = agentBundle(c);
        if (b == null) return null;
        try {
            String s = b.getString("siteLimits", "");
            if (s == null || s.isEmpty()) return null;
            JSONObject o = new JSONObject(s);
            return o.length() == 0 ? null : o;
        } catch (Exception e) {
            return null;
        }
    }

    /** Until when the limits are lifted (extra time from the administrator, or every restriction off). */
    private static long siteFreeUntil(Context c) {
        Bundle b = agentBundle(c);
        return b == null ? 0 : SitePolicy.asLong(b.get("siteFreeUntil"));
    }

    /**
     * Tells the Agent something (a page to ask for, more time). Inside the MDM app (the Browser add-on) the Agent is this very app: an explicit
     * broadcast to its own receiver, which needs no permission (the permission-protected one below was not being delivered there). From the
     * separate Browser app it is the broadcast that only something signed with the family key can send.
     */
    private static void sendToAgent(Context c, Intent i) {
        try {
            if (AGENT_PACKAGE.equals(c.getPackageName())) c.sendBroadcast(i.setClassName(AGENT_PACKAGE, "com.familymdm.agent.SiteRequestReceiver"));
            else c.sendBroadcast(i.setAction(SITE_REQUEST_ACTION).setPackage(AGENT_PACKAGE), "com.familymdm.agent.permission.BROWSER");
        } catch (Exception ignored) {
        }
    }

    static String timeUpPage(JSONObject limits, String host) {
        return page("Time is up for today", esc(SiteTime.message(limits, host)), "<a class=b href='" + SCHEME + "://moretime'>Ask for more time</a>" + homeButton());
    }

    /** Website hours from the dashboard (sites open only, or closed, at set hours); null when there are none. */
    private static org.json.JSONArray siteSchedules(Context c) {
        Bundle b = agentBundle(c);
        if (b == null) return null;
        try {
            String s = b.getString("siteSchedules", "");
            if (s == null || s.isEmpty()) return null;
            org.json.JSONArray a = new org.json.JSONArray(s);
            return a.length() == 0 ? null : a;
        } catch (Exception e) {
            return null;
        }
    }

    /** Why this host is closed at this hour, or null. */
    private static String closedNow(Context c, String host) {
        org.json.JSONArray list = siteSchedules(c);
        if (list == null || host == null) return null;
        java.util.Calendar cal = java.util.Calendar.getInstance();
        return com.familymdm.agent.sitepolicy.SiteSchedule.closedNow(list, host, cal.get(java.util.Calendar.DAY_OF_WEEK) - 1,
                cal.get(java.util.Calendar.HOUR_OF_DAY) * 60 + cal.get(java.util.Calendar.MINUTE));
    }

    static String closedPage(String why) {
        return page("Closed right now", esc(why), homeButton());
    }

    /** The "Time is up" answer when this address belongs to a site whose allowance for today is used up; null otherwise. */
    private static Decision timeCheck(Context c, String url) {
        String closed = closedNow(c, SitePolicy.hostOf(url));
        if (closed != null) return Decision.no(closedPage(closed));
        JSONObject limits = siteLimits(c);
        if (limits == null) return null;
        String host = SitePolicy.hostOf(url);
        if (host == null || !SiteTime.exhausted(c, limits, siteFreeUntil(c), host)) return null;
        return Decision.no(timeUpPage(limits, host));
    }

    /** Every 5 seconds the browser is in front: that time counts for the site on screen; when it is used up the page is replaced. */
    private static void startSiteTick(final Context c) {
        siteTick = new Runnable() {
            @Override
            public void run() {
                try {
                    WebView v = pageView;
                    JSONObject limits = siteLimits(c);
                    String cu = v == null ? null : v.getUrl();
                    String closed = cu != null && cu.startsWith("http") ? closedNow(c, SitePolicy.hostOf(cu)) : null;
                    if (closed != null) {
                        showPage(v, null, closedPage(closed));
                    } else if (v != null && limits != null) {
                        String u = v.getUrl();
                        String host = u != null && u.startsWith("http") ? SitePolicy.hostOf(u) : null;
                        if (host != null) {
                            SiteTime.add(c, limits, host, 5000);
                            if (SiteTime.exhausted(c, limits, siteFreeUntil(c), host)) showPage(v, null, timeUpPage(limits, host));
                        }
                    }
                } catch (RuntimeException ignored) {
                    // a counting problem must never break the page
                }
                if (siteTick == this) timer.postDelayed(this, 5000);
            }
        };
        timer.postDelayed(siteTick, 1500);
    }

    /** Talks to the dashboard: reports what is happening, sends access requests, gets the settings. */
    public static void sync(final Context ctx, boolean force) {
        final Context c = ctx.getApplicationContext();
        if (syncing) return;
        if (!force && System.currentTimeMillis() - BrowserState.lastOnlineSync(c) < ONLINE_SYNC_MIN_MS) return;
        final String server = BrowserState.server(c);
        final String token = BrowserState.token(c);
        if (server == null || token == null) return;
        syncing = true;
        new Thread(() -> {
            try {
                JSONObject body = new JSONObject();
                JSONObject info = new JSONObject();
                info.put("manufacturer", Build.MANUFACTURER);
                info.put("model", Build.MODEL);
                info.put("filter", FilterStore.status(c));
                info.put("picture", FilterStore.pictureGuard(c));
                info.put("app", "jelly");
                info.put("adsCovered", new JSONArray(FilterStore.coveredHere(c))); // set on this phone (menu, or noticed)
                body.put("info", info);
                JSONArray visited = takeVisited();
                body.put("visited", visited);
                JSONArray requests = BrowserState.peekSiteRequests(c);
                body.put("siteRequests", requests);
                body.put("endedEarly", AllowList.endedForServer(c)); // the dashboard ends them too
                JSONObject reply = Api.post(server + "/browser/sync", body, token);
                BrowserState.dropSiteRequests(c, requests.length());
                visitedSent = true;
                JSONArray sites = reply.optJSONArray("sites");
                BrowserState.setCachedSites(c, sites != null ? sites : new JSONArray());
                sitesAt = 0;
                JSONObject f = reply.optJSONObject("filter");
                FilterStore.setPolicy(c, f == null ? "off" : f.optString("tier", "off"), f == null ? "" : f.optString("base", ""));
                FilterStore.setYoutubeMode(c, f == null ? "channels" : f.optString("youtube", "channels"));
            FilterStore.setYoutubeKinds(c, f == null || f.optJSONArray("youtubeKinds") == null ? "" : f.optJSONArray("youtubeKinds").toString());
            FilterStore.setAskOff(c, f == null ? "" : f.optString("askOff", ""));
                FilterStore.setBlockImages(c, f != null && f.optBoolean("blockImages", false));
                JSONArray fw = f == null ? null : f.optJSONArray("words");
                String[] words = new String[fw == null ? 0 : fw.length()];
                for (int i = 0; i < words.length; i++) words[i] = fw.optString(i);
                FilterStore.setBlockedWords(c, words);
                FilterStore.setBlockImageSearch(c, f != null && f.optBoolean("imageSearch", false));
                FilterStore.setPictureGuard(c, f == null ? "off" : f.optString("pictureGuard", "off"));
                FilterStore.setPictureLevel(c, f == null ? "normal" : f.optString("pictureLevel", "normal"));
                FilterStore.setSwitches(c, f == null || f.optBoolean("safeSearch", true), f == null || f.optBoolean("adultBlock", true), f == null || f.optBoolean("allowSearch", true));
                JSONArray np = f == null ? null : f.optJSONArray("noPictureSites");
                String[] npSites = new String[np == null ? 0 : np.length()];
                for (int i = 0; i < npSites.length; i++) npSites[i] = np.optString(i);
                FilterStore.setNoPictureSites(c, npSites);
                FilterStore.setSkinWho(c, f == null ? "all" : f.optString("skinWho", "all"));
                FilterStore.setPictureRemove(c, f == null ? "nudity" : f.optString("pictureRemove", "nudity"));
        FilterStore.setPictureChipOff(c, f != null && f.optBoolean("pictureChipOff", false));
        FilterStore.setCoverWhole(c, f != null && f.optBoolean("coverWhole", false));
                FilterStore.setBlockAds(c, f != null && f.optBoolean("blockAds", false));
                JSONArray ac = f == null ? null : f.optJSONArray("adsCoveredSites");
                String[] acSites = new String[ac == null ? 0 : ac.length()];
                for (int i = 0; i < acSites.length; i++) acSites[i] = ac.optString(i);
                FilterStore.setCoveredFromDashboard(c, acSites);
                FilterStore.setAdsAutoCover(c, f == null || f.optBoolean("adsAutoCover", true));
                FilterStore.setYoutubeSearch(c, f == null || f.optBoolean("youtubeSearch", true));
                FilterStore.setYoutubeSearchPictures(c, f == null ? "hide" : f.optString("youtubeSearchPictures", "hide"));
                FilterStore.setYoutubeSignIn(c, f != null && f.optBoolean("youtubeSignIn", false));
                FilterStore.setYoutubeOffMessage(c, f == null ? "" : f.optString("youtubeOffMessage", ""));
                FilterStore.refreshAsync(c, false);
            } catch (Exception ignored) {
                // offline or the dashboard unreachable: keep the last settings
            } finally {
                if (!visitedSent) putBackVisited();
                visitedSent = false;
                syncing = false;
            }
        }).start();
    }

    // ---------- sites opened, for the dashboard's "Sites opened" list ----------
    private static final List<JSONObject> visited = new ArrayList<>();
    private static List<JSONObject> inFlight = new ArrayList<>();
    private static volatile boolean visitedSent;
    private static String lastVisitedHost;

    static synchronized void noteVisit(String url, boolean blocked) {
        String host = SitePolicy.hostOf(url);
        if (host == null || host.equals(lastVisitedHost)) return;
        lastVisitedHost = host;
        try {
            visited.add(new JSONObject().put("host", host).put("at", System.currentTimeMillis()).put("blocked", blocked));
            if (visited.size() > 300) visited.remove(0);
        } catch (Exception ignored) {
        }
    }

    private static synchronized JSONArray takeVisited() {
        inFlight = new ArrayList<>(visited);
        visited.clear();
        return new JSONArray(inFlight);
    }

    private static synchronized void putBackVisited() {
        visited.addAll(0, inFlight);
        inFlight = new ArrayList<>();
    }

    /** For the tests: read the site list again right away. */
    public static void forgetCache() {
        sitesAt = 0;
    }

    private static List<SitePolicy.Site> sites(Context c) {
        long now = System.currentTimeMillis();
        if (now - sitesAt < 3000) return sitesCache;
        List<SitePolicy.Site> s = new ArrayList<>();
        try {
            Mode m = mode(c);
            if (m == Mode.AGENT || m == Mode.ONLINE) s = SitePolicy.parse(rawSites(c));
        } catch (Exception ignored) {
        }
        sitesCache = s;
        sitesAt = now;
        return s;
    }

    private static boolean browseWindow(Context c) {
        Bundle b = agentBundle(c);
        return b != null && SitePolicy.asLong(b.get("browseUntil")) > System.currentTimeMillis();
    }

    // ---------- addresses ----------

    public static final class Decision {
        public final boolean allow;
        public final String html;
        public final boolean blockImages;
        /** An allowed YouTube channel or video: shown as it is, no picture or video covering. */
        public final boolean trusted;

        Decision(boolean allow, String html, boolean blockImages) {
            this(allow, html, blockImages, false);
        }

        Decision(boolean allow, String html, boolean blockImages, boolean trusted) {
            this.allow = allow;
            this.html = html;
            this.blockImages = blockImages;
            this.trusted = trusted;
        }

        static Decision trustedYes() { return new Decision(true, null, false, true); }

        static Decision yes(boolean blockImages) { return new Decision(true, null, blockImages); }

        static Decision no(String html) { return new Decision(false, html, false); }
    }

    /** May `url` open? `recheck` is run later when the answer was not known yet (a YouTube video's channel). */
    public static Decision check(Context ctx, String url, Runnable recheck) {
        Decision d = decide(ctx, url, recheck);
        if (url != null && url.startsWith("http")) noteVisit(url, !d.allow);
        return d;
    }

    private static Decision decide(Context ctx, String url, Runnable recheck) {
        Context c = ctx.getApplicationContext();
        // YouTube and YouTube Music have their own picture choices, so the global "No pictures" does not apply there; a per-site entry still does.
        boolean noPics = (FilterStore.blockImages(c) && SitePolicy.globalNoPicturesApplies(url)) || FilterStore.noPicturesFor(c, SitePolicy.hostOf(url));
        if (url == null || url.startsWith("about:") || url.startsWith("data:") || url.startsWith("blob:") || url.startsWith("javascript:"))
            return Decision.yes(noPics);
        if (FilterStore.adultBlock(c) && SitePolicy.isBlockedAdult(url))
            return Decision.no(notAllowed(url, null, homeButton()));
        Mode mode = mode(c);
        if (mode == Mode.UNCONFIGURED) return Decision.no(connectPage(null));
        if (mode == Mode.AGENT) {
            Decision timeUp = timeCheck(c, url); // the day's allowance for this site is used up
            if (timeUp != null) return timeUp;
        }
        // A bad search: "Oh come on, you're better than that." (Strict: explicit words; any level: blocked words)
        String searched = com.familymdm.agent.sitepolicy.BadSearch.query(url);
        if (searched != null && com.familymdm.agent.sitepolicy.BadSearch.isBad(searched, "strict".equals(FilterStore.tier(c)), FilterStore.blockedWords(c)))
            return Decision.no(com.familymdm.agent.sitepolicy.BadSearch.page(backButton() + homeButton()));
        if (WordFilter.match(url, FilterStore.blockedWords(c)) != null)
            return Decision.no(notAllowed(url, "It has a blocked word in it.", homeButton()));
        if (FilterStore.blockImageSearch(c) && ProtectionRules.isImageSearch(url))
            return Decision.no(notAllowed(url, "Image search is turned off.", homeButton()));
        // Signing in (YouTube's Sign in button, Google's sign-in page): only when the parent allowed it.
        if (SitePolicy.isYoutubeSignIn(url)) {
            if (FilterStore.youtubeSignIn(c)) return Decision.yes(noPics);
            return Decision.no(notAllowed(url, "Signing in to YouTube is turned off.", homeButton()));
        }
        String ytMode = FilterStore.youtubeMode(c);
        if ("blocked".equals(ytMode) && SitePolicy.isYoutubeHost(SitePolicy.hostOf(url)))
            return Decision.no(page("YouTube is off", esc(FilterStore.youtubeOffMessage(c)), (FilterStore.mayAsk(c, "https://www.youtube.com/") ? askButton("https://www.youtube.com/", "Ask to open YouTube") : "") + homeButton()));
        // A single allowed video opens in every mode, whatever extras its link carries (start time, share code).
        String videoId = SitePolicy.isYoutubeHost(SitePolicy.hostOf(url)) || "youtu.be".equals(SitePolicy.hostOf(url)) ? SitePolicy.youtubeVideoId(url) : null;
        // YouTube Music and YouTube are separate: a song opens on music.youtube.com only, a video everywhere else.
        boolean musicPage = SitePolicy.isMusicHost(SitePolicy.hostOf(url));
        if (videoId != null && allowedVideoIds(c, musicPage).contains(videoId)) return Decision.trustedYes();
        // A video from an allowed channel (already known): shown as it is too. (Channels are YouTube's, not YouTube Music's.)
        if (videoId != null && !musicPage) {
            String known = YoutubeLookup.cached(c, videoId);
            if (known != null && !known.isEmpty() && SitePolicy.youtubeChannelAllowed(known, sites(c))) return Decision.trustedYes();
        }
        if (FilterStore.youtubeRestricted(c) && isYoutubeAddress(url)) {
            int kind = SitePolicy.youtubeKind(url);
            if (kind == SitePolicy.YT_HOME) return Decision.yes(noPics); // YouTube's own home page, its feed emptied (afterLoadScript)
            if (SitePolicy.youtubeRestrictedAllows(url)) return Decision.yes(noPics);
            return Decision.no(notAllowed(url, "This part of YouTube is not available.", homeButton()));
        }
        List<SitePolicy.Site> list = sites(c);
        SitePolicy.Site match = SitePolicy.matching(url, list);
        if (match != null) return Decision.yes(match.blockImages || noPics);
        // Allowed YouTube channels: their pages, and videos YouTube says belong to them.
        String host = SitePolicy.hostOf(url);
        if (SitePolicy.isYoutubeHost(host) && SitePolicy.hasYoutubeChannels(list)) {
            String handle = SitePolicy.youtubeChannelHandle(url);
            if (handle != null && SitePolicy.youtubeChannelAllowed(handle, list)) return Decision.trustedYes();
            String video = SitePolicy.youtubeVideoId(url);
            if (video != null) {
                String known = YoutubeLookup.cached(c, video);
                if (known == null) {
                    YoutubeLookup.start(c, video, recheck != null ? recheck : () -> { });
                    return Decision.no(page("Checking this video…", "Making sure it is from an allowed channel.", ""));
                }
                if (SitePolicy.youtubeChannelAllowed(known, list)) return Decision.trustedYes();
            }
        }
        // "Only what I allow": YouTube's home page opens and shows the allowed channels and videos
        // (afterLoadScript); the rest of YouTube is blocked whatever the web level is.
        if ("channels".equals(ytMode) && SitePolicy.isYoutubeHost(host) && SitePolicy.youtubeKind(url) == SitePolicy.YT_HOME)
            return Decision.yes(noPics);
        // Searching YouTube to find videos to ask for (they show covered, with "Ask for access").
        if ("channels".equals(ytMode) && SitePolicy.isYoutubeHost(host) && SitePolicy.youtubeKind(url) == SitePolicy.YT_SEARCH && FilterStore.youtubeSearch(c))
            return Decision.yes(noPics);
        if ("channels".equals(ytMode) && SitePolicy.isYoutubeHost(host))
            return Decision.no(notAllowed(url, "Only the YouTube channels and videos that were allowed open here.",
                    (FilterStore.mayAsk(c) ? askButton(url, "Ask for access") : "") + homeButton()));
        if (mode == Mode.AGENT && browseWindow(c)) {
            reportOnce(c, url);
            return Decision.yes(noPics);
        }
        boolean adult = lockGuard("closed", c, host, false); // no list has it, but its name, the family servers or its own page said what it is
        if (!adult && FilterStore.open(c)) return Decision.yes(noPics);
        if (!adult && FilterStore.active(c) && host != null && !FilterStore.blocks(c, host)) return Decision.yes(noPics);
        String note = "";
        if (FilterStore.waitingForLists(c)) {
            FilterStore.refreshAsync(c, true);
            note = "<p class=n>The filter lists are still downloading. Until they are ready, only approved sites open. Try again in a minute.</p>";
        }
        final boolean may = FilterStore.mayAsk(c, url);
        return Decision.no(note.isEmpty() && host != null
                ? com.familymdm.agent.sitepolicy.BlockedPage.notAllowed(url, null, com.familymdm.agent.sitepolicy.BlockedPage.ask(may ? SCHEME + "://request" : null, null, null, url, asked.contains(url) || asked.contains("https://" + host + "/"), SCHEME + "://back"))
                : notAllowed(url, null, note + (may ? askButton(url, "Ask for this site") : "") + homeButton()));
    }

    private static java.lang.reflect.Method askClosed, askWords;
    private static boolean alone;

    /** Asks LockGuard, which this Browser is a part of (BrowserHelp); always false in the separate Browser app. */
    private static boolean lockGuard(String what, Context c, Object... rest) {
        if (alone || rest[0] == null) return false;
        try {
            if (askClosed == null) {
                Class<?> k = Class.forName("com.familymdm.agent.BrowserHelp");
                askWords = k.getMethod("words", Context.class, String.class, String.class, String.class);
                askClosed = k.getMethod("closed", Context.class, String.class, boolean.class);
            }
            Context app = c.getApplicationContext();
            return (Boolean) ("closed".equals(what) ? askClosed.invoke(null, app, rest[0], rest[1]) : askWords.invoke(null, app, rest[0], rest[1], rest[2]));
        } catch (ClassNotFoundException e) {
            alone = true;
            return false;
        } catch (Throwable e) {
            return false;
        }
    }

    /** A page begins to load (not on the screen's own thread): may its site be shown? The family servers are asked here. */
    public static boolean refusedOnTheWay(Context c, String url) {
        String host = SitePolicy.hostOf(url);
        return host != null && !SitePolicy.isYoutubeHost(host) && SitePolicy.matching(url, sites(c)) == null && !browseWindow(c) && lockGuard("closed", c, host, true);
    }

    /** The page's title and words, for wordsRefused(). */
    public static final String WORDS_SCRIPT = "(function(){var m=document.querySelector('meta[name=\"description\"]'),l=document.querySelector('meta[name=\"rating\" i]'),r=l&&(l.content||'');"
            + "return JSON.stringify([document.title||'',((m&&m.content)||'')+' '+((document.body&&document.body.innerText)||'').slice(0,12000),/^(adult|RTA-5042-1996-1400-1577-RTA)$/i.test(r||'')?1:0])})()";

    /** Do this page's own words say that it is an adult one? raw: what WORDS_SCRIPT answered. */
    public static boolean wordsRefused(Context c, String url, String raw) {
        try {
            String host = SitePolicy.hostOf(url);
            if (host == null || SitePolicy.isYoutubeHost(host) || SitePolicy.matching(url, sites(c)) != null || browseWindow(c)) return false;
            org.json.JSONArray a = new org.json.JSONArray(new org.json.JSONArray("[" + raw + "]").getString(0));
            return lockGuard("words", c, host, a.optString(0), a.optInt(2) == 1 ? "RTA-5042-1996-1400-1577-RTA" : a.optString(1)); // a site that labels itself
        } catch (Exception e) {
            return false;
        }
    }

    private static boolean isYoutubeAddress(String url) {
        String host = SitePolicy.hostOf(url);
        return SitePolicy.isYoutubeHost(host) || "consent.youtube.com".equals(host) || "accounts.youtube.com".equals(host);
    }

    private static void reportOnce(Context c, String url) {
        String host = SitePolicy.hostOf(url);
        synchronized (reportedHosts) {
            if (host == null || !reportedHosts.add(host)) return;
        }
        try {
            sendToAgent(c, new Intent().putExtra("url", "https://" + host + "/"));
        } catch (Exception ignored) {
        }
    }

    /** Words typed instead of an address: a Google search, or null when searching is not allowed here. */
    public static String searchUrl(Context ctx, String text) {
        Context c = ctx.getApplicationContext();
        Mode m = mode(c);
        boolean ok = (m == Mode.AGENT && browseWindow(c))
                || (m != Mode.UNCONFIGURED && FilterStore.allowSearch(c) && !"off".equals(FilterStore.tier(c)));
        if (!ok) return null;
        return safeUrl(c, "https://www.google.com/search?q=" + Uri.encode(text.trim()));
    }

    public static String noSearchPage() {
        return page("Searching is turned off", "Type a full web address, like example.com.", homeButton());
    }

    private static final java.util.regex.Pattern GOOGLE_HOST = java.util.regex.Pattern.compile("^(www\\.)?google\\.[a-z.]+$");

    /** SafeSearch on every Google page (unless switched off on the dashboard). */
    public static String safeUrl(Context ctx, String url) {
        try {
            if (!FilterStore.safeSearch(ctx.getApplicationContext())) return url;
            Uri u = Uri.parse(url);
            String host = u.getHost();
            if (host == null || !GOOGLE_HOST.matcher(host.toLowerCase(java.util.Locale.ROOT)).matches()) return url;
            if ("active".equals(u.getQueryParameter("safe"))) return url;
            Uri.Builder b = u.buildUpon().clearQuery();
            for (String name : u.getQueryParameterNames()) {
                if (name.equals("safe")) continue;
                for (String v : u.getQueryParameters(name)) b.appendQueryParameter(name, v);
            }
            b.appendQueryParameter("safe", "active");
            return b.build().toString();
        } catch (Exception e) {
            return url;
        }
    }

    // ---------- everything a page loads ----------

    /** For an allowed YouTube channel or video: only the blocked-category check, no picture covering. */
    public static WebResourceResponse interceptFilterOnly(Context ctx, WebResourceRequest request) {
        Context c = ctx.getApplicationContext();
        try {
            String url = request.getUrl().toString();
            String host = SitePolicy.hostOf(url);
            if (FilterStore.active(c) && host != null && FilterStore.blocks(c, host) && SitePolicy.matching(url, sites(c)) == null)
                return new WebResourceResponse("text/plain", "utf-8", 403, "Blocked", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
            if (FilterStore.blockAds(c) && com.familymdm.agent.sitepolicy.YoutubeScripts.isAdRequest(url)) return noContent();
        } catch (Exception ignored) {
        }
        return null;
    }

    private static WebResourceResponse noContent() {
        return new WebResourceResponse("text/plain", "utf-8", 204, "No Content", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
    }

    /** "Block ads" on YouTube: the script that takes the ads out (run before YouTube's own), or null. */
    public static String adBlockScript(Context ctx) {
        Context c = ctx.getApplicationContext();
        return FilterStore.blockAds(c) && !FilterStore.adsCovered(c, "youtube.com") ? com.familymdm.agent.sitepolicy.YoutubeScripts.adBlock() : null;
    }

    /** For a page: ads covered (a site that refuses ad blocking), or the watcher that notices such a site; or null. */
    public static String adsPageScript(Context ctx, String pageHost) {
        Context c = ctx.getApplicationContext();
        if (!FilterStore.blockAds(c) || pageHost == null) return null;
        if (FilterStore.adsCovered(c, pageHost)) return com.familymdm.agent.sitepolicy.YoutubeScripts.load("ads_cover.js");
        return FilterStore.adsAutoCover(c) ? com.familymdm.agent.sitepolicy.YoutubeScripts.load("adblock_detect.js") : null;
    }

    /** The page said it will not open with ads blocked: its ads load from now on, covered. True to reload. */
    public static boolean noticedAdBlockWall(Context ctx, String reportedHost, String pageHost) {
        Context c = ctx.getApplicationContext();
        if (pageHost == null || reportedHost == null || !FilterStore.blockAds(c) || !FilterStore.adsAutoCover(c)) return false;
        if (!pageHost.equalsIgnoreCase(reportedHost) || FilterStore.adsCovered(c, pageHost)) return false;
        FilterStore.setCoveredHere(c, pageHost, true);
        sync(c, true);
        return true;
    }

    /** The ⋮ menu: "Show ads on this page (covered)" / "Block ads on this page", or null when ads are not blocked. */
    public static String adsMenuLabel(Context ctx, String pageHost) {
        Context c = ctx.getApplicationContext();
        if (!FilterStore.blockAds(c) || pageHost == null) return null;
        return FilterStore.adsCovered(c, pageHost) ? "Block ads on this page" : "Show ads on this page (covered)";
    }

    public static void toggleAdsHere(Context ctx, String pageHost) {
        Context c = ctx.getApplicationContext();
        if (pageHost == null) return;
        FilterStore.setCoveredHere(c, pageHost, !FilterStore.adsCovered(c, pageHost));
        sync(c, true);
    }

    public static WebResourceResponse intercept(Context ctx, WebResourceRequest request) {
        return intercept(ctx, request, null);
    }

    /** pageHost: the site the page is on (its ads may be allowed, covered). */
    public static WebResourceResponse intercept(Context ctx, WebResourceRequest request, String pageHost) {
        Context c = ctx.getApplicationContext();
        try {
            String url = request.getUrl().toString();
            String host = SitePolicy.hostOf(url);
            boolean covered = FilterStore.adsCovered(c, pageHost);
            boolean filterBlocks = FilterStore.active(c) && host != null && (covered ? FilterStore.blocksExceptAds(c, host) : FilterStore.blocks(c, host))
                    && SitePolicy.matching(url, sites(c)) == null && !(mode(c) == Mode.AGENT && browseWindow(c))
                    && !SitePolicy.sameSiteAs(pageHost, host); // a page that was allowed to open (approved by itself, say) still gets its own site's files
            if (filterBlocks) return new WebResourceResponse("text/plain", "utf-8", 403, "Blocked", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
            if (!covered && FilterStore.blockAds(c) && com.familymdm.agent.sitepolicy.YoutubeScripts.isAdRequest(url)) return noContent();
            String guard = FilterStore.pictureGuard(c);
            // What was chosen for this site (show as they are, nudity only, nudity and skin) wins over the general setting.
            String siteGuard = FilterStore.siteMode(c, false, pageHost, host);
            if (siteGuard != null) guard = siteGuard;
            // YouTube search result thumbnails follow the YouTube picture choice ("show" / "skin" / "hide").
            // "show" forces thumbnails through even if the global filter would cover them;
            // "skin" covers them even if the global filter is off (original behavior).
            if ("channels".equals(FilterStore.youtubeMode(c)) && url.matches("^https://i[0-9]?\\.ytimg\\.com/vi(_webp)?/.*")) {
                String ytPics = FilterStore.youtubeSearchPictures(c);
                if ("show".equals(ytPics)) guard = "off";
                else if ("skin".equals(ytPics)) guard = "skin";
            }
            if (!"off".equals(guard) && !FilterStore.blockImages(c) && PictureGuard.isPicture(request) && !isAllowedVideoThumb(c, url))
                return PictureGuard.handle(c, request, guard, "nudity".equals(siteGuard) ? "nudity" : FilterStore.pictureRemove(c)); // "nudity only" on one site means just that
        } catch (Exception ignored) {
            // never break a page because of a problem here
        }
        return null;
    }

    /**
     * Script for a YouTube page (restricted or "only what I allow"): its feeds hidden, and on its home
     * page the allowed channels and videos shown in their place. Null for other pages.
     */
    public static String afterLoadScript(Context ctx, String url) {
        Context c = ctx.getApplicationContext();
        String m = FilterStore.youtubeMode(c);
        if (url == null || !isYoutubeAddress(url)) return null;
        boolean music = SitePolicy.isMusicHost(SitePolicy.hostOf(url));
        // Videos of the kinds the parent closed (Music, Sports...) do not play; YouTube Music has its own choice.
        String kinds = music ? null : com.familymdm.agent.sitepolicy.YoutubeKinds.script(FilterStore.youtubeKinds(c), m, allSites(c), mode(c) != Mode.UNCONFIGURED && FilterStore.youtubeSearch(c) ? "app" : "");
        if (!("restricted".equals(m) || "channels".equals(m))) return kinds;
        String shelf = shelfScript(c, music);
        String cover = coverScript(c, m, music);
        return YoutubeRestricted.HIDE_SCRIPT + (shelf != null ? shelf : "") + (cover != null ? cover : "") + (kinds != null ? kinds : "");
    }

    /** Covers the videos that may not be watched (every page in "Only what I allow"; suggestions in Restricted). */
    static String coverScript(Context c, String mode) {
        return coverScript(c, mode, false);
    }

    /** The same for YouTube Music (music = true: only the songs are let through, and no channel is) or for YouTube (only the videos). */
    static String coverScript(Context c, String mode, boolean music) {
        try {
            JSONArray ch = new JSONArray(), vids = new JSONArray();
            if (!music) for (SitePolicy.Site s : sites(c)) if ("youtube".equals(s.type) && s.live()) ch.put(new JSONObject().put("h", s.id));
            for (String id : allowedVideoIds(c, music)) vids.put(new JSONObject().put("v", id));
            return com.familymdm.agent.sitepolicy.YoutubeScripts.cover(new JSONObject().put("cover", mode).put("channels", ch).put("videos", vids)
                    .put("askSearch", "channels".equals(mode) && FilterStore.youtubeSearch(c) && mode(c) != Mode.UNCONFIGURED)
                    .put("askPictures", FilterStore.youtubeSearchPictures(c)).toString());
        } catch (Exception e) {
            return null;
        }
    }

    /** The allowed list exactly as the dashboard sent it (with pictures, titles and end times). */
    public static JSONArray allSites(Context ctx) {
        Context c = ctx.getApplicationContext();
        JSONArray a;
        try {
            if (mode(c) == Mode.AGENT) {
                String json = agentBundle(c).getString("sites");
                a = json == null ? new JSONArray() : new JSONArray(json);
            } else {
                a = BrowserState.cachedSites(c);
            }
        } catch (Exception e) {
            a = new JSONArray();
        }
        if (a == null) a = new JSONArray();
        AllowList.remember(c, a);
        return a;
    }

    /** What is allowed right now: without what was allowed for a while and is over, or was ended early. */
    private static JSONArray rawSites(Context c) {
        JSONArray all = allSites(c), out = new JSONArray();
        JSONObject ended = AllowList.endedMap(c);
        for (int i = 0; i < all.length(); i++) {
            JSONObject s = all.optJSONObject(i);
            if (s == null || SitePolicy.isExpired(s) || AllowList.endedEarly(ended, s)) continue;
            out.put(s);
        }
        return out;
    }

    /** A YouTube thumbnail (i.ytimg.com/vi/ID/...) of an allowed video: shown as it is. */
    private static boolean isAllowedVideoThumb(Context c, String url) {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("^https://i[0-9]?\\.ytimg\\.com/vi(?:_webp)?/([A-Za-z0-9_-]{11})/").matcher(url);
        return m.find() && allowedVideoIds(c).contains(m.group(1));
    }

    /** Ids of every song and video on the allowed list (for a picture of either). */
    static Set<String> allowedVideoIds(Context c) {
        Set<String> out = allowedVideoIds(c, false);
        out.addAll(allowedVideoIds(c, true));
        return out;
    }

    /** Ids of the single YouTube videos on the allowed list; music = true: the songs (music.youtube.com) instead of the videos. */
    static Set<String> allowedVideoIds(Context c, boolean music) {
        Set<String> out = new HashSet<>();
        JSONArray a = rawSites(c);
        for (int i = 0; i < a.length(); i++) {
            JSONObject s = a.optJSONObject(i);
            if (s == null || SitePolicy.isExpired(s) || "youtube".equals(s.optString("type"))) continue;
            String u = s.optString("url", "");
            String h = SitePolicy.hostOf(u);
            if (h == null || !(SitePolicy.isYoutubeHost(h) || "youtu.be".equals(h))) continue;
            if (SitePolicy.isMusicHost(h) != music) continue; // songs for Music, videos for YouTube
            String id = SitePolicy.youtubeVideoId(u);
            if (id != null) out.add(id);
        }
        return out;
    }

    /** What the MDM app has downloaded (its files/downloads/downloads.json), for YouTube's home page. */
    private static JSONArray downloadedForPages(Context c, boolean music) {
        JSONArray out = new JSONArray();
        if (mode(c) != Mode.AGENT) return out;
        try {
            java.io.File dir = new java.io.File(c.getFilesDir(), "downloads");
            java.io.File index = new java.io.File(dir, "downloads.json");
            if (!index.exists()) return out;
            JSONArray a = new JSONArray(new String(java.nio.file.Files.readAllBytes(index.toPath()), java.nio.charset.StandardCharsets.UTF_8));
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.optJSONObject(i);
                if (o == null || !new java.io.File(dir, o.optString("file")).exists()) continue;
                if ("music".equals(o.optString("k")) != music) continue; // downloaded songs for Music, downloaded videos for YouTube
                out.put(new JSONObject().put("v", o.optString("id")).put("t", o.optString("t")).put("i", o.optString("i")));
            }
        } catch (Exception ignored) {
        }
        return out;
    }

    /** The "Download" button script for YouTube video pages, or null (downloads off, or not inside the MDM app). */
    public static String downloadScript(Context ctx) {
        Context c = ctx.getApplicationContext();
        if (mode(c) != Mode.AGENT || !FilterStore.downloads(c)) return null;
        return com.familymdm.agent.sitepolicy.YoutubeScripts.load("youtube_download.js");
    }

    private static volatile String shelfJs;

    /** "Your channels" and "Your videos" on YouTube's home page (assets/youtube_shelf.js), or null if none. */
    static String shelfScript(Context c) {
        return shelfScript(c, false);
    }

    /** The same for YouTube Music's page (music = true: the songs, "Your music") or YouTube's (the channels and videos). */
    static String shelfScript(Context c, boolean music) {
        try {
            JSONArray channels = new JSONArray(), videos = new JSONArray();
            JSONArray a = rawSites(c);
            for (int i = 0; i < a.length(); i++) {
                JSONObject s = a.optJSONObject(i);
                if (s == null || SitePolicy.isExpired(s)) continue;
                String thumb = s.optString("thumb", "");
                if (!thumb.startsWith("https://")) thumb = "";
                if ("youtube".equals(s.optString("type"))) {
                    if (music) continue; // channels are YouTube's, not Music's
                    String handle = s.optString("id", "");
                    if (!handle.matches("@[a-z0-9._-]{3,30}")) continue;
                    channels.put(new JSONObject().put("h", handle).put("t", s.optString("label", handle).replaceFirst("^YouTube channel ", "")).put("i", thumb));
                } else {
                    String h = SitePolicy.hostOf(s.optString("url", ""));
                    if (h == null || !(SitePolicy.isYoutubeHost(h) || "youtu.be".equals(h))) continue;
                    if (SitePolicy.isMusicHost(h) != music) continue; // Music lists songs, YouTube lists videos
                    String id = SitePolicy.youtubeVideoId(s.optString("url", ""));
                    if (id == null) continue;
                    String t = s.optString("label", "");
                    videos.put(new JSONObject().put("v", id).put("t", "YouTube video".equals(t) || t.equals(h) ? "" : t).put("i", thumb));
                }
            }
            boolean ask = "channels".equals(FilterStore.youtubeMode(c)) && mode(c) != Mode.UNCONFIGURED;
            JSONArray downloads = downloadedForPages(c, music);
            if (channels.length() == 0 && videos.length() == 0 && !ask && downloads.length() == 0) return null;
            return com.familymdm.agent.sitepolicy.YoutubeScripts.shelf(new JSONObject().put("channels", channels).put("videos", videos).put("ask", ask).put("downloads", downloads).put("music", music).toString());
        } catch (Exception e) {
            return null;
        }
    }

    /** Pictures written into the page itself (inline_pictures.js), or null when no picture filter is on for this site. */
    public static String inlineScript(Context ctx, String pageHost) {
        Context c = ctx.getApplicationContext();
        String site = FilterStore.siteMode(c, false, pageHost, pageHost), guard = site != null ? site : FilterStore.pictureGuard(c);
        return "off".equals(guard) || "show".equals(guard) || FilterStore.blockImages(c) ? null : com.familymdm.agent.sitepolicy.YoutubeScripts.load("inline_pictures.js");
    }

    /** One of those pictures: "" = show it as it is, else what to show instead (a "data:" address). Throws when it cannot be checked. */
    public static String inlinePicture(Context ctx, String pageHost, String data) {
        Context c = ctx.getApplicationContext();
        String site = FilterStore.siteMode(c, false, pageHost, pageHost), guard = site != null ? site : FilterStore.pictureGuard(c);
        if ("off".equals(guard) || "show".equals(guard)) return "";
        byte[] raw = InlinePicture.bytes(data);
        byte[] out = PictureGuard.checked(c, raw, "", guard, "nudity".equals(site) ? "nudity" : FilterStore.pictureRemove(c));
        return out == null ? "" : InlinePicture.dataUri(out.length == 0 ? HiddenPicture.of(60, 60) : out);
    }

    private static java.lang.reflect.Method videoLook;
    private static boolean noVideoLook;

    /** Where the skin is in a frame of a video, for video_skin.js: asked of LockGuard, which this Browser is a part of. "{}" when it stands alone. */
    public static String videoLook(Context c, String frame) {
        if (noVideoLook) return "{}";
        try {
            if (videoLook == null) videoLook = Class.forName("com.familymdm.agent.VideoSkin").getMethod("look", Context.class, String.class);
            return (String) videoLook.invoke(null, c.getApplicationContext(), frame);
        } catch (Throwable e) {
            noVideoLook = true;
            return "{}";
        }
    }

    private static volatile String videoSkinJs;

    /** "Cover skin" also covers skin in videos (video_skin.js, one copy for everything), or null when that setting is off. */
    public static String videoScript(Context ctx) {
        return videoScript(ctx, null);
    }

    /** The same for the page at this address. */
    public static String videoScriptForUrl(Context ctx, String url) {
        return videoScript(ctx, SitePolicy.hostOf(url));
    }

    /** The same for the page on pageHost: what was chosen for that site's videos wins over the general setting. */
    public static String videoScript(Context ctx, String pageHost) {
        Context c = ctx.getApplicationContext();
        String site = FilterStore.siteMode(c, true, pageHost, null);
        if (!"skin".equals(site != null ? site : FilterStore.pictureGuard(c))) return null;
        if (videoSkinJs == null) {
            videoSkinJs = com.familymdm.agent.sitepolicy.YoutubeScripts.load("video_skin.js");
        }
        return videoSkinJs;
    }

    /** No installing apps from downloads. */
    public static boolean downloadAllowed(String url, String mimeType) {
        String u = url == null ? "" : url.toLowerCase(java.util.Locale.ROOT);
        return !"application/vnd.android.package-archive".equals(mimeType) && !u.matches("[^?#]*\\.(apk|apks|xapk)([?#].*)?");
    }

    // ---------- our own pages and their buttons ----------

    /** What was asked for from here since the Browser started: its page then says "Asked". */
    private static final java.util.Set<String> asked = java.util.Collections.synchronizedSet(new java.util.HashSet<>());

    /** For how long, from the panel: minutes, "today" (-1), or 0 for always. */
    private static int minutes(String m) {
        if ("today".equals(m)) return -1;
        return m != null && m.matches("\\d{1,5}") ? Integer.parseInt(m) : 0;
    }

    public static void sendRequest(Context ctx, String target, String note) {
        sendRequest(ctx, target, note, 0);
    }

    /** Asks the parent for an address (with an optional note, and for how long): through the MDM app, or straight to the dashboard. */
    public static void sendRequest(Context ctx, String target, String note, int minutes) {
        Context c = ctx.getApplicationContext();
        if (mode(c) == Mode.AGENT) {
            try {
                sendToAgent(c, new Intent().putExtra("url", target).putExtra("note", note == null ? "" : note).putExtra("minutes", minutes));
            } catch (Exception ignored) {
            }
        } else {
            BrowserState.addSiteRequest(c, target, note);
            sync(c, true);
        }
    }

    public static void showPage(WebView v, String url, String html) {
        // The address bar shows the address that was tried, not "about:blank".
        if (v instanceof PageHost) ((PageHost) v).showingPageFor(url != null && url.startsWith("http") ? url : null);
        // Shown as "about:blank", never as the blocked address, so the browser does not take it for that page.
        v.loadDataWithBaseURL("about:blank", html, "text/html", "utf-8", null);
    }

    /** Buttons on our pages (mdmguard://...): ask for access, connect with a code, start page. True if handled. */
    public static boolean handleAction(final Context ctx, final WebView v, String url) {
        if (url == null || !url.startsWith(SCHEME + "://")) return false;
        final Context c = ctx.getApplicationContext();
        Uri u = Uri.parse(url);
        String what = u.getHost() == null ? "" : u.getHost();
        switch (what) {
            case "download": {
                // Inside the MDM app: its downloader does the work (yt-dlp). The page stays as it is.
                String target = u.getQueryParameter("u");
                if (!TextUtils.isEmpty(target)) {
                    try {
                        c.sendBroadcast(new Intent().setClassName(c.getPackageName(), "com.familymdm.agent.DownloadReceiver").putExtra("url", target));
                    } catch (Exception ignored) {
                    }
                }
                return true;
            }
            case "play":
                try {
                    c.startActivity(new Intent().setClassName(c.getPackageName(), "com.familymdm.agent.DownloadPlayerActivity")
                            .putExtra("id", u.getQueryParameter("id")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                } catch (Exception ignored) {
                }
                return true;
            case "ask":
                showPage(v, null, askPage(u.getQueryParameter("u")));
                return true;
            case "moretime":
                // "Ask for more time" on the Time is up page: the Agent turns it into a "More screen time" request on the dashboard.
                sendToAgent(c, new Intent().putExtra("kind", "time"));
                showPage(v, null, page("Sent", "Your parent was asked for more time.", homeButton()));
                return true;
            case "request": {
                String target = u.getQueryParameter("u"), page = target;
                String note = u.getQueryParameter("note") != null ? u.getQueryParameter("note") : u.getQueryParameter("n");
                String host = TextUtils.isEmpty(target) ? null : SitePolicy.hostOf(target);
                if (host != null && "site".equals(u.getQueryParameter("s"))) {
                    target = "https://" + host + "/";
                    if (!page.replaceFirst("^https?://[^/?#]+/?", "").isEmpty()) note = ("Wants the whole site. " + (note == null ? "" : note)).trim();
                }
                if (!TextUtils.isEmpty(target) && (host != null && SitePolicy.isYoutubeHost(host) ? FilterStore.mayAsk(c) : FilterStore.mayAsk(c, target))) {
                    sendRequest(c, target, note, minutes(u.getQueryParameter("m")));
                    asked.add(target);
                }
                showPage(v, null, host != null ? com.familymdm.agent.sitepolicy.BlockedPage.asked(page) : page("Asked", "You get a notification with the answer.", homeButton()));
                return true;
            }
            case "connect": {
                final String code = u.getQueryParameter("code") == null ? "" : u.getQueryParameter("code").trim();
                final String server = BrowserApp.defaultServer(c);
                if (code.isEmpty() || server.isEmpty()) {
                    showPage(v, null, connectPage(server.isEmpty() ? "This copy has no dashboard address built in." : "Type the code first."));
                    return true;
                }
                showPage(v, null, page("Connecting…", "", ""));
                new Thread(() -> {
                    String err = null;
                    try {
                        JSONObject info = new JSONObject();
                        info.put("manufacturer", Build.MANUFACTURER);
                        info.put("model", Build.MODEL);
                        JSONObject body = new JSONObject();
                        body.put("code", code);
                        body.put("info", info);
                        JSONObject reply = Api.post(server.replaceAll("/+$", "") + "/browser/enroll", body, null);
                        BrowserState.setOnline(c, server.replaceAll("/+$", ""), reply.getString("token"));
                        sync(c, true);
                    } catch (Exception e) {
                        err = e.getMessage();
                    }
                    final String error = err;
                    v.post(() -> showPage(v, null, error == null
                            ? page("Connected", "This Browser now follows the family dashboard.", homeButton())
                            : connectPage("Could not connect: " + error)));
                }).start();
                return true;
            }
            case "start":
                showPage(v, null, startPage(c));
                return true;
            case "back":
                // Back to the last page that did open (the history fills with copies of the blocked page).
                if (v instanceof PageHost && ((PageHost) v).lastAllowedPage() != null) v.loadUrl(((PageHost) v).lastAllowedPage());
                else if (v.canGoBack()) v.goBack();
                else showPage(v, null, startPage(c));
                return true;
            default:
                return true;
        }
    }

    /** The page for a site that could not be reached, in plain colours: nothing was refused here. */
    public static String notReached(String url, boolean online) {
        String host = SitePolicy.hostOf(url);
        return "<!doctype html><meta name=viewport content='width=device-width,initial-scale=1'><meta name=color-scheme content='light dark'><style>"
                + "body{margin:0;min-height:90vh;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 36px;box-sizing:border-box;font-family:Roboto,sans-serif;background:#fff;color:#202124}"
                + "svg{width:88px;height:88px;fill:#9aa0a6}h1{font-size:21px;font-weight:500;margin:20px 0 8px}p{margin:0;font-size:15px;line-height:22px;color:#5f6368;overflow-wrap:anywhere}"
                + "a{display:inline-block;margin-top:22px;height:40px;line-height:40px;padding:0 22px;border-radius:20px;background:#0b57d0;color:#fff;text-decoration:none;font-size:14px;font-weight:500}"
                + "@media(prefers-color-scheme:dark){body{background:#202124;color:#e8eaed}p{color:#9aa0a6}a{background:#a8c7fa;color:#062e6f}}</style>"
                + "<svg viewBox='0 0 24 24'><path d='M4.400 3.200L3.200 4.400l3 3A15 15 0 001 10l1.700 1.900a12.500 12.500 0 015.400-2.700l2.200 2.200a9.500 9.500 0 00-5.200 2.800l1.700 1.900a7 7 0 015.800-2.200L20 21.200 21.200 20zM12 17.200a2.200 2.200 0 100 4.400 2.200 2.200 0 000-4.400zM23 10a16 16 0 00-12.700-3.700l2.300 2.300A13.400 13.400 0 0121.300 11.900zM18.900 14.200a9.500 9.500 0 00-3.200-2.100l2.300 2.900z'/></svg>"
                + "<h1>" + (online ? "This page didn't open" : "You're offline") + "</h1><p>" + (online ? esc(host == null ? "The site" : host) + " did not answer. Check the address, or try again in a while." : "Check the Wi-Fi or mobile data.") + "</p>"
                + "<a href='" + esc(url) + "'>Try again</a>";
    }

    /** The start page: the allowed sites, as buttons. */
    public static String startPage(Context ctx) {
        Context c = ctx.getApplicationContext();
        if (mode(c) == Mode.UNCONFIGURED) return connectPage(null);
        StringBuilder b = new StringBuilder();
        for (SitePolicy.Site s : sites(c)) b.append("<a class=b href='").append(esc(s.url)).append("'>").append(esc(s.label)).append("</a>");
        String intro = "off".equals(FilterStore.tier(c)) ? (b.length() == 0 ? "No sites are allowed yet." : "Allowed sites:") : "Search or type an address above.";
        return page("Browser", intro, b.toString());
    }

    /** True when `url` is the browser's home page and it would not open: show the start page instead. */
    public static boolean useStartPage(Context ctx, String url, String homePage) {
        return url != null && url.equals(homePage) && !check(ctx, url, null).allow;
    }

    public static String connectPage(String error) {
        return page("Connect this Browser", (error != null ? "<p class=n>" + esc(error) + "</p>" : "")
                        + "On the family dashboard: Add device → Browser. Type the code it shows.",
                "<form onsubmit=\"location.href='" + SCHEME + "://connect?code='+encodeURIComponent(this.c.value);return false\">"
                        + "<input name=c autocapitalize=characters autocomplete=off placeholder='Code'>"
                        + "<button class=b>Connect</button></form>");
    }

    private static String askButton(String url, String label) {
        return "<a class=b href='" + SCHEME + "://ask?u=" + Uri.encode(url) + "'>" + esc(label) + "</a>";
    }

    /**
     * "Ask your parent": which page (already known, or typed: a link or just a name, which becomes a
     * YouTube search the parent can run from the dashboard) and a message.
     */
    static String askPage(String url) {
        boolean known = url != null && !url.isEmpty();
        String field = known
                ? "<p>" + esc(url) + "</p><input type=hidden name=w value='x'>"
                : "<input name=w autocomplete=off placeholder='A link, or the name of a channel or video'>";
        // Which do they want: this one page, or the whole site? (Not offered on YouTube: its pages are asked for one channel or video at a time.)
        String host = known ? SitePolicy.hostOf(url) : null;
        boolean ytHost = host != null && (SitePolicy.isYoutubeHost(host) || "youtu.be".equals(host));
        String scope = known && host != null && url.startsWith("http") && !ytHost
                ? "<p style='margin-bottom:2px'>Which do you want to open?</p><select name=s>"
                + "<option value=page>Just this page</option><option value=site>The whole site (" + esc(host) + ")</option></select><input type=hidden name=h value='" + esc(host) + "'>"
                : "<input type=hidden name=s value=page><input type=hidden name=h value=''>";
        return page(known ? "Ask your parent" : "Ask for a channel or video", known ? "Your parent gets this on the dashboard." : "Paste a link, or write what you are looking for.",
                "<form onsubmit=\"var v=this.w.value.trim();if(!v)return false;var u=this.u.value||(/youtu\\.?be|youtube\\.com|^https?:/i.test(v)?(v.indexOf('://')<0?'https://'+v:v):'https://www.youtube.com/results?search_query='+encodeURIComponent(v));"
                        + "var nn=this.n.value.trim();if(this.s.value=='site'&&this.h.value){u='https://'+this.h.value+'/';nn='Wants the whole site. '+nn}"
                        + "location.href='" + SCHEME + "://request?u='+encodeURIComponent(u)+'&note='+encodeURIComponent(nn);return false\">"
                        + "<input type=hidden name=u value='" + (known ? esc(url) : "") + "'>" + field + scope
                        + "<textarea name=n rows=3 placeholder='Message to your parent (optional)'></textarea>"
                        + "<button class=b>Send</button></form>" + homeButton());
    }

    private static String homeButton() {
        return "<a class='b o' href='" + SCHEME + "://start'>Go to the start page</a>";
    }

    private static String backButton() {
        return "<a class=b href='" + SCHEME + "://back'>Go back</a>";
    }

    /** The page for something that does not open here, with a line only when it says something. */
    static String notAllowed(String url, String reason, String extraHtml) {
        extraHtml = backButton() + (extraHtml == null ? "" : extraHtml.replace("class=b href='" + SCHEME + "://ask", "class='b o' href='" + SCHEME + "://ask"));
        return com.familymdm.agent.sitepolicy.BlockedPage.notAllowed(url, reason, extraHtml);
    }

    static String page(String title, String body, String buttons) {
        return com.familymdm.agent.sitepolicy.BlockedPage.raw(title, body == null || body.isEmpty() ? "" : "<p>" + body + "</p>", buttons);
    }

    private static String esc(String s) {
        if (s == null) return "";
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("'", "&#39;").replace("\"", "&quot;");
    }
}
