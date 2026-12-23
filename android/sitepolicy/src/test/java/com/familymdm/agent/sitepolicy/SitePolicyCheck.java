package com.familymdm.agent.sitepolicy;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.List;

/**
 * Plain checks for SitePolicy (no test framework needed). Run on a computer:
 *   javac -cp json.jar -d out android/sitepolicy/src/main/java/com/familymdm/agent/sitepolicy/SitePolicy.java android/sitepolicy/src/test/java/com/familymdm/agent/sitepolicy/SitePolicyCheck.java
 *   java -cp json.jar:out com.familymdm.agent.sitepolicy.SitePolicyCheck
 */
public class SitePolicyCheck {
    static int failures = 0;

    static void check(boolean ok, String what) {
        if (!ok) {
            failures++;
            System.out.println("FAIL: " + what);
        } else {
            System.out.println("ok:   " + what);
        }
    }

    static JSONArray sites(String... jsonObjects) throws Exception {
        JSONArray a = new JSONArray();
        for (String s : jsonObjects) a.put(new JSONObject(s));
        return a;
    }

    public static void main(String[] args) throws Exception {
        List<SitePolicy.Site> domain = SitePolicy.parse(sites("{\"type\":\"domain\",\"url\":\"https://nytimes.com\",\"host\":\"nytimes.com\"}"));
        check(SitePolicy.allowed("https://nytimes.com/section/world", domain), "domain covers subpages");
        check(SitePolicy.allowed("https://www.nytimes.com/", domain), "domain covers www");
        check(SitePolicy.allowed("https://m.nytimes.com/x", domain), "domain covers subdomains");
        check(!SitePolicy.allowed("https://notnytimes.com/", domain), "domain does not cover a different domain");
        check(!SitePolicy.allowed("https://evilnytimes.com/", domain), "domain does not cover a look-alike domain");

        List<SitePolicy.Site> exact = SitePolicy.parse(sites("{\"type\":\"exact\",\"url\":\"https://example.com/safe-page\",\"host\":\"example.com\"}"));
        check(SitePolicy.allowed("https://example.com/safe-page", exact), "exact matches the page");
        check(SitePolicy.allowed("https://example.com/safe-page/", exact), "exact ignores a trailing slash");
        check(SitePolicy.allowed("https://example.com/safe-page?x=1#y", exact), "exact ignores query/fragment");
        check(!SitePolicy.allowed("https://example.com/other-page", exact), "exact does not cover a different page");
        check(!SitePolicy.allowed("https://example.com/", exact), "exact does not cover the site root");

        SitePolicy.Site m = SitePolicy.matching("https://nytimes.com/x", domain);
        check(m != null && m.host.equals("nytimes.com"), "matching() returns the entry that matched");
        check(SitePolicy.matching("https://nope.com/", domain) == null, "matching() returns null when nothing matches");

        JSONArray mixed = sites("{\"type\":\"bogus\",\"url\":\"https://x.com\"}");
        mixed.put("not an object"); // a malformed entry should just be skipped, not throw
        check(SitePolicy.parse(mixed).isEmpty(), "unknown type / non-object entries are dropped");

        // "No pictures on web pages" does not touch YouTube and YouTube Music (they have their own picture choices); every other site keeps it.
        check(!SitePolicy.globalNoPicturesApplies("https://www.youtube.com/@NASA"), "no-pictures: not applied on YouTube");
        check(!SitePolicy.globalNoPicturesApplies("https://music.youtube.com/watch?v=abcdefghijk"), "no-pictures: not applied on YouTube Music");
        check(!SitePolicy.globalNoPicturesApplies("https://m.youtube.com/"), "no-pictures: not applied on m.youtube.com");
        check(!SitePolicy.globalNoPicturesApplies("https://youtu.be/abcdefghijk"), "no-pictures: not applied on youtu.be");
        check(SitePolicy.globalNoPicturesApplies("https://www.foxnews.com/politics/x"), "no-pictures: still applied on an ordinary site");
        check(SitePolicy.globalNoPicturesApplies("https://notyoutube.com/"), "no-pictures: a look-alike name still gets it");
        check(SitePolicy.globalNoPicturesApplies("https://youtube.com.attacker.example/"), "no-pictures: a look-alike longer name still gets it");
        check(SitePolicy.globalNoPicturesApplies(null), "no-pictures: an unknown address keeps the switch");
        // A page approved by itself on a closed site: its own site's files load, other sites' files and look-alikes do not.
        check(SitePolicy.sameSiteAs("www.foxnews.com", "static.foxnews.com"), "same site: a sub-domain of the approved page's site");
        check(SitePolicy.sameSiteAs("www.foxnews.com", "foxnews.com"), "same site: with or without www.");
        check(SitePolicy.sameSiteAs("foxnews.com", "www.foxnews.com"), "same site: the other way round");
        check(!SitePolicy.sameSiteAs("www.foxnews.com", "cnn.com"), "same site: another site is not");
        check(!SitePolicy.sameSiteAs("www.foxnews.com", "notfoxnews.com"), "same site: a look-alike name is not");
        check(!SitePolicy.sameSiteAs("www.foxnews.com", "foxnews.com.attacker.example"), "same site: a look-alike longer name is not");
        check(!SitePolicy.sameSiteAs(null, "foxnews.com") && !SitePolicy.sameSiteAs("foxnews.com", null), "same site: nothing approved, nothing allowed");
        check(!SitePolicy.sameSiteAs("com", "evil.com"), "same site: a bare ending like com never counts");
        // The files an approved page loads from its own site's other hosts (the filter sees who asked in the Referer header).
        java.util.List<SitePolicy.Site> approvedPages = SitePolicy.parse(new org.json.JSONArray("[{\"type\":\"exact\",\"url\":\"https://www.foxnews.com/politics/x\"},{\"type\":\"youtube\",\"kind\":\"channel\",\"id\":\"@nasa\",\"url\":\"https://www.youtube.com/@nasa\"}]"));
        check(SitePolicy.approvedSiteFor(approvedPages, "https://static.foxnews.com/static/a.css"), "approved page: its style host counts as asked by it");
        check(SitePolicy.approvedSiteFor(approvedPages, "https://www.foxnews.com/"), "approved page: a Referer that is only the site's name counts");
        check(SitePolicy.approvedSiteFor(approvedPages, "https://www.foxnews.com/politics/x"), "approved page: its own address counts");
        check(!SitePolicy.approvedSiteFor(approvedPages, "https://www.cnn.com/world"), "approved page: another site's address is not covered");
        check(!SitePolicy.approvedSiteFor(approvedPages, "https://notfoxnews.com/"), "approved page: a look-alike name is not covered");
        check(!SitePolicy.approvedSiteFor(approvedPages, "https://www.youtube.com/watch?v=abcdefghijk"), "an approved YouTube channel does not make all of YouTube an approved source");
        check(!SitePolicy.approvedSiteFor(approvedPages, null) && !SitePolicy.approvedSiteFor(null, "https://foxnews.com/"), "nothing approved or no address: never covered (and never throws)");
        check(SitePolicy.allowed("https://www.foxnews.com/politics/x", approvedPages) && !SitePolicy.allowed("https://www.foxnews.com/politics/y", approvedPages), "the page itself is allowed, another page of the site is not");        check(SitePolicy.isBlockedAdult("https://pornhub.com/video"), "a known adult site is blocked");
        check(SitePolicy.isBlockedAdult("https://www.pornhub.com/"), "...even with a www. prefix");
        check(SitePolicy.isBlockedAdult("https://sub.pornhub.com/"), "...and any subdomain");
        check(!SitePolicy.isBlockedAdult("https://notpornhub.com/"), "a look-alike domain is not swept in");
        check(!SitePolicy.isBlockedAdult("https://nytimes.com/"), "an ordinary site is not blocked");

        // ---- YouTube: the same cases test/youtube.test.js checks on the server side ----
        String v = "dQw4w9WgXcQ";
        for (String u : new String[] {
                "https://www.youtube.com/watch?v=" + v, "https://youtube.com/watch?v=" + v + "&t=42s&list=PLabc",
                "https://m.youtube.com/watch?v=" + v, "https://youtu.be/" + v, "https://youtu.be/" + v + "?si=zzz",
                "https://www.youtube.com/shorts/" + v, "https://www.youtube.com/embed/" + v,
                "https://www.youtube-nocookie.com/embed/" + v, "https://www.youtube.com/live/" + v + "?feature=share"}) {
            check(v.equals(SitePolicy.youtubeVideoId(u)), "video id from " + u);
        }
        for (String u : new String[] {"https://www.youtube.com/", "https://www.youtube.com/watch", "https://www.youtube.com/watch?v=short",
                "https://www.youtube.com/results?search_query=x", "https://example.com/watch?v=" + v, "https://www.youtube.com/@someone"}) {
            check(SitePolicy.youtubeVideoId(u) == null, "no video id in " + u);
        }
        check("@aishdotcom".equals(SitePolicy.youtubeChannelHandle("https://www.youtube.com/@AishDotCom")), "channel handle, lower-cased");
        check("@aishdotcom".equals(SitePolicy.youtubeChannelHandle("https://m.youtube.com/@AishDotCom/videos")), "channel handle from a sub-page");
        check(SitePolicy.youtubeChannelHandle("https://www.youtube.com/channel/UCxxxxxxxxxxxxxxxxxxxxxx") == null, "/channel/ links are not accepted");
        check(SitePolicy.youtubeChannelHandle("https://example.com/@handle") == null, "@handle on another site is not a channel");

        List<SitePolicy.Site> yt = SitePolicy.parse(sites(
                "{\"type\":\"exact\",\"url\":\"https://www.youtube.com/watch?v=" + v + "\"}",
                "{\"type\":\"youtube\",\"kind\":\"channel\",\"id\":\"@AishDotCom\",\"url\":\"https://www.youtube.com/@aishdotcom\"}"));
        check(yt.size() == 2, "a video entry and a channel entry both parse");
        check(SitePolicy.allowed("https://youtu.be/" + v, yt), "one allowed video is allowed however it is written");
        check(!SitePolicy.allowed("https://www.youtube.com/watch?v=AAAAAAAAAAA", yt), "a different video is NOT allowed by that entry");
        check(!SitePolicy.allowed("https://www.youtube.com/@aishdotcom", yt), "a channel entry never matches by address (the Browser decides)");
        check(SitePolicy.hasYoutubeChannels(yt), "the channel entry is noticed");
        // YouTube Music and YouTube are separate: a song and a video with the same id are not the same entry.
        List<SitePolicy.Site> video = SitePolicy.parse(sites("{\"type\":\"exact\",\"url\":\"https://www.youtube.com/watch?v=" + v + "\"}"));
        List<SitePolicy.Site> song = SitePolicy.parse(sites("{\"type\":\"exact\",\"url\":\"https://music.youtube.com/watch?v=" + v + "\"}"));
        check(SitePolicy.allowed("https://m.youtube.com/watch?v=" + v, video) && SitePolicy.allowed("https://youtu.be/" + v, video), "an allowed video opens on every YouTube address");
        check(!SitePolicy.allowed("https://music.youtube.com/watch?v=" + v, video), "an allowed video does NOT open on YouTube Music");
        check(SitePolicy.allowed("https://music.youtube.com/watch?v=" + v + "&list=RDAMVM" + v, song), "an allowed song opens on YouTube Music, whatever else the link carries");
        check(!SitePolicy.allowed("https://www.youtube.com/watch?v=" + v, song) && !SitePolicy.allowed("https://youtu.be/" + v, song), "an allowed song does NOT open on YouTube");
        check(!"youtube.com/watch?v=x".equals(SitePolicy.pathKeyOf("https://music.youtube.com/watch?v=" + v)) && "music.youtube.com/watch?v=".concat(v).equals(SitePolicy.pathKeyOf("https://music.youtube.com/watch?v=" + v)), "a song's key names YouTube Music");
        check(SitePolicy.asLong(Long.valueOf(5L)) == 5L && SitePolicy.asLong("1794700000000") == 1794700000000L && SitePolicy.asLong(Integer.valueOf(7)) == 7L, "managed-settings numbers: a long (older agent), text (this agent) and an int all read the same");
        check(SitePolicy.asLong("abc") == 0 && SitePolicy.asLong(null) == 0 && SitePolicy.asLong(Boolean.TRUE) == 0, "managed-settings numbers: anything else is 0, never a crash");
        check(SitePolicy.isMusicHost("music.youtube.com") && !SitePolicy.isMusicHost("youtube.com") && !SitePolicy.isMusicHost("m.youtube.com") && !SitePolicy.isMusicHost(null), "which address is YouTube Music's");
        check(SitePolicy.youtubeChannelAllowed("@AishDotCom", yt) && !SitePolicy.youtubeChannelAllowed("@someoneelse", yt), "only the listed channel is allowed");
        check(!SitePolicy.youtubeChannelAllowed(null, yt), "no channel is never allowed");
        check(SitePolicy.parse(sites("{\"type\":\"youtube\",\"kind\":\"channel\",\"id\":\"nohandle\"}")).isEmpty(), "a channel entry without a real @handle is dropped");
        check(!SitePolicy.hasYoutubeChannels(SitePolicy.parse(sites("{\"type\":\"domain\",\"url\":\"example.com\"}"))), "no channel entries means none noticed");

        // ---- signing in, and what a blocked page says ----
        check(SitePolicy.isYoutubeSignIn("https://accounts.google.com/ServiceLogin?service=youtube"), "Google's sign-in page");
        check(SitePolicy.isYoutubeSignIn("https://m.youtube.com/signin?action_handle_signin=true"), "YouTube's own sign-in link");
        check(!SitePolicy.isYoutubeSignIn("https://m.youtube.com/watch?v=" + v), "a video is not a sign-in");
        check(!SitePolicy.isYoutubeSignIn("https://example.com/accounts"), "another site's /accounts is not ours");
        check(BlockedPage.YOUTUBE_NOT_ALLOWED.equals(BlockedPage.titleFor("https://accounts.google.com/ServiceLogin")), "the sign-in page says it is a part of YouTube");
        check(BlockedPage.YOUTUBE_NOT_ALLOWED.equals(BlockedPage.titleFor("https://m.youtube.com/feed/library")), "a YouTube page says it is a part of YouTube");
        check("example.com is blocked".equals(BlockedPage.titleFor("https://www.example.com/a")), "another site says its name");
        check(BlockedPage.NOT_ALLOWED.equals(BlockedPage.titleFor(null)), "no address: a plain title");

        // ---- allowed for a while ("1 hour", "Rest of today") ----
        long soon = System.currentTimeMillis() + 3_600_000L, past = System.currentTimeMillis() - 1000L;
        List<SitePolicy.Site> timed = SitePolicy.parse(sites(
                "{\"type\":\"domain\",\"url\":\"https://games.example\",\"until\":" + soon + "}",
                "{\"type\":\"domain\",\"url\":\"https://over.example\",\"until\":" + past + "}",
                "{\"type\":\"youtube\",\"kind\":\"channel\",\"id\":\"@timed\",\"until\":" + past + "}"));
        check(SitePolicy.allowed("https://games.example/play", timed), "allowed while its time is not up");
        check(!SitePolicy.allowed("https://over.example/", timed), "blocked again once its time is up");
        check(!SitePolicy.youtubeChannelAllowed("@timed", timed), "a channel whose time is up is blocked again");
        List<SitePolicy.Site> live = new java.util.ArrayList<>();
        live.add(new SitePolicy.Site("domain", "https://x.example", "x.example", "x", false, true, null, null, System.currentTimeMillis() - 1));
        check(!SitePolicy.allowed("https://x.example/", live), "an entry read before its time ran out stops working when it does");

        // ---- restricted YouTube: which kinds of page get through ----
        check(SitePolicy.youtubeKind("https://www.youtube.com/") == SitePolicy.YT_HOME, "home page is HOME");
        check(SitePolicy.youtubeKind("https://m.youtube.com") == SitePolicy.YT_HOME, "bare mobile host is HOME");
        check(SitePolicy.youtubeKind("https://www.youtube.com/results?search_query=torah") == SitePolicy.YT_SEARCH, "search results");
        check(SitePolicy.youtubeKind("https://www.youtube.com/watch?v=" + v) == SitePolicy.YT_VIDEO, "a video");
        check(SitePolicy.youtubeKind("https://youtu.be/" + v) == SitePolicy.YT_VIDEO, "a youtu.be video");
        check(SitePolicy.youtubeKind("https://www.youtube.com/embed/" + v) == SitePolicy.YT_VIDEO, "an embed");
        check(SitePolicy.youtubeKind("https://www.youtube.com/shorts/" + v) == SitePolicy.YT_OTHER, "Shorts are not offered");
        check(SitePolicy.youtubeKind("https://www.youtube.com/@aishdotcom/videos") == SitePolicy.YT_CHANNEL, "a channel page");
        check(SitePolicy.youtubeKind("https://www.youtube.com/channel/UCxxxxxxxxxxxxxxxxxxxxxx") == SitePolicy.YT_CHANNEL, "a /channel page");
        check(SitePolicy.youtubeKind("https://www.youtube.com/playlist?list=PLabc") == SitePolicy.YT_CHANNEL, "a playlist page");
        check(SitePolicy.youtubeKind("https://consent.youtube.com/m?continue=x") == SitePolicy.YT_SYSTEM, "the consent screen still works");
        for (String bad : new String[] {"https://www.youtube.com/feed/subscriptions", "https://www.youtube.com/feed/trending", "https://www.youtube.com/gaming",
                "https://www.youtube.com/hashtag/x", "https://www.youtube.com/premium", "https://www.youtube.com/shorts", "https://www.youtube.com/watch", "https://www.youtube.com/anything"}) {
            check(SitePolicy.youtubeKind(bad) == SitePolicy.YT_OTHER && !SitePolicy.youtubeRestrictedAllows(bad), "not allowed: " + bad);
        }
        check(!SitePolicy.youtubeRestrictedAllows("https://www.youtube.com/") && SitePolicy.youtubeRestrictedAllows("https://www.youtube.com/results?search_query=a"), "home is replaced, search is allowed");
        check(SitePolicy.youtubeKind("https://example.com/results") == SitePolicy.YT_OTHER, "other sites are not YouTube");

        System.out.println(failures == 0 ? "ALL PASSED" : failures + " FAILED");
        if (failures > 0) System.exit(1);
    }
}
