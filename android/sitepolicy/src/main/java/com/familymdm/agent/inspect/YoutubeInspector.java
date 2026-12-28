package com.familymdm.agent.inspect;

import com.familymdm.agent.sitepolicy.SitePolicy;
import com.familymdm.agent.sitepolicy.YoutubeRestricted;

import java.nio.charset.StandardCharsets;
import java.util.Set;

/**
 * The rules for "restricted YouTube" (see YoutubeRestricted), applied to every browser on the phone
 * through the inspection proxy instead of only inside our own browsers.
 *
 *  - Every request to YouTube carries "YouTube-Restrict: Strict". That is the header Google
 *    documents for network filters, and because it goes on every request (not just the first page)
 *    it covers YouTube's search and its in-page loading too.
 *  - Opening the home page shows a plain search box instead of the recommendation feed.
 *  - Shorts, feeds, trending and other pages that are not search, a video or a channel are refused.
 *  - The suggestions and comments around a video are hidden.
 *
 * Anything not on YouTube is left alone. Hosts in `bypass` are not even looked inside.
 */
public final class YoutubeInspector implements InspectProxy.Inspector {
    private final boolean restricted;
    private final Set<String> bypass;

    private final boolean blockImages;
    private final Set<String> imagesAllow;
    // A 1x1 see-through picture, sent in place of a blocked one so pages keep their shape without "broken image" marks.
    private static final byte[] BLANK_GIF = {0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 0, 1, 0, (byte) 0x80, 0, 0, 0, 0, 0, (byte) 0xff, (byte) 0xff, (byte) 0xff,
            0x21, (byte) 0xf9, 4, 1, 0, 0, 0, 0, 0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x44, 1, 0, 0x3b};

    public YoutubeInspector(boolean restricted, Set<String> bypass) {
        this(restricted, bypass, false, java.util.Collections.<String>emptySet());
    }

    private final java.util.List<String> blockedWords;
    private volatile boolean blockImageSearch, blockAi;

    /**
     * "Pictures in our Browser" carried over to every browser that goes through Inspection: each
     * picture is handed to this before the browser gets it. Returns the picture to show instead
     * (grey, or with skin covered), or null to leave it as it is.
     */
    public interface PictureFilter {
        byte[] filter(byte[] picture);

        /** The same, knowing which browser asked (its User-Agent), so each browser can have its own picture level. */
        default byte[] filter(byte[] picture, String userAgent) {
            return filter(picture);
        }

        /** What this filter does, in any words that change when it does something else (see PictureCache). */
        default String settings(String userAgent) {
            return "on";
        }
    }

    @Override
    public String pictureSettings(InspectProxy.Request r) {
        PictureFilter f = pictureFilterFor(r);
        return f == null ? null : f.settings(r.headers == null ? null : r.headers.get("User-Agent"));
    }

    private volatile PictureFilter pictureFilter;
    private volatile String pageScript;
    private volatile boolean youtubeOff;
    private volatile String youtubeAdScript;
    private volatile String kindsScript;
    private volatile boolean strictSearch;

    // ---- "Only what I allow" (null scripts: off) ----
    private volatile String channelScripts;
    private volatile Set<String> allowedHandles = java.util.Collections.emptySet();
    private volatile Set<String> allowedVideos = java.util.Collections.emptySet();
    /** The songs of YouTube Music (music.youtube.com), kept apart from the videos of YouTube. */
    private volatile Set<String> allowedSongs = java.util.Collections.emptySet();
    private volatile String musicScripts;

    /**
     * "Only what I allow" in every browser that goes through Inspection: YouTube's home page (its feed
     * emptied, the allowed channels and videos shown), the allowed videos, the allowed channels and
     * their videos open; the rest of YouTube is refused, and every other video on a page is covered.
     * handles: the allowed channels (lower-case "@handle"), null to switch it off. pageScripts: the
     * &lt;script&gt; tags for its pages (the panel and the cover/guard script).
     */
    public void setYoutubeChannels(Set<String> handles, Set<String> videos, String pageScripts) {
        // One list for both (what an older caller means): the same videos and scripts on YouTube Music too.
        setYoutubeChannels(handles, videos, videos, pageScripts, pageScripts);
    }

