package com.familymdm.agent;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.SystemClock;

import com.familymdm.agent.inspect.YoutubeInspector;
import com.familymdm.agent.sitepolicy.PageJudge;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The third look at a site, after the lists and the family servers: at the page itself. A new adult site that nobody knows yet still says what it is, in its
 * own words (PageJudge). Only while adult sites are closed on this phone, never for a well-known site or one the parent opened, and all of it on the phone.
 *
 * - A browser that goes through Inspection: every page of an unknown site is read before it is passed on, so an adult one is never seen.
 * - Any other browser: the filter only learns a site's name there. When the address bar shows an unknown one, the phone reads its front page itself, while the
 *   browser goes on, so nobody waits for it; when it is an adult one, our page comes over the browser and the site stays closed.
 */
final class PageLook implements YoutubeInspector.PageCheck {
    private static final long KEEP_MS = 60L * 24 * 3600_000, FINE_MS = 24 * 3600_000L;
    private static final int READ = 500_000, MOST = 1500;

    private final Context c;

    PageLook(Context c) {
        this.c = c.getApplicationContext();
    }

    // ---------- what was found out ----------

    private static Map<String, Long> closed; // site -> until when
    private static final Map<String, Long> FINE = Collections.synchronizedMap(new LinkedHashMap<String, Long>(64, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, Long> e) {
            return size() > 2000;
        }
    });

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("pageLook", Context.MODE_PRIVATE);
    }

    private static synchronized Map<String, Long> closed(Context c) {
        if (closed == null) {
            Map<String, Long> m = new java.util.concurrent.ConcurrentHashMap<>();
            long now = System.currentTimeMillis();
            SharedPreferences.Editor old = null;
            for (Map.Entry<String, ?> e : prefs(c).getAll().entrySet()) {
                if (e.getValue() instanceof Long && (Long) e.getValue() > now) m.put(e.getKey(), (Long) e.getValue());
                else (old == null ? old = prefs(c).edit() : old).remove(e.getKey());
            }
            if (old != null) old.apply();
            closed = m;
        }
        return closed;
    }

    private static String clean(String host) {
        String h = host.toLowerCase(Locale.ROOT);
        if (h.endsWith(".")) h = h.substring(0, h.length() - 1);
        return h.startsWith("www.") ? h.substring(4) : h;
    }

    /** Was this site, or the one it belongs to, found to be an adult one by its page? */
    static boolean known(Context c, String host) {
        Map<String, Long> m = closed(c);
        if (m.isEmpty() || !on(c)) return false;
        for (String h = clean(host); h.indexOf('.') > 0; h = h.substring(h.indexOf('.') + 1)) if (m.containsKey(h)) return true;
        return false;
    }

    private static void close(Context c, String host) {
        String h = clean(host);
        Map<String, Long> m = closed(c);
        if (m.size() >= MOST) return;
        long until = System.currentTimeMillis() + KEEP_MS;
        if (m.put(h, until) != null) return;
        prefs(c).edit().putLong(h, until).apply();
        Agent.addEvent(c, "restriction", "Closed " + h + ": its own page says it is an adult site. No list has it yet.");
        AgentService.requestSync();
    }

    /** Sites one page of which may be an adult one: site -> that page. */
    private static final Map<String, String> MAYBE = Collections.synchronizedMap(new LinkedHashMap<String, String>(32, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, String> e) {
            return size() > 300;
        }
    });

    /** The words of a page as our own Browser shows it. */
    boolean words(String host, String title, String text) {
        if (!on(c)) return false;
        PageJudge.Page p = new PageJudge.Page();
        p.title = title == null ? "" : title;
        p.text = text == null ? "" : text;
        p.labelled = p.text.equals("RTA-5042-1996-1400-1577-RTA");
        if (!adult(host, p)) return false;
        close(c, host);
        return true;
    }

    private static boolean adult(String host, String html) {
        return adult(host, PageJudge.read(html));
    }

    private static boolean adult(String host, PageJudge.Page p) {
        float sure = p.labelled ? 1 : PageJudge.certain(p.title, p.text);
        if (sure >= PageJudge.SURE) return true;
        if (sure < PageJudge.LIKELY) return false;
        String page = p.title + "|" + p.text.length(), before = MAYBE.put(clean(host), page);
        return before != null && !before.equals(page); // a second, different page of this site says so too
    }

    /** The sites closed like this, the newest first (30 at most). */
    static org.json.JSONArray report(Context c) {
        java.util.List<Map.Entry<String, Long>> all = new java.util.ArrayList<>(closed(c).entrySet());
        all.sort((a, b) -> Long.compare(b.getValue(), a.getValue()));
        org.json.JSONArray out = new org.json.JSONArray();
        for (Map.Entry<String, Long> e : all) if (out.length() < 30) out.put(e.getKey());
        return out;
    }

    static boolean on(Context c) {
        return Agent.prefs(c).getBoolean("pageLook", true) && WebFilter.closes(c, "adult");
    }

    // ---------- browsers that go through Inspection ----------

    @Override
    public boolean wants(String host) {
        return host != null && (on(c) && FamilyDns.judges(c, null, host) || AiLook.judges(c, host));
    }

    @Override
    public String instead(String url, String host, byte[] page) {
        String html = text(page, null);
        boolean ai = AiLook.judges(c, host), front = com.familymdm.agent.sitepolicy.AiSite.front(url);
        if (on(c) && FamilyDns.judges(c, null, host) && adult(host, html)) close(c, host);
        else if (ai && front && com.familymdm.agent.sitepolicy.AiSite.page(html)) AiLook.close(c, host);
        else {
            if (!ai || front) FINE.put(clean(host), System.currentTimeMillis() + 10 * 60_000L); // read here already: glance() need not
            return null;
        }
        String why = BrowserCategoryFilter.refusal(c, host);
        return TlsInspection.closedPage(c, url, why == null ? "This site is closed on this phone." : why);
    }

    // ---------- the others ----------

    private static final ExecutorService READING = Executors.newFixedThreadPool(2, r -> {
        Thread t = new Thread(r, "mdm-page-look");
        t.setDaemon(true);
        return t;
    });
    private static long lookedAt;
    private static String last = "";

    /** Something moved in this browser: is a site shown that nobody knows? Main thread. */
    static void glance(final BlockAccessibilityService s, final String pkg) {
        long now = SystemClock.elapsedRealtime();
        if (now - lookedAt < 800) return;
        lookedAt = now;
        final Context c = s.getApplicationContext();
        if (!on(c) && !AiLook.on(c)) return;
        final String host = BrowserSites.siteShown(s);
        if (host == null || host.equals(last)) return;
        last = host;
        if (known(c, host) || shutAsAi(c, host)) {
            SiteShut.refused(c, pkg); // the browser still knew the way, so nothing was refused
            return;
        }
        Long fine = FINE.get(clean(host));
        if (fine != null && fine > System.currentTimeMillis()) return;
        READING.execute(() -> {
            final boolean forAdult = FamilyDns.judges(c, pkg, host), forAi = AiLook.judges(c, host) && !Protection.skips(c, pkg);
            if (!forAdult && !forAi) return;
            if (TlsInspection.running()) { // a browser that goes through it has its pages read on the way
                SystemClock.sleep(2500);
                Long seen = FINE.get(clean(host));
                if (seen != null && seen > System.currentTimeMillis() || known(c, host) || shutAsAi(c, host)) return;
            }
            long from = SystemClock.elapsedRealtime();
            String html = read("https://", host);
            if (html == null) html = read("http://", host); // an old site without a secure address
            Boolean adult = html == null ? null : forAdult && adult(host, html);
            if (adult != null && !adult && forAi && com.familymdm.agent.sitepolicy.AiSite.page(html)) {
                AiLook.close(c, host);
                SiteShut.refused(c, pkg);
                return;
            }
            android.util.Log.i("MdmAgent", "a site nobody knows was read: " + (adult == null ? "not reached" : adult ? "adult, closed" : "ordinary") + ", " + (SystemClock.elapsedRealtime() - from) + " ms");
            if (adult == null) return; // not reached: looked at again next time
            if (!adult) {
                FINE.put(clean(host), System.currentTimeMillis() + FINE_MS);
                return;
            }
            close(c, host);
            SiteShut.refused(c, pkg);
        });
    }

    /** Closed as an AI, and not opened by the parent. */
    private static boolean shutAsAi(Context c, String host) {
        return AiLook.judges(c, host) && AiLook.known(c, host);
    }

    /** Reads the front page of a site, like a browser would. Null when it could not be read, or is another site's page; "" when it is not a page. */
    private static String read(String how, String host) {
        HttpURLConnection con = null;
        try {
            con = (HttpURLConnection) new URL(how + host + "/").openConnection();
            con.setConnectTimeout(6000);
            con.setReadTimeout(8000);
            con.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36");
            con.setRequestProperty("Accept", "text/html,application/xhtml+xml");
            con.setRequestProperty("Accept-Language", Locale.getDefault().toLanguageTag());
            if (con.getResponseCode() != 200) return null;
            String to = clean(con.getURL().getHost()), from = clean(host), type = con.getContentType();
            if (!to.equals(from) && !to.endsWith("." + from) && !from.endsWith("." + to)) return null;
            if (type != null && !type.toLowerCase(Locale.ROOT).contains("html")) return "";
            ByteArrayOutputStream all = new ByteArrayOutputStream();
            try (InputStream in = con.getInputStream()) {
                byte[] b = new byte[16384];
                for (int n; all.size() < READ && (n = in.read(b)) > 0; ) all.write(b, 0, n);
            }
            return text(all.toByteArray(), type);
        } catch (Exception e) {
            return null;
        } finally {
            if (con != null) con.disconnect();
        }
    }

    private static final Pattern CHARSET = Pattern.compile("charset\\s*=\\s*[\"']?([A-Za-z0-9_\\-]{3,20})", Pattern.CASE_INSENSITIVE);

    /** The page in the letters it was written in (many older sites do not use UTF-8, and then every word would be lost). */
    private static String text(byte[] page, String type) {
        Charset cs = StandardCharsets.UTF_8;
        Matcher m = CHARSET.matcher((type == null ? "" : type + " ") + new String(page, 0, Math.min(page.length, 2048), StandardCharsets.ISO_8859_1));
        if (m.find()) try {
            cs = Charset.forName(m.group(1));
        } catch (Exception unknown) {
            // read as UTF-8
        }
        return new String(page, 0, Math.min(page.length, 900_000), cs);
    }
}
