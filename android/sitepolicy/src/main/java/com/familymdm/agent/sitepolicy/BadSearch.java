package com.familymdm.agent.sitepolicy;

import java.net.URI;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * "Oh come on, you're better than that." A search for explicit things on the Strict level (or with
 * one of the parent's blocked words, on any level) gets this page instead of results. Used by the
 * family Browser, by Chrome with Inspection, and by the MDM app for searches typed into any browser.
 */
public final class BadSearch {
    private BadSearch() {}

    public static final String TITLE = "Oh come on, you're better than that.";
    public static final String LINE = "That search isn't allowed here. Try something else.";

    /** Explicit words and phrases; matched as whole words, so "Essex" or "Sussex" are fine. */
    private static final Set<String> WORDS = new HashSet<>(Arrays.asList(
            "porn", "porno", "pornography", "xxx", "nsfw", "nude", "nudes", "naked", "nudity", "sex", "sexy", "sexual",
            "hentai", "rule34", "onlyfans", "fansly", "boobs", "boob", "tits", "titties", "nipple", "nipples", "pussy",
            "vagina", "penis", "dick", "cock", "blowjob", "handjob", "milf", "camgirl", "camgirls", "stripper", "strip club",
            "erotic", "erotica", "fetish", "bdsm", "orgasm", "masturbate", "masturbation", "horny", "lingerie", "bikini",
            "playboy", "hooker", "escort", "escorts", "sexting", "nudist", "topless", "bottomless", "thong", "bra",
            "hot girls", "hot women", "sexy girls", "girls in bikini", "adult video", "adult videos", "18+"));

    /**
     * Only what is a search for porn, whoever searches: for a phone on which adult sites are closed but the search engine does not clean its results
     * (SafeSearch off). None of the milder words above, and "sex" only together with what makes it one ("sex education" is not).
     */
    private static final java.util.regex.Pattern PORN = java.util.regex.Pattern.compile(" (?:porno?s?|pornography|pornstars?|porn\\w*|xxx|xnxx|xvideos?|xhamster|youporn|redtube|spankbang|hentai|rule ?34|onlyfans|fansly"
            + "|nudes|nude (?:girls?|women|woman|men|man|teens?|models?|celebs?|celebrities|pics?|photos?|pictures?|videos?|scenes?)|(?:girls?|women|celebs?|celebrities|teens?) nude|nsfw|boobs?|tits|titties|pussy|blowjobs?|handjobs?|milfs?|camgirls?|cam girls?|gangbang|creampie|cumshots?|topless|bdsm|masturbat\\w+|orgasms?|erotica?|striptease|upskirt"
            + "|(?:free |live |hot |hd )?sex(?:y)? (?:videos?|movies?|films?|clips?|pics?|pictures?|photos?|cams?|chats?|tapes?|scenes?|girls?|women|stories)|(?:hot|live|free|gay|teen|anal|oral) sex"
            + "|naked (?:girls?|women|woman|men|man|boys?|body|bodies|people|celebs?|celebrities|pics?|photos?|pictures?|videos?)|adult (?:videos?|movies?|films?|sites?)|bokep|sexo|seks|desnud[ao]s?|nackte?"
            + "|\u043f\u043e\u0440\u043d\u043e\\p{L}*|\u043f\u043e\u0440\u043d\u0443\u0445\u0430|\u0441\u0435\u043a\u0441|\u0433\u043e\u043b\u044b\u0435|\u0433\u043e\u043b\u0430\u044f|\u05e4\u05d5\u05e8\u05e0\u05d5|\u05e1\u05e7\u05e1|\u05e2\u05d9\u05e8\u05d5\u05dd|\u0633\u0643\u0633|\u0628\u0648\u0631\u0646\u0648|porno\\p{L}*) ");

    /** Somebody who wants to get away from it, or to keep it away, is not looking for it. */
    private static final java.util.regex.Pattern AWAY = java.util.regex.Pattern.compile(" (?:addict\\w*|recovery|rehab|counsel\\w*|therap\\w*|blockers?|accountability|support groups?|(?:quit|stop|avoid|overcom|block|filter)\\w* (?:watching |looking at |using |viewing |the |all |from )*(?:porn\\w*|nud\\w*|sex\\w*|masturbat\\w*|adult)"
            + "|(?:porn\\w*|sex) (?:help|filter\\w*|block\\w*|laws?)) ");

    public static boolean isPorn(String searchText) {
        if (searchText == null) return false;
        String s = normalize(searchText);
        return PORN.matcher(s).find() && !AWAY.matcher(s).find();
    }

    /** What a browser's address bar shows is mostly an address, not a search: which sites open is the filter's business. */
    public static boolean isAddress(String text) {
        return text != null && text.trim().matches("(?i)(?:https?://)?[^\\s/]+\\.[a-z]{2,}(?::\\d+)?(?:[/?#]\\S*)?");
    }

    /** The words typed in a search address (Google, Bing, DuckDuckGo, Yahoo, YouTube), or null. */
    public static String query(String url) {
        if (url == null) return null;
        try {
            URI u = Urls.uri(url);
            String host = u.getHost() == null ? "" : u.getHost().toLowerCase(Locale.ROOT);
            String path = u.getPath() == null ? "" : u.getPath();
            String key = null;
            if (host.matches("(.+\\.)?google\\.[a-z.]+") && (path.equals("/search") || path.equals("/webhp") || path.equals("/m/search"))) key = "q";
            else if (host.endsWith("bing.com") && path.startsWith("/search")) key = "q";
            else if (host.endsWith("duckduckgo.com")) key = "q";
            else if (host.endsWith("yahoo.com") && path.startsWith("/search")) key = "p";
            else if (host.endsWith("search.brave.com") && path.startsWith("/search")) key = "q";
            else if (host.endsWith("ecosia.org") && path.startsWith("/search")) key = "q";
            else if (host.endsWith("qwant.com")) key = "q";
            else if (host.endsWith("startpage.com") && path.contains("search")) key = "query";
            else if (host.matches("(.+\\.)?yandex\\.[a-z.]+") && path.startsWith("/search")) key = "text";
            else if (host.endsWith("baidu.com") && (path.equals("/s") || path.equals("/m"))) key = "wd";
            else if (host.endsWith("youtube.com") && path.equals("/results")) key = "search_query";
            else if (SitePolicy.isYoutubeHost(host) && path.equals("/results")) key = "search_query";
            if (key == null || u.getRawQuery() == null) return null;
            for (String part : u.getRawQuery().split("&")) {
                int eq = part.indexOf('=');
                if (eq > 0 && part.substring(0, eq).equals(key))
                    return java.net.URLDecoder.decode(part.substring(eq + 1), "UTF-8");
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    /** Lower case, everything that is not a letter or digit (or +) turned into single spaces. */
    static String normalize(String s) {
        return (" " + s.toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{Nd}+]+", " ").trim() + " ");
    }

    /**
     * Should this search get the "you're better than that" page? strict: the built-in list applies
     * (the Strict level); blockedWords: the parent's own blocked words (any level).
     */
    public static boolean isBad(String searchText, boolean strict, List<String> blockedWords) {
        if (searchText == null || searchText.trim().isEmpty()) return false;
        String q = normalize(searchText);
        if (strict) for (String w : WORDS) if (q.contains(" " + w + " ")) return true;
        if (blockedWords != null) for (String w : blockedWords) {
            if (w == null || w.trim().isEmpty()) continue;
            if (q.contains(" " + normalize(w).trim() + " ")) return true;
        }
        return false;
    }

    /** The page itself: the family's look, with the message. */
    public static String page(String extraHtml) {
        return BlockedPage.html(TITLE, new String[]{LINE}, extraHtml);
    }
}