    /**
     * The same with YouTube Music kept apart: videos and pageScripts are for YouTube (youtube.com, m.youtube.com, youtu.be), songs and
     * musicScripts for YouTube Music (music.youtube.com). A song never opens on YouTube and a video never opens on YouTube Music, and each
     * home page lists only its own.
     */
    public void setYoutubeChannels(Set<String> handles, Set<String> videos, Set<String> songs, String pageScripts, String musicPageScripts) {
        if (handles == null) {
            channelScripts = null;
            musicScripts = null;
            return;
        }
        allowedHandles = handles;
        allowedVideos = videos == null ? java.util.Collections.<String>emptySet() : videos;
        allowedSongs = songs == null ? java.util.Collections.<String>emptySet() : songs;
        channelScripts = pageScripts == null ? "" : pageScripts;
        musicScripts = musicPageScripts == null ? "" : musicPageScripts;
    }

    /** The scripts for this YouTube address: Music's own on music.youtube.com. */
    private String scriptsFor(String host) {
        return SitePolicy.isMusicHost(host) ? musicScripts : channelScripts;
    }

    private boolean channels(String host) {
        return channelScripts != null && isYoutube(host);
    }

    /** "Only what I allow": is this YouTube page refused before it is even fetched? (Videos and /channel/ pages are decided when they arrive.) */
    boolean channelsRefuses(String url) {
        int kind = SitePolicy.youtubeKind(url);
        if (kind == SitePolicy.YT_HOME || kind == SitePolicy.YT_SYSTEM || SitePolicy.youtubeVideoId(url) != null) return false;
        String handle = SitePolicy.youtubeChannelHandle(url);
        if (handle != null && allowedHandles.contains(handle.toLowerCase(java.util.Locale.ROOT))) return false;
        return !pathOf(url).startsWith("/channel/");
    }

    private static String pathOf(String url) {
        try {
            String p = com.familymdm.agent.sitepolicy.Urls.uri(url).getPath();
            return p == null ? "" : p;
        } catch (Exception e) {
            return "";
        }
    }

    private static final java.util.regex.Pattern OWNER = java.util.regex.Pattern.compile("\"ownerProfileUrl\":\"https?://(?:www\\.)?youtube\\.com/(@[A-Za-z0-9._-]{3,30})\"");
    private static final java.util.regex.Pattern VANITY = java.util.regex.Pattern.compile("\"vanityChannelUrl\":\"https?://(?:www\\.)?youtube\\.com/(@[A-Za-z0-9._-]{3,30})\"");
    private static final java.util.regex.Pattern BASE_URL = java.util.regex.Pattern.compile("\"canonicalBaseUrl\":\"/(@[A-Za-z0-9._-]{3,30})\"");

    /** YouTube's data in the page, in plain quotes (the mobile site writes it with \x22 and \/). */
    private static String plain(String html) {
        return html.replace("\\x22", "\"").replace("\\x2F", "/").replace("\\x2f", "/").replace("\\/", "/");
    }

    /** Who made the video on this page (its "@handle", lower case), from YouTube's own data, or null. */
    static String ownerOf(String html) {
        String h = plain(html);
        java.util.regex.Matcher m = OWNER.matcher(h);
        if (m.find()) return m.group(1).toLowerCase(java.util.Locale.ROOT);
        int i = h.indexOf("\"videoOwnerRenderer\"");
        if (i >= 0) {
            m = BASE_URL.matcher(h);
            if (m.find(i) && m.start() - i < 6000) return m.group(1).toLowerCase(java.util.Locale.ROOT);
        }
        return null;
    }

    /** "Only what I allow": may this YouTube page (as it arrived) be shown? */
    boolean channelPageAllowed(String url, String html) {
        String vid = SitePolicy.youtubeVideoId(url);
        if (vid != null) {
            if (SitePolicy.isMusicHost(SitePolicy.hostOf(url))) return allowedSongs.contains(vid); // a song: only the approved ones (channels are not Music's)
            if (allowedVideos.contains(vid)) return true;
            String owner = ownerOf(html);
            return owner != null && allowedHandles.contains(owner);
        }
        if (pathOf(url).startsWith("/channel/")) {
            java.util.regex.Matcher m = VANITY.matcher(plain(html));
            return m.find() && allowedHandles.contains(m.group(1).toLowerCase(java.util.Locale.ROOT));
        }
        return true;
    }

