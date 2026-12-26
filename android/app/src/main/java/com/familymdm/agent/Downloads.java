package com.familymdm.agent;

import android.content.Context;
import android.content.Intent;

import com.familymdm.agent.sitepolicy.SitePolicy;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Downloaded YouTube videos ("Downloads"): the list kept in files/downloads/downloads.json (also read by the Browser
 * inside this app), the rule for what may be downloaded, and the entry point that starts a download.
 *
 * A download is only started for a YouTube video link, when the dashboard allows downloads, and while YouTube is not
 * switched off. The page it comes from was already allowed to open, so what can be watched can be downloaded.
 */
final class Downloads {
    private Downloads() {}

    static File dir(Context c) {
        File d = new File(c.getFilesDir(), "downloads");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    private static File index(Context c) {
        return new File(dir(c), "downloads.json");
    }

    /** The dashboard's switch (on unless switched off). */
    static boolean allowed(Context c) {
        try {
            JSONObject p = new JSONObject(Agent.prefs(c).getString("policy", "{}"));
            return p.optBoolean("downloads", true) && !"blocked".equals(p.optString("youtubeMode", "channels"));
        } catch (Exception e) {
            return true;
        }
    }

    /** null when this address may be downloaded, otherwise why not (plain words, shown to the child). */
    static String refusal(Context c, String url) {
        if (!allowed(c)) return "Downloads are turned off on this phone.";
        String host = url == null ? null : SitePolicy.hostOf(url);
        if (host == null || !(SitePolicy.isYoutubeHost(host) || "youtu.be".equals(host)) || SitePolicy.youtubeVideoId(url) == null)
            return "Only a YouTube video can be downloaded.";
        return null;
    }

    /** The choices of the Download pop-up: what it is called, and the most lines the picture may have ("sound" = only the sound). */
    static final String[][] QUALITIES = {{"1080", "Full HD (1080p)"}, {"720", "High (720p)"}, {"360", "Medium (360p)"}, {"sound", "Sound only"}};

    /** What was chosen last time (High to begin with). */
    static String quality(Context c) {
        String q = Agent.prefs(c).getString("downloadQuality", "720");
        for (String[] x : QUALITIES) if (x[0].equals(q)) return q;
        return "720";
    }

    /** Starts a download; returns null on success, otherwise what to tell the child. */
    static String request(Context c, String url) {
        return request(c, url, false);
    }

    static String request(Context c, String url, boolean music) {
        return request(c, url, music, quality(c));
    }

    /** music = a YouTube Music song: only its sound is downloaded, and it is listed in the Music icon (not YouTube). */
    static String request(Context c, String url, boolean music, String quality) {
        String why = refusal(c, url);
        if (why != null) return why;
        String id = SitePolicy.youtubeVideoId(url);
        if (find(c, id) != null) return music ? "That song is already downloaded." : "That video is already downloaded.";
        if (DownloadService.isActive(id)) return "That is already downloading. See Downloads.";
        Intent i = new Intent(c, DownloadService.class).putExtra("url", "https://www.youtube.com/watch?v=" + id).putExtra("music", music).putExtra("quality", quality);
        try {
            c.startForegroundService(i);
        } catch (Exception e) {
            return "Could not start the download: " + e.getMessage();
        }
        return null;
    }

    // ---------- downloads that were cut off (LockGuard updated itself, or the phone was turned off) ----------

    private static final String OPEN = "downloadsOpen";
    private static final int TRIES = 3;

    private static JSONArray open(Context c) {
        try {
            return new JSONArray(Agent.prefs(c).getString(OPEN, "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    /** This download was begun: written down until it is done, so that it can go on later. */
    static synchronized void begun(Context c, String id, boolean music, String quality) {
        try {
            JSONArray a = open(c);
            for (int i = 0; i < a.length(); i++) if (id.equals(a.getJSONObject(i).optString("id"))) return;
            a.put(new JSONObject().put("id", id).put("music", music).put("q", quality));
            Agent.prefs(c).edit().putString(OPEN, a.toString()).apply();
        } catch (Exception ignored) {
            // then it does not go on by itself
        }
    }

    /** Done, cancelled, or it did not work and the person was told. */
    static synchronized void ended(Context c, String id) {
        JSONArray a = open(c), left = new JSONArray();
        for (int i = 0; i < a.length(); i++) if (!id.equals(a.optJSONObject(i).optString("id"))) left.put(a.optJSONObject(i));
        if (left.length() != a.length()) Agent.prefs(c).edit().putString(OPEN, left.toString()).apply();
    }

    private static boolean online(Context c) {
        android.net.ConnectivityManager m = c.getSystemService(android.net.ConnectivityManager.class);
        android.net.NetworkCapabilities n = m == null ? null : m.getNetworkCapabilities(m.getActiveNetwork());
        return n != null && n.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_VALIDATED);
    }

    private static final android.os.Handler LATER = new android.os.Handler(android.os.Looper.getMainLooper());

    /** LockGuard has just started: what was cut off goes on a little later, once there is internet, and only if it may still be downloaded. */
    static void goOn(Context context) {
        final Context c = context.getApplicationContext();
        LATER.removeCallbacksAndMessages(null);
        if (open(c).length() > 0) LATER.postDelayed(() -> goOnNow(c), 20_000);
    }

    private static void goOnNow(Context c) {
        JSONArray a = open(c);
        if (a.length() == 0) return;
        if (!online(c)) {
            LATER.postDelayed(() -> goOnNow(c), 60_000);
            return;
        }
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            String id = o == null ? "" : o.optString("id");
            if (id.isEmpty() || DownloadService.job(id) != null) continue;
            DownloadService.clear(c, id); // the pieces of last time
            if (o.optInt("tries") >= TRIES || find(c, id) != null) {
                ended(c, id);
                continue;
            }
            tried(c, id);
            String why = request(c, "https://www.youtube.com/watch?v=" + id, o.optBoolean("music"), o.optString("q", quality(c)));
            if (why != null) ended(c, id);
        }
    }

    private static synchronized void tried(Context c, String id) {
        try {
            JSONArray a = open(c);
            for (int i = 0; i < a.length(); i++) if (id.equals(a.getJSONObject(i).optString("id"))) a.getJSONObject(i).put("tries", a.getJSONObject(i).optInt("tries") + 1);
            Agent.prefs(c).edit().putString(OPEN, a.toString()).commit();
        } catch (Exception ignored) {
        }
    }

    static synchronized JSONArray list(Context c) {
        try (FileInputStream in = new FileInputStream(index(c))) {
            byte[] b = new byte[(int) index(c).length()];
            int n = in.read(b);
            return new JSONArray(new String(b, 0, Math.max(n, 0), StandardCharsets.UTF_8));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    static JSONObject find(Context c, String id) {
        JSONArray a = list(c);
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o != null && id != null && id.equals(o.optString("id")) && new File(dir(c), o.optString("file")).exists()) return o;
        }
        return null;
    }

    /** The phone's own copy of a video's picture (kept next to it, so the lists look the same without internet). */
    static File picture(Context c, String id) {
        return new File(dir(c), "pic_" + id + ".jpg");
    }

    /** Where watching stopped, in milliseconds (0 = from the start). */
    static synchronized void position(Context c, String id, long ms) {
        try {
            JSONArray a = list(c);
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.optJSONObject(i);
                if (o == null || !id.equals(o.optString("id")) || o.optLong("pos", 0) == ms) continue;
                o.put("pos", ms);
                write(c, a);
            }
        } catch (Exception ignored) {
        }
    }

    /** First to a new file, then in place of the old one: a phone that turns off halfway keeps its list. */
    private static void write(Context c, JSONArray a) throws java.io.IOException {
        File now = index(c), next = new File(dir(c), "downloads.json.new");
        try (FileOutputStream out = new FileOutputStream(next)) {
            out.write(a.toString().getBytes(StandardCharsets.UTF_8));
        }
        if (!next.renameTo(now)) throw new java.io.IOException("list not saved");
    }

    /** channel, seconds and quality ("720p", "Sound") are what the lists show under the title. */
    static synchronized void add(Context c, String id, String title, String file, String thumb, boolean music, String channel, long seconds, String quality) {
        try {
            JSONArray old = list(c), next = new JSONArray();
            next.put(new JSONObject().put("id", id).put("t", title).put("file", file).put("i", thumb == null ? "" : thumb).put("k", music ? "music" : "video").put("at", System.currentTimeMillis())
                    .put("c", channel == null ? "" : channel).put("d", seconds).put("q", quality == null ? "" : quality));
            for (int i = 0; i < old.length(); i++) {
                JSONObject o = old.optJSONObject(i);
                if (o != null && !id.equals(o.optString("id"))) next.put(o);
            }
            write(c, next);
        } catch (Exception ignored) {
        }
    }

    static synchronized void remove(Context c, String id) {
        try {
            JSONArray old = list(c), next = new JSONArray();
            for (int i = 0; i < old.length(); i++) {
                JSONObject o = old.optJSONObject(i);
                if (o == null) continue;
                if (id.equals(o.optString("id"))) {
                    new File(dir(c), o.optString("file")).delete();
                    picture(c, id).delete();
                    YtUi.forget(id);
                } else next.put(o);
            }
            write(c, next);
        } catch (Exception ignored) {
        }
    }

    private static String pendingHash;

    /** What is downloaded, for the dashboard: [{id, t, k, at, bytes}]. Null when nothing changed since the last report. */
    static synchronized JSONArray ifChanged(Context c) {
        JSONArray out = new JSONArray();
        JSONArray a = list(c);
        for (int i = 0; i < a.length() && out.length() < 300; i++) {
            JSONObject o = a.optJSONObject(i);
            if (o == null) continue;
            File f = new File(dir(c), o.optString("file"));
            if (!f.exists()) continue;
            try {
                out.put(new JSONObject().put("id", o.optString("id")).put("t", o.optString("t")).put("k", o.optString("k", "video")).put("at", o.optLong("at", 0)).put("bytes", f.length()));
            } catch (Exception ignored) {
            }
        }
        String s = out.toString();
        String hash = s.length() + ":" + s.hashCode();
        // Sent when it changes, and again at least every 6 hours, so the dashboard never stays without it.
        long sentAt = Agent.prefs(c).getLong("downloadsSentAt", 0);
        if (hash.equals(Agent.prefs(c).getString("downloadsSentHash", "")) && System.currentTimeMillis() - sentAt < 6 * 3600 * 1000L) return null;
        pendingHash = hash;
        return out;
    }

    /** After a check-in that carried the list. */
    static void sent(Context c) {
        if (pendingHash != null) Agent.prefs(c).edit().putString("downloadsSentHash", pendingHash).putLong("downloadsSentAt", System.currentTimeMillis()).apply();
        pendingHash = null;
    }

    /** The dashboard's "delete from the phone". args: {ids:[...]} or {all:true} or {kind:"music"|"video"}. Returns what to tell the dashboard. */
    static synchronized String deleteFor(Context c, JSONObject args) {
        java.util.Set<String> ids = new java.util.HashSet<>();
        JSONArray want = args.optJSONArray("ids");
        for (int i = 0; want != null && i < want.length(); i++) ids.add(want.optString(i));
        boolean all = args.optBoolean("all", false);
        String kind = args.optString("kind", "");
        int n = 0;
        JSONArray a = list(c);
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o == null) continue;
            String id = o.optString("id");
            if (all || ids.contains(id) || (!kind.isEmpty() && kind.equals(o.optString("k", "video")))) {
                remove(c, id);
                n++;
            }
        }
        if (n > 0) Agent.addEvent(c, "restriction", "Deleted " + n + " download" + (n == 1 ? "" : "s") + " from the phone (from the dashboard)");
        return n == 0 ? "Nothing to delete" : "Deleted " + n + " download" + (n == 1 ? "" : "s") + " from the phone";
    }

