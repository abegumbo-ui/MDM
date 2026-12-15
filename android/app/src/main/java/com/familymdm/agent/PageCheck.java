package com.familymdm.agent;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.URL;
import java.nio.charset.Charset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Abe on the child's phone: when a page is asked for, the phone reads it and judges it the same way Abe does on the
 * dashboard (src/abe-read.js, with the same word lists: AbeLexicon). "safe" pages may be approved by themselves when
 * the parent turned that on (the dashboard does the approving at the next check-in). Plain Java only (no Android
 * classes), so it can be checked against the dashboard's copy on a computer.
 */
final class PageCheck {
    private PageCheck() { }

    static final int MAX = 600_000;
    private static final String UA = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36";

    /** What a person would read on a page, plus what is on it besides words. */
    static final class Page {
        String url = "", title = "", description = "", text = "", lead = "";
        int pictures, videos;
        boolean login, comments, adultMeta;
    }

    /** Abe's judgement: "safe", "unsure" or "unsafe", the kind of page, and why in plain words. */
    static final class Verdict {
        String host = "", title = "", verdict = "unsure", kind = "general", why = "";
        final List<String> risky = new ArrayList<>(), mild = new ArrayList<>(), good = new ArrayList<>();
    }

    // ---------- reading ----------

    private static final Pattern TAG = Pattern.compile("<[^>]*>");
    private static final Pattern ENTITY = Pattern.compile("&(#\\d+|#x[0-9a-fA-F]+|[a-zA-Z]+\\d*);");
    private static final Pattern SPACES = Pattern.compile("[\\s\\u00A0\\u2000-\\u200B\\u3000]+");
    private static final Map<String, String> ENT = new LinkedHashMap<>();
    static {
        String[][] e = {{"amp", "&"}, {"quot", "\""}, {"apos", "'"}, {"lt", "<"}, {"gt", ">"}, {"nbsp", " "}, {"#39", "'"}, {"#x27", "'"},
                {"mdash", "\u2014"}, {"ndash", "\u2013"}, {"rsquo", "\u2019"}, {"lsquo", "\u2018"}, {"ldquo", "\u201C"}, {"rdquo", "\u201D"}, {"hellip", "\u2026"}};
        for (String[] x : e) ENT.put(x[0], x[1]);
    }

    static String decode(String s) {
        Matcher m = ENTITY.matcher(s == null ? "" : s);
        StringBuffer out = new StringBuffer();
        while (m.find()) {
            String k = m.group(1).toLowerCase(Locale.ROOT), r;
            if (ENT.containsKey(k)) r = ENT.get(k);
            else if (k.charAt(0) == '#') {
                int n;
                try { n = k.charAt(1) == 'x' ? Integer.parseInt(k.substring(2), 16) : Integer.parseInt(k.substring(1)); } catch (NumberFormatException ex) { n = 0; }
                r = n > 0 && n < 0x110000 ? new String(Character.toChars(n)) : " ";
            } else r = m.group(0);
            m.appendReplacement(out, Matcher.quoteReplacement(r));
        }
        m.appendTail(out);
        return out.toString();
    }

    static String strip(String s) {
        return SPACES.matcher(decode(TAG.matcher(s == null ? "" : s).replaceAll(" "))).replaceAll(" ").trim();
    }

    private static String cut(String s, int n) { return s.length() > n ? s.substring(0, n) : s; }

    private static int count(String body, String re) {
        Matcher m = Pattern.compile(re, Pattern.CASE_INSENSITIVE).matcher(body);
        int n = 0;
        while (m.find()) n++;
        return n;
    }

    private static String meta(String html, String name) {
        Matcher m = Pattern.compile("<meta\\b[^>]*(?:name|property)\\s*=\\s*[\"']" + Pattern.quote(name) + "[\"'][^>]*>", Pattern.CASE_INSENSITIVE).matcher(html);
        if (!m.find()) return "";
        Matcher c = Pattern.compile("content\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)')", Pattern.CASE_INSENSITIVE).matcher(m.group());
        return c.find() ? strip(c.group(1) != null ? c.group(1) : c.group(2)) : "";
    }

