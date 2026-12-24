package com.familymdm.browser;

import android.content.Context;
import android.content.SharedPreferences;

import com.familymdm.agent.sitepolicy.BlockList;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * The Browser's category filter (Moderate / Strict): downloads the category blocklists the weekly
 * GitHub job publishes, checks them, and answers "is this host blocked?".
 *
 * Fail-closed: until every list the chosen level needs has been downloaded AND matches the
 * published checksum, {@link #active} is false and the Browser simply stays on "approved sites
 * only", exactly as it was before this feature existed. A half-finished download, a corrupted file
 * or no connection can therefore never open the web.
 *
 * Nothing here runs at all while the level is "off".
 */
final class FilterStore {
    private FilterStore() {}

    private static final long RECHECK_MS = 24L * 60 * 60 * 1000;
    private static final long MAX_FILE_BYTES = 64L * 1024 * 1024;
    private static final String GITHUB = "https://github.com/";

    private static final Object LOCK = new Object();
    private static volatile boolean refreshing;
    // Lists opened for the current tier+manifest, or null when not (yet) usable.
    private static List<BlockList> loaded;
    private static List<String> loadedNames; // the category of each loaded list (to leave "ads" out)
    private static String loadedFor = "";

    private static SharedPreferences prefs(Context c) {
        return BrowserState.prefs(c);
    }

    /** Remembers what the dashboard (or the agent) says the level is, and starts getting the lists if it needs them. */
    static void setPolicy(Context c, String tier, String base) {
        String t = "moderate".equals(tier) || "strict".equals(tier) || "open".equals(tier) ? tier : "off";
        String b = base != null && base.startsWith(GITHUB) && base.length() < 300 ? base : "";
        SharedPreferences p = prefs(c);
        boolean changed = !t.equals(p.getString("filterTier", "off")) || !b.equals(p.getString("filterBase", ""));
        if (changed) p.edit().putString("filterTier", t).putString("filterBase", b).apply();
        if (changed) synchronized (LOCK) { loaded = null; loadedFor = ""; }
        if (listTier(c) != null && !b.isEmpty()) refreshAsync(c, changed);
    }

    /** For the dashboard: what the filter is really doing on this phone. */
    static JSONObject status(Context c) {
        JSONObject o = new JSONObject();
        try {
            o.put("tier", tier(c));
            o.put("ready", "open".equals(tier(c)) || "off".equals(tier(c)) || active(c));
            o.put("downloading", refreshing);
            String err = prefs(c).getString("filterError", null);
            if (err != null && !active(c)) o.put("error", err);
        } catch (Exception ignored) {
        }
        return o;
    }

    /** True when a filter level is chosen but its lists are not ready yet (so only approved sites open). */
    static boolean waitingForLists(Context c) {
        String t = tier(c);
        return ("moderate".equals(t) || "strict".equals(t)) && !active(c);
    }

    static String tier(Context c) {
        return prefs(c).getString("filterTier", "off");
    }

    /**
     * Which published lists to use: the level's own, plus the ad servers when "Block ads" is on (on
     * "Open: no filter", only the ad servers). Null when no list is needed.
     */
    static String listTier(Context c) {
        String t = tier(c);
        boolean ads = blockAds(c);
        if ("moderate".equals(t) || "strict".equals(t)) return ads ? t + "+ads" : t;
        if ("open".equals(t) && ads) return "ads";
        return null;
    }

    /** What YouTube shows when the dashboard has it Off ("" = the standard message). */
    static void setYoutubeOffMessage(Context c, String m) {
        prefs(c).edit().putString("youtubeOffMessage", m == null ? "" : m).apply();
    }

    static String youtubeOffMessage(Context c) {
        String m = prefs(c).getString("youtubeOffMessage", "");
        return m.isEmpty() ? "Sorry, YouTube is not available right now. Ask your administrator to open it." : m;
    }

    /** "Block ads" from the dashboard: ad servers on every page, and YouTube's ads (YoutubeAds). */
    static void setBlockAds(Context c, boolean on) {
        if (on == blockAds(c)) return;
        prefs(c).edit().putBoolean("blockAds", on).apply();
        synchronized (LOCK) { loaded = null; loadedFor = ""; }
        refreshAsync(c, true);
    }

    static boolean blockAds(Context c) {
        return prefs(c).getBoolean("blockAds", false);
    }

    private static boolean wanted(Context c) {
        return listTier(c) != null && !prefs(c).getString("filterBase", "").isEmpty();
    }

    /** True only when the level is on AND all its lists are downloaded and verified. */
    static boolean active(Context c) {
        if (!wanted(c)) return false;
        synchronized (LOCK) {
            ensureLoaded(c);
            return loaded != null;
        }
    }

    /** Is this host in one of the active lists? False if the filter is not active. */
    static boolean blocks(Context c, String host) {
        List<BlockList> l;
        synchronized (LOCK) {
            ensureLoaded(c);
            l = loaded;
        }
        return l != null && BlockList.anyBlocks(l, host);
    }

    /** The YouTube setting from the dashboard: "restricted" (search, no recommendations) or "channels" (default). */
    static void setYoutubeMode(Context c, String mode) {
        String m = "restricted".equals(mode) || "open".equals(mode) || "blocked".equals(mode) ? mode : "channels";
        prefs(c).edit().putString("youtubeMode", m).apply();
    }

    /** "Block pictures on web pages" from the dashboard: every site, not just the ones marked one by one. */
    static void setBlockImages(Context c, boolean on) {
        prefs(c).edit().putBoolean("blockAllImages", on).apply();
    }

    static boolean blockImages(Context c) {
        return prefs(c).getBoolean("blockAllImages", false);
    }

    /** "Open: no filter" from the dashboard: every site opens (the other switches still apply). */
    static boolean open(Context c) {
        return "open".equals(tier(c));
    }

    /** Switches from the dashboard; all on unless the dashboard turned them off. */
    static void setSwitches(Context c, boolean safeSearch, boolean adultBlock, boolean allowSearch) {
        prefs(c).edit().putBoolean("safeSearchOn", safeSearch).putBoolean("adultBlockOn", adultBlock).putBoolean("searchOn", allowSearch).apply();
    }

    static boolean safeSearch(Context c) { return prefs(c).getBoolean("safeSearchOn", true); }

    static boolean adultBlock(Context c) { return prefs(c).getBoolean("adultBlockOn", true); }

    static boolean allowSearch(Context c) { return prefs(c).getBoolean("searchOn", true); }

    /** "Cover skin of": "all", "women" or "men" (the man/woman detector decides; in doubt, covered). */
    static void setSkinWho(Context c, String who) {
        prefs(c).edit().putString("skinWho", "women".equals(who) || "men".equals(who) ? who : "all").apply();
    }

    static String skinWho(Context c) {
        return prefs(c).getString("skinWho", "all");
    }

    /** "No pictures on these sites" from the dashboard. */
    static void setNoPictureSites(Context c, String[] sites) {
        StringBuilder b = new StringBuilder();
        if (sites != null) for (String s : sites) if (s != null && !s.trim().isEmpty()) b.append(s.trim().toLowerCase(java.util.Locale.ROOT)).append('\n');
        prefs(c).edit().putString("noPictureSites", b.toString()).apply();
    }

    /** True when `host` is one of those sites (or a part of one, like images.amazon.com for amazon.com). */
    static boolean noPicturesFor(Context c, String host) {
        if (host == null) return false;
        String h = host.toLowerCase(java.util.Locale.ROOT);
        for (String s : prefs(c).getString("noPictureSites", "").split("\n")) {
            if (!s.isEmpty() && (h.equals(s) || h.endsWith("." + s))) return true;
        }
        return false;
    }

    /** What goes away completely: "nudity", "swim", "short" or "people" (PictureKind). */
    static void setPictureRemove(Context c, String level) {
        prefs(c).edit().putString("pictureRemove", com.familymdm.agent.sitepolicy.PictureKind.above(level) ? level : "nudity").apply();
    }

    /** Look at pictures without the phone's graphics chip (slower): for a phone where the chip gives trouble. */
    static void setPictureChipOff(Context c, boolean off) {
        prefs(c).edit().putBoolean("pictureChipOff", off).apply();
    }

    /** Cover the whole person, clothes too, instead of only skin. */
    static void setCoverWhole(Context c, boolean on) {
        prefs(c).edit().putBoolean("coverWhole", on).apply();
    }

    static boolean coverWhole(Context c) {
        return prefs(c).getBoolean("coverWhole", false);
    }

    static boolean pictureChipOff(Context c) {
        return prefs(c).getBoolean("pictureChipOff", false);
    }

    static String pictureRemove(Context c) {
        return prefs(c).getString("pictureRemove", "nudity");
    }

    /** "Pictures in our Browser": "off", "nudity" (hide pictures that may show nudity) or "skin" (that, and cover skin). */
    static void setPictureGuard(Context c, String mode) {
        prefs(c).edit().putString("pictureGuard", "nudity".equals(mode) || "skin".equals(mode) ? mode : "off").apply();
    }

    static String pictureGuard(Context c) {
        return prefs(c).getString("pictureGuard", "off");
    }

    /** How strict the picture check is: "strict", "normal" or "light" (see NudityPrep.threshold). */
    static void setPictureLevel(Context c, String level) {
        prefs(c).edit().putString("pictureLevel", "strict".equals(level) || "light".equals(level) ? level : "normal").apply();
    }

    static String pictureLevel(Context c) {
        return prefs(c).getString("pictureLevel", "normal");
    }

    /** What was chosen for single sites: {"host":"off"|"nudity"|"skin"} for pictures and for videos ("off" = show as they are). */
    static void setSiteMedia(Context c, String pictures, String videos) {
        prefs(c).edit().putString("pictureSiteModes", pictures == null ? "" : pictures).putString("videoSiteModes", videos == null ? "" : videos).apply();
    }

    /** The mode chosen for the site a page is on (or the site a file comes from), or null when no site choice covers it: the general setting applies then. */
    static String siteMode(Context c, boolean videos, String pageHost, String host) {
        String json = prefs(c).getString(videos ? "videoSiteModes" : "pictureSiteModes", "");
        if (json == null || json.length() < 3) return null;
        try {
            org.json.JSONObject o = new org.json.JSONObject(json);
            for (String h : new String[] {pageHost, host}) {
                if (h == null) continue;
                String x = h.toLowerCase(java.util.Locale.ROOT);
                if (x.startsWith("www.")) x = x.substring(4);
                java.util.Iterator<String> it = o.keys();
                while (it.hasNext()) {
                    String k = it.next();
                    if (x.equals(k) || x.endsWith("." + k)) return o.optString(k, null);
                }
            }
        } catch (org.json.JSONException ignored) {
        }
        return null;
    }

    static void setBlockImageSearch(Context c, boolean on) {
        prefs(c).edit().putBoolean("blockImageSearch", on).apply();
    }

    static boolean blockImageSearch(Context c) {
        return prefs(c).getBoolean("blockImageSearch", false);
    }

    /** The administrator's blocked words (see WordFilter). */
    static void setBlockedWords(Context c, String[] words) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; words != null && i < words.length; i++) {
            String w = com.familymdm.agent.sitepolicy.WordFilter.clean(words[i]);
            if (w != null) sb.append(sb.length() == 0 ? "" : "\n").append(w);
        }
        prefs(c).edit().putString("blockedWords", sb.toString()).apply();
    }

    static java.util.List<String> blockedWords(Context c) {
        String s = prefs(c).getString("blockedWords", "");
        java.util.List<String> out = new java.util.ArrayList<>();
        for (String w : s.split("\n")) if (!w.isEmpty()) out.add(w);
        return out;
    }

    /** "open", "restricted", "channels" (only what is allowed) or "blocked". */
    static String youtubeMode(Context c) {
        return prefs(c).getString("youtubeMode", "channels");
    }

    /** Kinds of YouTube videos that do not play: [[YouTube's name, the parent's word], ...] as text, "" = none. */
    static void setYoutubeKinds(Context c, String json) {
        prefs(c).edit().putString("youtubeKinds", json == null ? "" : json).apply();
    }

    static org.json.JSONArray youtubeKinds(Context c) {
        try {
            String s = prefs(c).getString("youtubeKinds", "");
            return s.isEmpty() ? null : new org.json.JSONArray(s);
        } catch (Exception e) {
            return null;
        }
    }

    static boolean youtubeRestricted(Context c) {
        return "restricted".equals(prefs(c).getString("youtubeMode", "channels"));
    }

    // ---------- loading what is already on disk ----------

    private static File dir(Context c) {
        File d = new File(c.getFilesDir(), "blocklists");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    /** The category files the current level needs, from the saved manifest; null if there is no usable manifest. */
    private static Map<String, JSONObject> needed(Context c) {
        try {
            String m = prefs(c).getString("filterManifest", null);
            if (m == null) return null;
            JSONObject man = new JSONObject(m);
            JSONArray cats = man.getJSONObject("tiers").optJSONArray(listTier(c));
            if (cats == null || cats.length() == 0) return null;
            Map<String, JSONObject> out = new HashMap<>();
            for (int i = 0; i < cats.length(); i++) {
                JSONObject cat = man.getJSONObject("categories").optJSONObject(cats.getString(i));
                if (cat == null) return null; // the level names a category that is not published: do not guess
                out.put(cats.getString(i), cat);
            }
            return out;
        } catch (Exception e) {
            return null;
        }
    }

    private static void ensureLoaded(Context c) {
        String key = listTier(c) + "|" + prefs(c).getString("filterManifest", "");
        if (loaded != null && key.equals(loadedFor)) return;
        loaded = null;
        loadedFor = key;
        Map<String, JSONObject> need = needed(c);
        if (need == null) return;
        List<BlockList> out = new ArrayList<>();
        List<String> names = new ArrayList<>();
        try {
            for (Map.Entry<String, JSONObject> e : need.entrySet()) {
                JSONObject cat = e.getValue();
                names.add(e.getKey());
                String file = cat.getString("file");
                File f = new File(dir(c), file);
                // Only a file that was fully downloaded and checked against the published checksum
                // is ever trusted; the checksum is remembered when it passes.
                if (!f.exists() || !cat.getString("sha256").equals(prefs(c).getString("sha:" + file, ""))) return;
                if (f.length() != cat.getLong("bytes")) return;
                out.add(BlockList.open(f));
            }
        } catch (Exception e) {
            return;
        }
        loaded = out;
        loadedNames = names;
    }

    /** What can't be asked for: "-" = nothing can; otherwise the kinds of websites, "*" = every one. */
    static void setAskOff(Context c, String off) {
        prefs(c).edit().putString("askOff", off == null ? "" : off).apply();
    }

    static boolean mayAsk(Context c) {
        return !"-".equals(prefs(c).getString("askOff", ""));
    }

    /** May they ask for this website? Its kind is the list it is on. */
    static boolean mayAsk(Context c, String url) {
        String off = prefs(c).getString("askOff", "");
        if (off.isEmpty()) return true;
        java.util.List<String> kinds = java.util.Arrays.asList(off.split(","));
        if (kinds.contains("-") || kinds.contains("*")) return false;
        if (kinds.contains("adult") && com.familymdm.agent.sitepolicy.SitePolicy.isBlockedAdult(url)) return false;
        String host = com.familymdm.agent.sitepolicy.SitePolicy.hostOf(url);
        List<BlockList> l;
        List<String> n;
        synchronized (LOCK) {
            ensureLoaded(c);
            l = loaded;
            n = loadedNames;
        }
        if (l == null || n == null || host == null) return true;
        for (int i = 0; i < l.size(); i++) if (kinds.contains(n.get(i)) && BlockList.anyBlocks(java.util.Collections.singletonList(l.get(i)), host)) return false;
        return true;
    }

    /** Same as blocks(), but ignoring the ad list (a site whose ads load, covered). */
    static boolean blocksExceptAds(Context c, String host) {
        List<BlockList> l;
        List<String> n;
        synchronized (LOCK) {
            ensureLoaded(c);
            l = loaded;
            n = loadedNames;
        }
        if (l == null || n == null) return false;
        for (int i = 0; i < l.size(); i++) {
            if ("ads".equals(n.get(i))) continue;
            if (BlockList.anyBlocks(java.util.Collections.singletonList(l.get(i)), host)) return true;
        }
        return false;
    }

    // ---------- sites whose ads load but are covered ----------

    /** Sites where ads load but are covered: from the dashboard, plus the ones set on this phone. */
    static void setCoveredFromDashboard(Context c, String[] sites) {
        StringBuilder b = new StringBuilder();
        if (sites != null) for (String s : sites) if (s != null && !s.trim().isEmpty()) b.append(s.trim().toLowerCase(java.util.Locale.ROOT)).append('\n');
        prefs(c).edit().putString("adsCoveredDash", b.toString()).apply();
    }

    static java.util.Set<String> coveredHere(Context c) {
        java.util.Set<String> s = new java.util.TreeSet<>();
        for (String x : prefs(c).getString("adsCoveredLocal", "").split("\n")) if (!x.isEmpty()) s.add(x);
        return s;
    }

    static void setCoveredHere(Context c, String host, boolean on) {
        java.util.Set<String> s = coveredHere(c);
        String h = host.toLowerCase(java.util.Locale.ROOT).replaceFirst("^www\\.", "").replaceFirst("^m\\.", "");
        if (on) s.add(h); else s.remove(h);
        prefs(c).edit().putString("adsCoveredLocal", String.join("\n", s)).apply();
    }

    static boolean adsCovered(Context c, String host) {
        if (host == null) return false;
        String h = host.toLowerCase(java.util.Locale.ROOT);
        String all = prefs(c).getString("adsCoveredDash", "") + "\n" + prefs(c).getString("adsCoveredLocal", "");
        for (String s : all.split("\n")) if (!s.isEmpty() && (h.equals(s) || h.endsWith("." + s))) return true;
        return false;
    }

    /** "Notice sites that refuse to open with ads blocked" (on unless switched off on the dashboard). */
    static void setAdsAutoCover(Context c, boolean on) {
        prefs(c).edit().putBoolean("adsAutoCover", on).apply();
    }

    static boolean adsAutoCover(Context c) {
        return prefs(c).getBoolean("adsAutoCover", true);
    }

    /** "Only what I allow": YouTube search works, to ask for videos (on unless switched off on the dashboard). */
    static void setYoutubeSearch(Context c, boolean on) {
        prefs(c).edit().putBoolean("youtubeSearch", on).apply();
    }

    /** Signing in to YouTube / Google's sign-in page opens only when the parent allowed it. */
    static void setYoutubeSignIn(Context c, boolean on) {
        prefs(c).edit().putBoolean("youtubeSignIn", on).apply();
    }

    static boolean youtubeSignIn(Context c) {
        return prefs(c).getBoolean("youtubeSignIn", false);
    }

    /** Downloads (yt-dlp, inside the MDM app): on unless the dashboard switched them off. */
    static void setDownloads(Context c, boolean on) {
        prefs(c).edit().putBoolean("downloads", on).apply();
    }

    static boolean downloads(Context c) {
        return prefs(c).getBoolean("downloads", true);
    }

    static boolean youtubeSearch(Context c) {
        return prefs(c).getBoolean("youtubeSearch", true);
    }

    /** Search results that are not allowed: "hide" their pictures, or show them with "skin" covered. */
    static void setYoutubeSearchPictures(Context c, String v) {
        prefs(c).edit().putString("youtubeSearchPictures", "skin".equals(v) ? "skin" : "show".equals(v) ? "show" : "hide").apply();
    }

    static String youtubeSearchPictures(Context c) {
        return prefs(c).getString("youtubeSearchPictures", "hide");
    }

    // ---------- downloading ----------

    /** Gets the lists in the background if they are missing or a day has passed. Safe to call often. */
    static void refreshAsync(final Context ctx, final boolean force) {
        final Context c = ctx.getApplicationContext();
        if (!wanted(c) || refreshing) return;
        boolean ready = active(c);
        long last = prefs(c).getLong("filterChecked", 0);
        if (!force && ready && System.currentTimeMillis() - last < RECHECK_MS) return;
        // Do not hammer GitHub: after a failed try, wait a little before the next one.
        if (!force && !ready && System.currentTimeMillis() - prefs(c).getLong("filterTried", 0) < 10 * 60 * 1000) return;
        refreshing = true;
        new Thread(() -> {
            try {
                prefs(c).edit().putLong("filterTried", System.currentTimeMillis()).apply();
                refresh(c);
                prefs(c).edit().remove("filterError").apply();
            } catch (Exception e) {
                // offline or GitHub unreachable: keep whatever is already verified, try again later
                prefs(c).edit().putString("filterError", String.valueOf(e.getMessage())).apply();
            } finally {
                refreshing = false;
            }
        }).start();
    }

    private static void refresh(Context c) throws Exception {
        String base = prefs(c).getString("filterBase", "");
        String manifestText = new String(fetch(base + "/manifest.json", 256 * 1024), "UTF-8");
        JSONObject man = new JSONObject(manifestText);
        JSONArray cats = man.getJSONObject("tiers").optJSONArray(listTier(c));
        if (cats == null || cats.length() == 0) throw new Exception("unknown level");
        for (int i = 0; i < cats.length(); i++) {
            JSONObject cat = man.getJSONObject("categories").getJSONObject(cats.getString(i));
            String file = cat.getString("file");
            if (!file.matches("[a-z0-9_-]{1,40}\\.bin")) throw new Exception("bad file name");
            String sha = cat.getString("sha256");
            File dest = new File(dir(c), file);
            if (dest.exists() && sha.equals(prefs(c).getString("sha:" + file, "")) && dest.length() == cat.getLong("bytes")) continue;
            File tmp = new File(dir(c), file + ".tmp");
            String got = download(base + "/" + file, tmp, cat.getLong("bytes"));
            if (!got.equals(sha)) {
                tmp.delete();
                throw new Exception("checksum mismatch for " + file);
            }
            if (dest.exists()) dest.delete();
            if (!tmp.renameTo(dest)) throw new Exception("could not save " + file);
            prefs(c).edit().putString("sha:" + file, sha).apply();
        }
        // Only now that every file is in place does the new manifest take effect.
        prefs(c).edit().putString("filterManifest", manifestText).putLong("filterChecked", System.currentTimeMillis()).apply();
        synchronized (LOCK) {
            loaded = null;
            loadedFor = "";
        }
    }

    private static HttpURLConnection open(String url) throws Exception {
        if (!url.startsWith(GITHUB)) throw new Exception("lists only come from GitHub");
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        h.setConnectTimeout(20000);
        h.setReadTimeout(60000);
        h.setInstanceFollowRedirects(true);
        if (h.getResponseCode() != 200) {
            int code = h.getResponseCode();
            h.disconnect();
            throw new Exception("HTTP " + code);
        }
        return h;
    }

    private static byte[] fetch(String url, int max) throws Exception {
        HttpURLConnection h = open(url);
        try (InputStream in = h.getInputStream()) {
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
                if (out.size() > max) throw new Exception("too large");
            }
            return out.toByteArray();
        } finally {
            h.disconnect();
        }
    }

    /** Downloads to `dest`, returning the SHA-256 (hex) of what arrived. */
    private static String download(String url, File dest, long expectedBytes) throws Exception {
        if (expectedBytes <= 0 || expectedBytes > MAX_FILE_BYTES) throw new Exception("bad size");
        HttpURLConnection h = open(url);
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        long total = 0;
        try (InputStream in = h.getInputStream(); FileOutputStream out = new FileOutputStream(dest)) {
            byte[] buf = new byte[32768];
            int n;
            while ((n = in.read(buf)) > 0) {
                total += n;
                if (total > expectedBytes) throw new Exception("larger than published");
                md.update(buf, 0, n);
                out.write(buf, 0, n);
            }
        } finally {
            h.disconnect();
        }
        if (total != expectedBytes) throw new Exception("incomplete download");
        StringBuilder sb = new StringBuilder();
        for (byte b : md.digest()) sb.append(String.format("%02x", b));
        return sb.toString();
    }
}