    private static String notAllowedYoutube(String url) {
        return com.familymdm.agent.sitepolicy.BlockedPage.notAllowed(url, "Only the YouTube channels and videos that were allowed open here.",
                "<a class=b href='#' onclick='history.back();return false'>Go back</a><a class='b o' href='/'>Go to YouTube&#39;s home page</a>");
    }

    /** The Strict level: explicit searches get "you're better than that" (blocked words always do). */
    public void setStrictSearch(boolean on) {
        strictSearch = on;
    }

    /** "Block ads": YouTube pages get the ad remover, and ad-only requests are answered empty. */
    public void setYoutubeAdBlock(String js) {
        youtubeAdScript = js == null || js.isEmpty() ? null : js;
    }

    /** YouTube "Off": its pages do not open. */
    public void setYoutubeOff(boolean off) {
        youtubeOff = off;
    }

    /** A script added to every web page (the video skin covering); null for none. */
    public void setPageScript(String js) {
        pageScript = js == null || js.isEmpty() ? null : js;
    }

    /** The video skin covering, packed with this code (video_skin.js, same as the Browser's). */
    public static String videoSkinScript() {
        return resource("video_skin.js");
    }

    /** Videos checked for nudity only: frames are sent to the phone's own filter (https://ask.mdm.invalid/nudity) and a video that may show nudity is covered (video_nudity.js). */
    public static String videoNudityScript() {
        return resource("video_nudity.js");
    }

    private static String resource(String name) {
        try (java.io.InputStream in = YoutubeInspector.class.getResourceAsStream(name)) {
            if (in == null) return null;
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            byte[] b = new byte[8192];
            for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
            return out.toString("UTF-8");
        } catch (java.io.IOException e) {
            return null;
        }
    }
    private volatile Set<String> noPictureSites = java.util.Collections.emptySet();

    /** "No pictures on these sites": a picture on (or from) one of them is replaced by a blank one. */
    public void setNoPictureSites(Set<String> sites) {
        noPictureSites = sites == null ? java.util.Collections.<String>emptySet() : sites;
    }

    // ---- videos on web pages (not YouTube: it has its own choices) ----
    private volatile boolean blockVideos;
    private volatile Set<String> videoAllow = java.util.Collections.emptySet();
    private volatile Set<String> noVideoSites = java.util.Collections.emptySet();

    /** "Block videos": everywhere (all = true) except the sites in allow, and always on the sites in block. */
    public void setVideoRules(boolean all, Set<String> allow, Set<String> block) {
        blockVideos = all;
        videoAllow = allow == null ? java.util.Collections.<String>emptySet() : allow;
        noVideoSites = block == null ? java.util.Collections.<String>emptySet() : block;
    }

    /** Are videos blocked on pages of this site? */
    boolean videosBlockedOn(String host) {
        if (host == null || isYoutube(host)) return false;
        if (inList(noVideoSites, host)) return true;
        return blockVideos && !inList(videoAllow, host);
    }

    private static final java.util.regex.Pattern VIDEO_PATH = java.util.regex.Pattern.compile("[^?]*\\.(mp4|m4v|webm|mov|mkv|ogv|m3u8|mpd|m4s|ts)(\\?.*)?", java.util.regex.Pattern.CASE_INSENSITIVE);

    /** A video file or stream on a page of a site whose videos are blocked (or from such a site). */
    private boolean videoBlocked(InspectProxy.Request r) {
        if (!r.method.equals("GET") || (!blockVideos && noVideoSites.isEmpty())) return false;
        String referer = SitePolicy.hostOf(r.headers.get("Referer"));
        boolean perSite = inList(noVideoSites, referer) || inList(noVideoSites, r.host);
        if (!blockVideos && !perSite) return false;
        if (isYoutube(r.host) || (referer != null && isYoutube(referer))) return false;
        String dest = r.headers.get("Sec-Fetch-Dest");
        boolean video = "video".equals(dest) || ((dest == null || "empty".equals(dest)) && VIDEO_PATH.matcher(r.path).matches());
        if (!video) return false;
        if (perSite) return true;
        return !inList(videoAllow, referer) && !inList(videoAllow, r.host);
    }