    static Page readHtml(String html, String url) {
        html = cut(html == null ? "" : html, MAX);
        Page p = new Page();
        p.url = url == null ? "" : url;
        Matcher t = Pattern.compile("<title[^>]*>([\\s\\S]*?)</title>", Pattern.CASE_INSENSITIVE).matcher(html);
        String title = t.find() ? t.group(1) : "";
        p.title = cut(strip(title.isEmpty() ? meta(html, "og:title") : title), 200);
        String d = meta(html, "description");
        p.description = cut(d.isEmpty() ? meta(html, "og:description") : d, 400);
        String body = Pattern.compile("<(script|style|noscript|svg|template)[\\s\\S]*?</\\1>", Pattern.CASE_INSENSITIVE).matcher(html).replaceAll(" ");
        body = Pattern.compile("<!--[\\s\\S]*?-->").matcher(body).replaceAll(" ");
        String text = strip(Pattern.compile("</(p|div|li|h\\d|tr|br|section|article)>", Pattern.CASE_INSENSITIVE).matcher(body).replaceAll(". "));
        p.text = cut(text.replaceAll("(\\. ){2,}", ". "), 60000);
        Matcher para = Pattern.compile("<p\\b[^>]*>([\\s\\S]*?)</p>", Pattern.CASE_INSENSITIVE).matcher(body);
        while (para.find()) {
            String s = strip(para.group(1));
            if (s.length() < 80 || Pattern.compile("[{}|]{2}|^\\W").matcher(s).find()) continue;
            int letters = 0;
            for (int i = 0; i < s.length(); i++) { char ch = s.charAt(i); if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z')) letters++; }
            if (letters > s.length() * 0.6) { p.lead = cut(s, 500); break; }
        }
        p.pictures = count(body, "<img\\b");
        p.videos = count(body, "<video\\b") + count(body, "<iframe[^>]+(youtube\\.com|youtube-nocookie\\.com|vimeo\\.com|dailymotion\\.com|twitch\\.tv)");
        p.login = Pattern.compile("<input[^>]+type=[\"']?password", Pattern.CASE_INSENSITIVE).matcher(body).find();
        p.comments = Pattern.compile("\\b(comments?|replies|reply|join the discussion|leave a comment)\\b", Pattern.CASE_INSENSITIVE).matcher(p.text).find()
                && Pattern.compile("<(textarea|form)\\b", Pattern.CASE_INSENSITIVE).matcher(body).find();
        p.adultMeta = Pattern.compile("<meta[^>]+name=[\"']rating[\"'][^>]+content=[\"'](adult|mature|rta-5042-1996-1400-1577-rta)", Pattern.CASE_INSENSITIVE).matcher(html).find();
        return p;
    }

    // ---------- judging (word for word the same as abe-read.js) ----------

    static String norm(String s) {
        return " " + (s == null ? "" : s).toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9+]+", " ").trim() + " ";
    }

    static int found(String hay, String term) {
        boolean pre = term.endsWith("~");
        String t = norm(pre ? term.substring(0, term.length() - 1) : term);
        t = t.substring(0, t.length() - 1); // without the space at the end
        String needle = pre ? t : t + " ";
        int n = 0, i = hay.indexOf(needle);
        while (i >= 0 && n < 5) { n++; i = hay.indexOf(needle, i + needle.length() - 1); }
        return n;
    }

    static String hostOf(String u) {
        try {
            String h = new URL(u).getHost().toLowerCase(Locale.ROOT);
            return h.startsWith("www.") ? h.substring(4) : h;
        } catch (Exception e) {
            return "";
        }
    }

    private static boolean onDomain(String host, String kind) {
        for (int k = 0; k < AbeLexicon.DOMAIN_KINDS.length; k++) {
            if (!AbeLexicon.DOMAIN_KINDS[k].equals(kind)) continue;
            for (String d : AbeLexicon.DOMAINS[k]) if (d.startsWith(".") ? host.endsWith(d) : host.equals(d) || host.endsWith("." + d)) return true;
        }
        return false;
    }

    private static final String[] KIND_KEYS = {"adult", "gambling", "drugs", "weapons", "violence", "selfharm", "dating", "chat", "bypass", "piracy", "hate", "profanity"};
    private static final String[] KIND_WORDS = {"adult content", "gambling", "drugs or alcohol", "weapons", "violence", "self-harm", "dating", "chatting with other people", "getting around filters", "pirated movies or apps", "hate", "bad language"};

