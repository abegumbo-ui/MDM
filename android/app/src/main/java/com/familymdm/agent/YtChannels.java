package com.familymdm.agent;

import android.content.Context;

import com.familymdm.agent.sitepolicy.YoutubeChannelPage;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * The newest videos of the allowed channels, for our YouTube's home page. Each channel's own page is read (three at a time) and kept for
 * two hours, so the home page is there at once the next time; with no internet the last list is shown.
 */
final class YtChannels {
    private YtChannels() {}

    interface Got {
        void channel(JSONObject c);
    }

    private static final long FRESH_MS = 2 * 3600_000L;
    private static final int MOST_CHANNELS = 40, VIDEOS_EACH = 30;

    static void load(Context ctx, java.util.List<String> handles, Got got) {
        final Context c = ctx.getApplicationContext();
        ExecutorService pool = Executors.newFixedThreadPool(3);
        int n = 0;
        for (final String h : handles) {
            if (++n > MOST_CHANNELS) break;
            pool.execute(() -> got.channel(one(c, h)));
        }
        pool.shutdown();
    }

    private static JSONObject one(Context c, String handle) {
        File kept = new File(new File(c.getCacheDir(), "ytchannels"), handle.replaceAll("[^a-z0-9._-]", "_") + ".json");
        JSONObject old = read(kept);
        JSONObject out = old;
        if (old == null || System.currentTimeMillis() - kept.lastModified() > FRESH_MS) {
            try {
                JSONObject fresh = toJson(handle, YoutubeChannelPage.read(page("https://www.youtube.com/" + handle + "/videos"), VIDEOS_EACH));
                if (fresh.getJSONArray("videos").length() > 0 || old == null) {
                    out = fresh;
                    if (fresh.getJSONArray("videos").length() > 0) write(kept, fresh);
                }
            } catch (Exception offline) {
                // the list from before, or none
            }
        }
        if (out == null) {
            out = new JSONObject();
            try {
                out.put("h", handle);
            } catch (Exception ignored) {
            }
        }
        // They are known to be this channel's: opening one needs no second look at whose video it is.
        JSONArray v = out.optJSONArray("videos");
        for (int i = 0; v != null && i < v.length(); i++) YoutubeLookup.know(v.optJSONObject(i).optString("v"), handle);
        return out;
    }

    private static JSONObject toJson(String handle, YoutubeChannelPage p) throws Exception {
        JSONArray list = new JSONArray();
        for (YoutubeChannelPage.Video v : p.videos) list.put(new JSONObject().put("v", v.id).put("t", v.title).put("d", v.length).put("a", v.age));
        return new JSONObject().put("h", handle).put("t", p.name).put("i", p.picture).put("videos", list);
    }

    private static String page(String url) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        try {
            h.setConnectTimeout(12_000);
            h.setReadTimeout(20_000);
            // The computer page: the only one with the list in it. English: the lengths and ages are read as "2:25" and "11h ago".
            h.setRequestProperty("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36");
            h.setRequestProperty("Accept-Language", "en");
            h.setRequestProperty("Cookie", "SOCS=CAI");
            if (h.getResponseCode() != 200) throw new Exception("HTTP " + h.getResponseCode());
            try (InputStream in = h.getInputStream()) {
                return text(in, 5 * 1024 * 1024);
            }
        } finally {
            h.disconnect();
        }
    }

    private static String text(InputStream in, int most) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] b = new byte[32768];
        for (int n; (n = in.read(b)) > 0; ) {
            out.write(b, 0, n);
            if (out.size() > most) throw new Exception("too large");
        }
        return out.toString("UTF-8");
    }

    private static JSONObject read(File f) {
        if (!f.isFile()) return null;
        try (FileInputStream in = new FileInputStream(f)) {
            return new JSONObject(text(in, 1024 * 1024));
        } catch (Exception e) {
            return null;
        }
    }

    private static void write(File f, JSONObject o) {
        f.getParentFile().mkdirs();
        try (FileOutputStream out = new FileOutputStream(f)) {
            out.write(o.toString().getBytes("UTF-8"));
        } catch (Exception ignored) {
        }
    }
}