    /** Added to the pages of a site whose videos are blocked: no video element shows or plays. */
    private static final String NO_VIDEO_TAG = "<style>video{display:none!important}</style><script>(function(){function k(){var v=document.querySelectorAll('video');"
            + "for(var i=0;i<v.length;i++){if(v[i].__mdmNo)continue;v[i].__mdmNo=1;try{v[i].pause();v[i].removeAttribute('src');v[i].load();}catch(e){}}}"
            + "k();new MutationObserver(k).observe(document.documentElement,{childList:true,subtree:true});})();</script>";

    private static boolean inList(Set<String> list, String host) {
        if (host == null) return false;
        String h = host.toLowerCase(java.util.Locale.ROOT);
        for (String a : list) if (h.equals(a) || h.endsWith("." + a)) return true;
        return false;
    }

    public void setPictureFilter(PictureFilter f) {
        pictureFilter = f;
    }

    // ---- "Filter" chosen for one site: its pictures and its videos are checked even when no filter is on everywhere (each is chosen on its own) ----
    private volatile Set<String> filterPictureSites = java.util.Collections.emptySet();
    private volatile Set<String> filterVideoSites = java.util.Collections.emptySet();
    private volatile PictureFilter sitePictureFilter;
    private volatile String siteVideoScript;

    /** pictureSites / videoSites: the sites with Filter chosen for their pictures / their videos; picturesFilter and videoScript do the checking there. */
    public void setSiteFilters(Set<String> pictureSites, Set<String> videoSites, PictureFilter picturesFilter, String videoScript) {
        filterPictureSites = pictureSites == null ? java.util.Collections.<String>emptySet() : pictureSites;
        filterVideoSites = videoSites == null ? java.util.Collections.<String>emptySet() : videoSites;
        sitePictureFilter = picturesFilter;
        siteVideoScript = videoScript;
    }

    // ---- "Filter nudity only" chosen for one site: the same, but only what may show nudity is covered (no skin covering) ----
    private volatile Set<String> nudityPictureSites = java.util.Collections.emptySet();
    private volatile Set<String> nudityVideoSites = java.util.Collections.emptySet();
    private volatile PictureFilter nudityPictureFilter;
    private volatile String nudityVideoScript;

    /** Like {@link #setSiteFilters}, for the sites where only nudity is to be covered (pictures and videos each on their own). */
    public void setSiteNudityFilters(Set<String> pictureSites, Set<String> videoSites, PictureFilter picturesFilter, String videoScript) {
        nudityPictureSites = pictureSites == null ? java.util.Collections.<String>emptySet() : pictureSites;
        nudityVideoSites = videoSites == null ? java.util.Collections.<String>emptySet() : videoSites;
        nudityPictureFilter = picturesFilter;
        nudityVideoScript = videoScript;
    }

    /** The filter for a picture on (or from) a site with a Filter chosen (the site's choice wins over the general filter), else the general one (null: the picture is left as it is). */
    PictureFilter pictureFilterFor(InspectProxy.Request r) {
        String referer = null;
        boolean refererRead = false;
        if (!nudityPictureSites.isEmpty() && nudityPictureFilter != null) {
            referer = SitePolicy.hostOf(r.headers.get("Referer"));
            refererRead = true;
            if (inList(nudityPictureSites, referer) || inList(nudityPictureSites, r.host)) return nudityPictureFilter;
        }
        if (!filterPictureSites.isEmpty() && sitePictureFilter != null) {
            if (!refererRead) referer = SitePolicy.hostOf(r.headers.get("Referer"));
            refererRead = true;
            if (inList(filterPictureSites, referer) || inList(filterPictureSites, r.host)) return sitePictureFilter;
        }
        // "Show as they are" chosen for a site: its pictures are left alone, even when a general filter is on for the phone.
        if (!showPictureSites.isEmpty() && pictureFilter != null) {
            if (!refererRead) referer = SitePolicy.hostOf(r.headers.get("Referer"));
            if (inList(showPictureSites, referer) || inList(showPictureSites, r.host)) return null;
        }
        return pictureFilter;
    }

    private volatile Set<String> showPictureSites = java.util.Collections.emptySet();

    /** The sites with "Show as they are" chosen for their pictures: the general picture filter skips them. */
    public void setShowPictureSites(Set<String> sites) {
        showPictureSites = sites == null ? java.util.Collections.<String>emptySet() : sites;
    }