    private static String kindWords(String k) {
        for (int i = 0; i < KIND_KEYS.length; i++) if (KIND_KEYS[i].equals(k)) return KIND_WORDS[i];
        return k;
    }

    static Verdict judge(Page page) {
        Verdict v = new Verdict();
        String host = hostOf(page.url);
        v.host = host;
        String top = norm(page.title + " " + page.description + " " + page.url.replaceFirst("^https?://", ""));
        String all = norm(page.title + " " + page.description + " " + page.text);
        List<String> firstWords = null;
        // A long page (a front page, a big article) mentions many things in passing: it takes more weak words there.
        int big = page.text.length() > 20000 ? 2 : 0;
        for (int c = 0; c < AbeLexicon.RISK.length; c++) {
            String cat = AbeLexicon.RISK[c];
            List<String> strong = new ArrayList<>(), weak = new ArrayList<>();
            for (String w : AbeLexicon.STRONG[c]) if (found(all, w) > 0 || found(top, w) > 0) strong.add(w);
            int weakTop = 0;
            for (String w : AbeLexicon.WEAK[c]) {
                if (found(all, w) > 0) weak.add(w);
                if (found(top, w) > 0) weakTop++;
            }
            boolean listed = onDomain(host, cat);
            boolean sure = listed || !strong.isEmpty() || weak.size() + weakTop >= AbeLexicon.NEED[c] + big || ("adult".equals(cat) && page.adultMeta);
            if (sure) {
                v.risky.add(cat);
                if (firstWords == null) {
                    firstWords = new ArrayList<>();
                    if (listed) firstWords.add(host);
                    firstWords.addAll(strong);
                    firstWords.addAll(weak);
                }
            } else if (!weak.isEmpty()) v.mild.add(cat);
        }
        String best = "";
        int bestN = 0;
        for (int g = 0; g < AbeLexicon.GOOD.length; g++) {
            int n = 0;
            for (String w : AbeLexicon.GOOD_WORDS[g]) if (found(all, w) > 0) n++;
            if (n >= 2) v.good.add(AbeLexicon.GOOD[g]);
            if (n > bestN) { best = AbeLexicon.GOOD[g]; bestN = n; }
        }
        String goodSite = onDomain(host, "education") ? "education" : onDomain(host, "government") ? "government" : "";
        String knownAs = "";
        for (String k : AbeLexicon.DOMAIN_KINDS) if (onDomain(host, k)) { knownAs = k; break; }
        v.kind = !knownAs.isEmpty() ? knownAs : bestN >= 3 ? best : "general";
        boolean everyday = java.util.Arrays.asList("education", "reference", "government", "kids", "cooking", "religion", "health").contains(best);
        boolean enough = page.text.length() >= 150 || !goodSite.isEmpty();
        List<String> worryMild = new ArrayList<>(v.mild);
        worryMild.remove("chat");
        if (!v.risky.isEmpty()) v.verdict = "unsafe";
        else if (enough && worryMild.size() <= (goodSite.isEmpty() ? 1 : 3) && !v.mild.contains("profanity") && !page.login && (!goodSite.isEmpty() || (bestN >= 3 && everyday))) v.verdict = "safe";
        else v.verdict = "unsure";
        if ("unsafe".equals(v.verdict)) {
            StringBuilder b = new StringBuilder("It has to do with ");
            for (int i = 0; i < v.risky.size(); i++) b.append(i == 0 ? "" : ", ").append(kindWords(v.risky.get(i)));
            if (firstWords != null && !firstWords.isEmpty()) b.append(" (").append(String.join(", ", firstWords.subList(0, Math.min(3, firstWords.size())))).append(")");
            v.why = b.append(".").toString();
        } else if ("safe".equals(v.verdict)) {
            v.why = (!goodSite.isEmpty() ? "It is a known " + goodSite + " site" : "It reads like " + (v.kind.matches("^[aeiou].*") ? "an " : "a ") + v.kind + " page") + " and nothing on it is a worry.";
        } else if (!enough) {
            v.why = "There is too little text on it to tell." + (page.pictures + page.videos > 0 ? " It is mostly pictures or videos." : "");
        } else if (page.login) {
            v.why = "It asks to sign in, so I can't see what is behind it.";
        } else if (!worryMild.isEmpty() || v.mild.contains("profanity")) {
            StringBuilder b = new StringBuilder("A few words on it are a little worrying: ");
            for (int i = 0; i < v.mild.size(); i++) b.append(i == 0 ? "" : ", ").append(kindWords(v.mild.get(i)));
            v.why = b.append(".").toString();
        } else if (!"general".equals(v.kind)) {
            v.why = "Nothing on it is a worry. It is a " + v.kind + " page, so it's your call.";
        } else {
            v.why = "Nothing on it is a worry, but it isn't clearly a learning, reference or other everyday page.";
        }
        v.title = page.title.isEmpty() ? host : page.title;
        return v;
    }

