package com.familymdm.agent.sitepolicy;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Locale;

/**
 * "Kinds of videos" (dashboard: YouTube): videos of the kinds the parent closed (Music, Sports...) do not play. The script that sees to it
 * (youtube_kinds.js) runs inside YouTube's own pages: in our YouTube icon, in our Browser and, through Inspection, in Chrome and the other
 * browsers. The regular YouTube app cannot be sorted this way: an app does not let anybody change its pages.
 */
public final class YoutubeKinds {
    private YoutubeKinds() {}

    /**
     * The script with this phone's choices in it, or null when there is nothing to close: no kind is closed, or YouTube is off, or it only
     * plays what the parent allowed anyway.
     *
     * @param off   [[YouTube's own name of the kind, the parent's word for it], ...]
     * @param sites the allowed sites: a channel or a video among them always plays
     * @param ask   how the page asks the parent: "app" (our own icon and Browser), "form" (other browsers) or "" (asking is off)
     */
    public static String script(JSONArray off, String youtubeMode, JSONArray sites, String ask) {
        if (off == null || off.length() == 0 || !("open".equals(youtubeMode) || "restricted".equals(youtubeMode))) return null;
        String js = YoutubeScripts.load("youtube_kinds.js");
        if (js == null) return null;
        try {
            JSONArray channels = new JSONArray(), videos = new JSONArray();
            for (int i = 0; sites != null && i < sites.length(); i++) {
                JSONObject s = sites.optJSONObject(i);
                if (s == null || SitePolicy.isExpired(s)) continue;
                if ("youtube".equals(s.optString("type"))) {
                    if (s.optString("id", "").startsWith("@")) channels.put(s.optString("id").toLowerCase(Locale.ROOT));
                    continue;
                }
                String url = s.optString("url", ""), host = SitePolicy.hostOf(url);
                if (host == null || SitePolicy.isMusicHost(host) || !(SitePolicy.isYoutubeHost(host) || "youtu.be".equals(host))) continue;
                String id = SitePolicy.youtubeVideoId(url);
                if (id != null) videos.put(id);
            }
            JSONObject data = new JSONObject().put("off", off).put("channels", channels).put("videos", videos)
                    .put("ask", ask == null ? "" : ask).put("look", new JSONObject(BlockedPage.look()));
            return js.replace("__MDM_DATA__", data.toString().replace("</", "<\\/"));
        } catch (Exception e) {
            return null;
        }
    }
}