    /** The page script for a page: the one chosen for the site's videos (nudity only, or nudity and skin), else the general one (skin covered in videos everywhere). */
    String pageScriptFor(InspectProxy.Request r) {
        String videos = videoScriptFor(r), pictures = !isDocument(r) || pictureFilterFor(r) == null ? null : inlinePicturesScript();
        return videos == null ? pictures : pictures == null ? videos : pictures + "\n;" + videos;
    }

    private static volatile String inlinePictures;

    private static final java.util.regex.Pattern IMG = java.util.regex.Pattern.compile("<img(?=[\\s/])(?![^>]{0,3000}\\bloading\\s*=)", java.util.regex.Pattern.CASE_INSENSITIVE);

    /**
     * Pictures are fetched when they come near the screen, not all at once: each has to be checked, and the ones somebody is
     * looking at should not wait for a hundred others further down. Without quotes, so it fits into a page's own scripts too.
     */
    static String lazyPictures(String html) {
        return IMG.matcher(html).replaceAll("<img loading=lazy");
    }

    /** Pictures written into the page itself are checked too (inline_pictures.js). */
    public static String inlinePicturesScript() {
        if (inlinePictures == null) inlinePictures = resource("inline_pictures.js");
        return inlinePictures;
    }

    /** A picture that was inside a page, sent by inline_pictures.js: what to show instead, or null to show it as it is. The page's own site decides which filter. */
    public byte[] inlinePicture(InspectProxy.Request r, byte[] picture) {
        PictureFilter f = pictureFilterFor(r);
        if (f == null || !looksLikePicture(picture)) return null;
        return f.filter(picture, r.headers == null ? null : r.headers.get("User-Agent"));
    }

    String videoScriptFor(InspectProxy.Request r) {
        if (nudityVideoScript != null && !nudityVideoSites.isEmpty() && inList(nudityVideoSites, r.host)) return nudityVideoScript;
        if (siteVideoScript != null && !filterVideoSites.isEmpty() && inList(filterVideoSites, r.host)) return siteVideoScript;
        // "Allow as they are" chosen for a site's videos: the general video cover skips it.
        if (pageScript != null && inList(videoAllow, r.host)) return null;
        return pageScript;
    }

    private boolean filtersPicture(InspectProxy.Request r, String contentType) {
        if (pictureFilterFor(r) == null || !r.method.equals("GET")) return false;
        String ct = contentType.toLowerCase(java.util.Locale.ROOT);
        return ct.startsWith("image/") && !ct.contains("svg");
    }

