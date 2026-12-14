package com.familymdm.agent;

import android.content.Context;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.Proxy;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Finding apps for LockGuard's store. Which apps match a search (or are top in a category) comes from
 * Google Play's public website, the same page a browser gets; everything about each app (name, icon,
 * category, age rating, screenshots) then comes from Google Play through our own anonymous client.
 * No Google account, no outside library.
 */
final class StoreClient {
    private StoreClient() {}

    private static final Pattern APP_ID = Pattern.compile("/store/apps/details\\?id=([A-Za-z0-9_]+(?:\\.[A-Za-z0-9_]+)+)");
    private static final Map<String, PlayAnon.StoreApp> cache = new LinkedHashMap<String, PlayAnon.StoreApp>(64, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, PlayAnon.StoreApp> e) {
            return size() > 400;
        }
    };

    /** Apps matching what was typed, best first. */
    static List<PlayAnon.StoreApp> search(Context c, String query) throws Exception {
        String q = URLEncoder.encode(query.trim(), "UTF-8");
        return details(c, idsFrom("https://play.google.com/store/search?q=" + q + "&c=apps" + lang()));
    }

    /** Top apps of one Play category (an id such as COMMUNICATION, or GAME for games). */
    static List<PlayAnon.StoreApp> category(Context c, String id) throws Exception {
        return details(c, idsFrom("https://play.google.com/store/apps/category/" + URLEncoder.encode(id, "UTF-8") + "?" + lang().substring(1)));
    }

    /** One app (cached). */
    static PlayAnon.StoreApp app(Context c, String pkg) throws Exception {
        synchronized (cache) {
            PlayAnon.StoreApp a = cache.get(pkg);
            if (a != null) return a;
        }
        List<PlayAnon.StoreApp> l = details(c, java.util.Collections.singletonList(pkg));
        return l.isEmpty() ? null : l.get(0);
    }

    private static List<PlayAnon.StoreApp> details(Context c, List<String> ids) throws Exception {
        List<String> need = new ArrayList<>();
        synchronized (cache) {
            for (String id : ids) if (!cache.containsKey(id)) need.add(id);
        }
        if (!need.isEmpty()) {
            Map<String, PlayAnon.StoreApp> got = PlayUpdates.storeDetails(c, need);
            synchronized (cache) {
                cache.putAll(got);
            }
        }
        List<PlayAnon.StoreApp> out = new ArrayList<>();
        synchronized (cache) {
            for (String id : ids) {
                PlayAnon.StoreApp a = cache.get(id);
                if (a != null) out.add(a);
            }
        }
        return out;
    }

    private static final Pattern ANY_ID = Pattern.compile("[?&]id=([A-Za-z0-9_]+(?:\\.[A-Za-z0-9_]+)+)");
    private static final Pattern BARE_ID = Pattern.compile("[A-Za-z][A-Za-z0-9_]*(?:\\.[A-Za-z0-9_]+)+");

    /**
     * The app in whatever Google Play link the parent pasted on the dashboard: a play.google.com page, a market:// link, a short
     * share link (followed to the real page), or just the app id. Null when there is no app in it.
     */
    static String idFromLink(String link) throws IOException {
        String s = link == null ? "" : link.trim();
        if (BARE_ID.matcher(s).matches()) return s;
        Matcher m = ANY_ID.matcher(s);
        if (m.find()) return m.group(1);
        if (!s.startsWith("http://") && !s.startsWith("https://")) return null;
        // A short link (play.app.goo.gl, g.co, ...): follow it and look in where it ends up, then in the page itself.
        HttpURLConnection con = (HttpURLConnection) new URL(s).openConnection(Proxy.NO_PROXY);
        con.setInstanceFollowRedirects(true);
        con.setConnectTimeout(15_000);
        con.setReadTimeout(20_000);
        con.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android " + android.os.Build.VERSION.RELEASE
                + ") AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36");
        try {
            con.getResponseCode();
            m = ANY_ID.matcher(con.getURL().toString());
            if (m.find()) return m.group(1);
            try (InputStream in = con.getInputStream()) {
                byte[] buf = new byte[65536];
                int n, total = 0;
                ByteArrayOutputStream b = new ByteArrayOutputStream();
                while (total < 512 * 1024 && (n = in.read(buf)) > 0) { b.write(buf, 0, n); total += n; }
                m = APP_ID.matcher(new String(b.toByteArray(), StandardCharsets.UTF_8));
                return m.find() ? m.group(1) : null;
            }
        } catch (IOException e) {
            return null; // the page did not open (a 404, no such site): no app in this link
        } finally {
            con.disconnect();
        }
    }

    private static String lang() {
        Locale l = Locale.getDefault();
        String gl = l.getCountry().isEmpty() ? "US" : l.getCountry();
        return "&hl=" + l.getLanguage() + "&gl=" + gl;
    }

    private static List<String> idsFrom(String url) throws IOException {
        HttpURLConnection con = (HttpURLConnection) new URL(url).openConnection(Proxy.NO_PROXY);
        con.setConnectTimeout(15_000);
        con.setReadTimeout(30_000);
        con.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android " + android.os.Build.VERSION.RELEASE
                + ") AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36");
        con.setRequestProperty("Accept-Language", Locale.getDefault().toLanguageTag());
        int code = con.getResponseCode();
        if (code != 200) throw new IOException("Google Play's search answered " + code);
        String html;
        try (InputStream in = con.getInputStream()) {
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
            html = new String(b.toByteArray(), StandardCharsets.UTF_8);
        } finally {
            con.disconnect();
        }
        Set<String> ids = new LinkedHashSet<>();
        Matcher m = APP_ID.matcher(html);
        while (m.find() && ids.size() < 30) ids.add(m.group(1));
        return new ArrayList<>(ids);
    }
}
