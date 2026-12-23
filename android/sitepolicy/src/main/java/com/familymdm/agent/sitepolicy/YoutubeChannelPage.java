package com.familymdm.agent.sitepolicy;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Reads a YouTube channel's "Videos" page (youtube.com/@name/videos) for our YouTube's own home page: the channel's name and picture and its
 * newest videos with their length and age. YouTube puts all of it in the page as data. Plain Java, so it can be checked on a computer.
 */
public final class YoutubeChannelPage {
    public static final class Video {
        public final String id, title, length, age;

        Video(String id, String title, String length, String age) {
            this.id = id;
            this.title = title;
            this.length = length;
            this.age = age;
        }
    }

    public String name = "", picture = "";
    public final List<Video> videos = new ArrayList<>();

    private static final Pattern NAME = Pattern.compile("<meta property=\"og:title\" content=\"([^\"]*)\"");
    private static final Pattern PICTURE = Pattern.compile("<meta property=\"og:image\" content=\"(https://[^\"]*)\"");
    private static final Pattern ID = Pattern.compile("\"(?:contentId|videoId)\":\"([A-Za-z0-9_-]{11})\"");
    private static final Pattern TITLE = Pattern.compile("\"title\":\\{(?:\"content\":|\"runs\":\\[\\{\"text\":)\"((?:[^\"\\\\]|\\\\.)*)\"");
    private static final Pattern LENGTH = Pattern.compile("\"(?:text|simpleText)\":\"(\\d{1,2}(?::\\d{2}){1,2})\"");
    private static final Pattern AGE = Pattern.compile("\"(?:content|simpleText)\":\"([^\"]{1,30} ago)\"");

    /** Never null; a page without the data gives an empty list. */
    public static YoutubeChannelPage read(String html, int most) {
        YoutubeChannelPage out = new YoutubeChannelPage();
        if (html == null) return out;
        Matcher m = NAME.matcher(html);
        if (m.find()) out.name = unhtml(m.group(1));
        m = PICTURE.matcher(html);
        if (m.find()) out.picture = unhtml(m.group(1));
        int data = html.indexOf("ytInitialData");
        if (data < 0) return out;
        // Each video is one "lockupViewModel" (older pages: "videoRenderer"); a piece goes up to the next one.
        String key = html.indexOf("\"lockupViewModel\":{", data) >= 0 ? "\"lockupViewModel\":{" : "ideoRenderer\":{";
        int at = html.indexOf(key, data);
        java.util.Set<String> seen = new java.util.HashSet<>();
        while (at >= 0 && out.videos.size() < most) {
            int next = html.indexOf(key, at + key.length());
            String one = html.substring(at, Math.min(next < 0 ? html.length() : next, at + 60_000));
            at = next;
            if (key.startsWith("\"lockup") && !one.contains("LOCKUP_CONTENT_TYPE_VIDEO")) continue; // a playlist or a channel
            String id = first(ID, one), title = unjson(first(TITLE, one));
            if (id.isEmpty() || title.isEmpty() || !seen.add(id)) continue;
            out.videos.add(new Video(id, title, first(LENGTH, one), first(AGE, one)));
        }
        return out;
    }

    private static String first(Pattern p, String s) {
        Matcher m = p.matcher(s);
        return m.find() ? m.group(1) : "";
    }

    private static String unhtml(String s) {
        return s.replace("&quot;", "\"").replace("&#39;", "'").replace("&lt;", "<").replace("&gt;", ">").replace("&amp;", "&");
    }

    /** The text of a JSON string. */
    static String unjson(String s) {
        if (s.indexOf('\\') < 0) return s;
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c != '\\' || i + 1 >= s.length()) {
                b.append(c);
                continue;
            }
            char n = s.charAt(++i);
            if (n == 'u' && i + 4 < s.length()) {
                try {
                    b.append((char) Integer.parseInt(s.substring(i + 1, i + 5), 16));
                } catch (NumberFormatException e) {
                    b.append('?');
                }
                i += 4;
            } else {
                b.append(n == 'n' || n == 't' || n == 'r' ? ' ' : n);
            }
        }
        return b.toString();
    }
}