    // ---------- fetching (only public addresses) ----------

    static boolean publicAddress(String u) {
        try {
            URL url = new URL(u);
            String p = url.getProtocol();
            if (!"http".equals(p) && !"https".equals(p)) return false;
            if (url.getUserInfo() != null || (url.getPort() != -1 && url.getPort() != 80 && url.getPort() != 443)) return false;
            String h = url.getHost().toLowerCase(Locale.ROOT);
            if (!h.contains(".") || h.matches(".*\\.(local|lan|home|internal|localhost|arpa)$")) return false;
            for (InetAddress a : InetAddress.getAllByName(h)) {
                if (a.isLoopbackAddress() || a.isSiteLocalAddress() || a.isLinkLocalAddress() || a.isAnyLocalAddress() || a.isMulticastAddress()) return false;
                byte[] b = a.getAddress();
                if (b.length == 4 && (b[0] & 0xff) == 100 && (b[1] & 0xff) >= 64 && (b[1] & 0xff) <= 127) return false; // carrier/Tailscale range
                if (b.length == 16 && ((b[0] & 0xfe) == 0xfc)) return false; // private IPv6
            }
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /** A public page's raw text (at most `max` bytes), or "" if it didn't open. Never on the main thread. */
    static String fetch(String u, int max) {
        try {
            for (int hops = 0; hops < 5; hops++) {
                if (!publicAddress(u)) return "";
                HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection();
                c.setInstanceFollowRedirects(false);
                c.setConnectTimeout(6000);
                c.setReadTimeout(8000);
                c.setRequestProperty("User-Agent", UA);
                c.setRequestProperty("Accept-Language", "en-US,en;q=0.8");
                int code = c.getResponseCode();
                String to = c.getHeaderField("Location");
                if (code >= 300 && code < 400 && to != null) { u = new URL(new URL(u), to).toString(); c.disconnect(); continue; }
                if (code < 200 || code >= 300) { c.disconnect(); return ""; }
                String type = c.getContentType() == null ? "" : c.getContentType();
                if (!type.isEmpty() && !type.matches("(?i).*(text|html|json|xml).*")) { c.disconnect(); return ""; }
                Charset cs = Charset.forName("UTF-8");
                Matcher m = Pattern.compile("charset=([\\w-]+)", Pattern.CASE_INSENSITIVE).matcher(type);
                if (m.find()) try { cs = Charset.forName(m.group(1)); } catch (Exception ignored) { }
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                try (InputStream in = c.getInputStream()) {
                    byte[] buf = new byte[16384];
                    for (int n; (n = in.read(buf)) > 0 && out.size() < max; ) out.write(buf, 0, Math.min(n, max - out.size()));
                }
                c.disconnect();
                return new String(out.toByteArray(), cs);
            }
        } catch (Exception ignored) {
        }
        return "";
    }

    /** Read a page and judge it (on the phone, at the moment it is asked for). */
    static Verdict check(String url) {
        String html = fetch(url, MAX);
        Verdict v = judge(readHtml(html, url));
        if (html.isEmpty() && !"unsafe".equals(v.verdict) && !"education".equals(v.kind) && !"government".equals(v.kind)) {
            v.verdict = "unsure";
            v.why = "The page didn't open for me (some sites turn automatic readers away), so I couldn't read it.";
        }
        return v;
    }
}