    /** The whole notes of what is downloaded, newest first (our Downloads page and player). */
    static java.util.List<JSONObject> all(Context c, boolean music) {
        java.util.List<JSONObject> out = new java.util.ArrayList<>();
        JSONArray a = list(c);
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o != null && "music".equals(o.optString("k")) == music && new File(dir(c), o.optString("file")).exists()) out.add(o);
        }
        return out;
    }

    static long bytes(Context c, JSONObject o) {
        return new File(dir(c), o.optString("file")).length();
    }

    /** For the YouTube home page and the Browser: [{id, t, i}] of what is downloaded (videos). */
    static JSONArray forPages(Context c) {
        return forPages(c, false);
    }

    /** The Music icon lists the downloaded songs; the YouTube icon and the Browser list the downloaded videos. */
    static JSONArray forPages(Context c, boolean music) {
        JSONArray out = new JSONArray();
        JSONArray a = list(c);
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o == null || !new File(dir(c), o.optString("file")).exists()) continue;
            if ("music".equals(o.optString("k")) != music) continue;
            try {
                out.put(new JSONObject().put("v", o.optString("id")).put("t", o.optString("t")).put("i", o.optString("i")).put("c", o.optString("c")).put("d", o.optLong("d", 0)));
            } catch (Exception ignored) {
            }
        }
        return out;
    }
}