    /** Pictures are told apart from pages by their first bytes (JPEG, PNG, GIF, WebP, BMP, AVIF/HEIF). */
    static boolean looksLikePicture(byte[] b) {
        if (b == null || b.length < 12) return false;
        if ((b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8) return true;
        if ((b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G') return true;
        if (b[0] == 'G' && b[1] == 'I' && b[2] == 'F') return true;
        if (b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F' && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') return true;
        if (b[0] == 'B' && b[1] == 'M') return true;
        return b[4] == 'f' && b[5] == 't' && b[6] == 'y' && b[7] == 'p';
    }

    /** The "Images" tab of Google, Bing and DuckDuckGo is refused (see ProtectionRules.isImageSearch). */
    public void setBlockAi(boolean on) {
        blockAi = on; // the AI inside search engines (AiSite.inside); whole websites are the filter's business
    }

    public void setBlockImageSearch(boolean on) {
        blockImageSearch = on;
    }

    /** blockImages: replace every picture on web pages with a blank, except on (or from) the sites in imagesAllow. */
    public YoutubeInspector(boolean restricted, Set<String> bypass, boolean blockImages, Set<String> imagesAllow) {
        this(restricted, bypass, blockImages, imagesAllow, java.util.Collections.<String>emptyList());
    }

    /** blockedWords: a page (or search) whose address contains one is refused. See WordFilter. */
    public YoutubeInspector(boolean restricted, Set<String> bypass, boolean blockImages, Set<String> imagesAllow, java.util.List<String> blockedWords) {
        this.blockedWords = blockedWords;
        this.restricted = restricted;
        this.bypass = bypass;
        this.blockImages = blockImages;
        this.imagesAllow = imagesAllow;
    }

    private boolean listed(String host) {
        if (host == null) return false;
        for (String a : imagesAllow) if (host.equals(a) || host.endsWith("." + a)) return true;
        return false;
    }

    private volatile boolean musicPictures;
    private volatile String restrictLevel; // "Strict" or "Moderate" when YouTube's own Restricted Mode is forced from the dashboard, otherwise null

    /** The dashboard's "YouTube Restricted Mode": every request to YouTube and YouTube Music carries Google's Restricted Mode header (the DNS method does not cover music.youtube.com). */
    public void setRestrictLevel(String level) {
        restrictLevel = level;
    }

    /** YouTube Music: with "No pictures" on, let the page's own album art through (the page script then shows it only where the parent allows). */
    public void setMusicPictures(boolean on) {
        musicPictures = on;
    }

    /** The video id in a YouTube picture address (/vi/ID/mqdefault.jpg, /vi_webp/ID/...), or null. */
    static String thumbnailId(String path) {
        if (path == null) return null;
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("^/vi(?:_webp)?/([A-Za-z0-9_-]{11})/").matcher(path);
        return m.find() ? m.group(1) : null;
    }

    private boolean imageBlocked(InspectProxy.Request r) {
        if (!r.method.equals("GET")) return false;
        boolean perSite = !noPictureSites.isEmpty() && (inList(noPictureSites, SitePolicy.hostOf(r.headers.get("Referer"))) || inList(noPictureSites, r.host));
        if (!blockImages && !perSite) return false;
        String dest = r.headers.get("Sec-Fetch-Dest");
        boolean image = dest != null ? dest.equals("image")
                : r.path.toLowerCase(java.util.Locale.ROOT).matches("[^?]*\\.(jpe?g|png|gif|webp|avif|bmp|svg|ico)(\\?.*)?");
        if (!image) return false;
        if (perSite) return true;
        // The picture of a song or video the parent approved always shows, even with "No pictures" on.
        String picId = thumbnailId(r.path);
        if (picId != null && (allowedVideos.contains(picId) || allowedSongs.contains(picId))) return false;
        // YouTube Music's own art (which pictures show is decided on the page).
        if (musicPictures && "music.youtube.com".equals(SitePolicy.hostOf(r.headers.get("Referer")))) return false;
        // Allowed if the page showing it, or the picture's own site, is on the "show pictures" list.
        return !listed(SitePolicy.hostOf(r.headers.get("Referer"))) && !listed(SitePolicy.hostOf(r.host));
    }

    static boolean isYoutube(String host) {
        String h = host.toLowerCase(java.util.Locale.ROOT);
        return h.equals("youtube.com") || h.endsWith(".youtube.com") || h.equals("youtu.be")
                || h.equals("youtube-nocookie.com") || h.endsWith(".youtube-nocookie.com") || h.equals("youtubei.googleapis.com");
    }

    @Override
    public boolean bypass(String host, int port) {
        String h = host.toLowerCase(java.util.Locale.ROOT);
        for (String b : bypass) if (h.equals(b) || h.endsWith("." + b)) return true;
        return false;
    }

    /**
     * "Kinds of videos" (YoutubeKinds): the script for YouTube's pages and for its players inside other sites, or null. YouTube Music has its own
     * choice and is left alone.
     */
    public void setYoutubeKinds(String js) {
        kindsScript = js == null || js.isEmpty() ? null : js;
    }

    private boolean kinds(InspectProxy.Request r) {
        return kindsScript != null && isYoutube(r.host) && !SitePolicy.isMusicHost(r.host) && !isAddon(r) && (isDocument(r) || isFrame(r));
    }

    /** A page inside another page, such as YouTube's player on somebody's site. */
    private static boolean isFrame(InspectProxy.Request r) {
        String dest = r.headers.get("Sec-Fetch-Dest");
        return r.method.equals("GET") && ("iframe".equals(dest) || "frame".equals(dest) || "embed".equals(dest) || "object".equals(dest));
    }

    private static boolean isDocument(InspectProxy.Request r) {
        if (!r.method.equals("GET")) return false;
        String dest = r.headers.get("Sec-Fetch-Dest");
        if (dest != null) return dest.equals("document");
        String accept = r.headers.get("Accept");
        return accept != null && accept.startsWith("text/html");
    }

    @Override
    public InspectProxy.Response onRequest(InspectProxy.Request r) {
        if (imageBlocked(r)) return new InspectProxy.Response(200, "image/gif", BLANK_GIF);
        if (videoBlocked(r)) return new InspectProxy.Response(403, "text/plain", "Videos are turned off here.".getBytes(StandardCharsets.UTF_8));
        if (youtubeAdScript != null && com.familymdm.agent.sitepolicy.YoutubeScripts.isAdRequest(r.url())) return new InspectProxy.Response(200, "text/plain", new byte[0]);
        if (isDocument(r)) {
            String searched = com.familymdm.agent.sitepolicy.BadSearch.query(r.url());
            if (searched != null && com.familymdm.agent.sitepolicy.BadSearch.isBad(searched, strictSearch, blockedWords))
                return InspectProxy.Response.html(200, com.familymdm.agent.sitepolicy.BadSearch.page(null));
        }
        if (youtubeOff && isDocument(r) && isYoutube(r.host)) {
            return InspectProxy.Response.html(403, com.familymdm.agent.sitepolicy.BlockedPage.notAllowed(r.url(), "YouTube is turned off on this phone.", null));
        }
        if (blockImageSearch && isDocument(r) && com.familymdm.agent.sitepolicy.ProtectionRules.isImageSearch(r.url())) {
            return InspectProxy.Response.html(403, com.familymdm.agent.sitepolicy.BlockedPage.notAllowed(r.url(), "Image search is turned off on this phone.", null));
        }
        if (blockAi && isDocument(r) && com.familymdm.agent.sitepolicy.AiSite.inside(r.url())) {
            return InspectProxy.Response.html(403, com.familymdm.agent.sitepolicy.BlockedPage.notAllowed(r.url(), "AI is turned off on this phone.", null));
        }
        if (!blockedWords.isEmpty() && isDocument(r) && com.familymdm.agent.sitepolicy.WordFilter.match(r.url(), blockedWords) != null) {
            return InspectProxy.Response.html(403, com.familymdm.agent.sitepolicy.BlockedPage.notAllowed(r.url(), "This page has a blocked word in it.", null));
        }
        if (channels(r.host) && isDocument(r) && r.host.toLowerCase(java.util.Locale.ROOT).matches("(www\\.|m\\.)?youtube\\.com") && channelsRefuses(r.url())) {
            return InspectProxy.Response.html(403, notAllowedYoutube(r.url()));
        }
        String level = restrictLevel;
        if (level != null && isYoutube(r.host)) r.headers.set(YoutubeRestricted.RESTRICT_HEADER, level);
        if (!restricted || !isYoutube(r.host)) return null;
        r.headers.set(YoutubeRestricted.RESTRICT_HEADER, YoutubeRestricted.RESTRICT_VALUE);
        if (!isDocument(r)) return null;
        String url = r.url();
        int kind = SitePolicy.youtubeKind(url);
        if (kind == SitePolicy.YT_HOME) return null; // YouTube's own home page; its feed is emptied by the script added to the page
        if (!SitePolicy.youtubeRestrictedAllows(url) && r.host.toLowerCase(java.util.Locale.ROOT).matches(".*youtube(-nocookie)?\\.com|youtu\\.be")) {
            return InspectProxy.Response.html(403, com.familymdm.agent.sitepolicy.BlockedPage.notAllowed(r.url(), "This part of YouTube isn't available.", null));
        }
        return null;
    }

    /**
     * The YouTube and YouTube Music icons inside the MDM app add their own scripts and rules to the page, and say so in
     * their browser name ("MDMAddon/"). Nothing is added for them here: this copy of the home list would come first,
     * and the icon's own list (Music songs, Download buttons, Ask for...) would never show.
     */
    private static boolean isAddon(InspectProxy.Request r) {
        String ua = r.headers == null ? null : r.headers.get("User-Agent");
        return ua != null && ua.contains("MDMAddon/");
    }

    /** Looks at the words of a page from a site nobody knows yet, before the browser gets it. */
    public interface PageCheck {
        boolean wants(String host);

        /** The page to show instead of this one, or null when it may be shown. */
        String instead(String url, String host, byte[] page);
    }

    private volatile PageCheck pageCheck;

    public void setPageCheck(PageCheck p) {
        pageCheck = p;
    }

    private boolean checked(InspectProxy.Request r) {
        PageCheck p = pageCheck;
        return p != null && isDocument(r) && p.wants(r.host);
    }

    @Override
    public boolean wantsIdentity(InspectProxy.Request r) {
        if (isAddon(r)) return false;
        if (checked(r)) return true;
        if (kinds(r)) return true;
        if (isDocument(r) && videosBlockedOn(r.host)) return true;
        return isDocument(r) && (((restricted || youtubeAdScript != null || channelScripts != null) && isYoutube(r.host)) || pageScriptFor(r) != null);
    }

    @Override
    public boolean rewrites(InspectProxy.Request r, String contentType) {
        if (filtersPicture(r, contentType)) return true;
        if (isAddon(r) && contentType.toLowerCase(java.util.Locale.ROOT).startsWith("text/html")) return false;
        if (contentType.toLowerCase(java.util.Locale.ROOT).startsWith("text/html") && checked(r)) return true;
        if (kinds(r) && contentType.toLowerCase(java.util.Locale.ROOT).startsWith("text/html")) return true;
        if (videosBlockedOn(r.host) && isDocument(r) && contentType.toLowerCase(java.util.Locale.ROOT).startsWith("text/html")) return true;
        if (pageScriptFor(r) != null && contentType.toLowerCase(java.util.Locale.ROOT).startsWith("text/html")) return true;
        return (restricted || youtubeAdScript != null || channelScripts != null) && isYoutube(r.host) && contentType.toLowerCase(java.util.Locale.ROOT).startsWith("text/html");
    }

    /** Restricted: the suggested videos beside and after a video are covered (youtube_cover.js). */
    private static String restrictedCover() {
        String js = com.familymdm.agent.sitepolicy.YoutubeScripts.cover("{\"cover\":\"restricted\"}");
        return js == null ? "" : "<script>" + js + "</script>";
    }

    @Override
    public byte[] rewrite(InspectProxy.Request r, byte[] body) {
        PictureFilter pf = pictureFilterFor(r);
        if (pf != null && looksLikePicture(body)) {
            try {
                byte[] changed = pf.filter(body, r.headers == null ? null : r.headers.get("User-Agent"));
                return changed != null ? changed : body;
            } catch (RuntimeException e) {
                return body;
            }
        }
        if (isAddon(r)) return body; // the icon's own scripts do all of this
        PageCheck words = pageCheck;
        if (words != null && !looksLikePicture(body) && checked(r)) {
            String instead = null;
            try {
                instead = words.instead(r.url(), r.host, body);
            } catch (RuntimeException e) {
                // a page that could not be read is shown as before
            }
            if (instead != null) return instead.getBytes(StandardCharsets.UTF_8);
        }
        boolean yt = restricted && isYoutube(r.host);
        String ads = youtubeAdScript != null && isYoutube(r.host) ? youtubeAdScript : null;
        String js = pageScriptFor(r);
        boolean ch = channels(r.host);
        boolean noVideo = isDocument(r) && videosBlockedOn(r.host);
        String closedKinds = kinds(r) ? kindsScript : null;
        if (!yt && !ch && js == null && ads == null && !noVideo && closedKinds == null) return body;
        String html = new String(body, StandardCharsets.UTF_8);
        // "Only what I allow": a video (or /channel/ page) that is not allowed is refused, now that the page says who made it.
        if (ch && !channelPageAllowed(r.url(), html)) return notAllowedYoutube(r.url()).getBytes(StandardCharsets.UTF_8);
        String tag = (ads != null ? "<script>" + ads + "</script>" : "")
                + (closedKinds != null ? "<script>" + closedKinds + "</script>" : "") // after the ads script: it goes on listening to what that one listens to
                + (yt ? "<style>" + YoutubeRestricted.HIDE_CSS + "</style><script>" + YoutubeRestricted.HIDE_SCRIPT + "</script>" + restrictedCover() : "")
                + (ch ? "<style>" + YoutubeRestricted.HIDE_CSS + "</style><script>" + YoutubeRestricted.HIDE_SCRIPT + "</script>" + scriptsFor(r.host) : "")
                + (js != null ? "<script>" + js + "</script>" : "")
                + (noVideo ? NO_VIDEO_TAG : "");
        if (isDocument(r) && pictureFilterFor(r) != null) html = lazyPictures(html);
        int head = html.toLowerCase(java.util.Locale.ROOT).indexOf("<head");
        if (head >= 0) {
            int close = html.indexOf('>', head);
            if (close >= 0) html = html.substring(0, close + 1) + tag + html.substring(close + 1);
        } else {
            html = tag + html;
        }
        return html.getBytes(StandardCharsets.UTF_8);
    }
}
