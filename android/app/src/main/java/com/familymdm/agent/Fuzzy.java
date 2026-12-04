package com.familymdm.agent;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Search that finds what you mean, not only what you typed exactly: the same rules as the dashboard's search
 * (src/fuzzy.js). A word matches when it is the same word, another form of it (block / blocked / blocking), the start
 * of it (still typing), has a typo or two, or means the same thing here (porn -> adult, wifi -> network, kid -> child).
 * GROUPS is kept identical to SYNONYM_GROUPS in src/fuzzy.js (test/search.test.js checks).
 */
final class Fuzzy {
    private Fuzzy() {}

    static final String[][] GROUPS = {
            {"porn", "adult", "nsfw", "explicit", "sex", "sexual", "nudity", "nude", "naked", "xxx", "inappropriate", "skin"},
            {"wifi", "wireless", "network", "hotspot", "router"},
            {"internet", "online", "data", "connection", "web", "offline"},
            {"kid", "kids", "child", "children", "young", "son", "daughter", "teen", "teenager", "boy", "girl"},
            {"lock", "pin", "password", "passcode", "code", "unlock"},
            {"block", "close", "ban", "stop", "forbid", "deny", "hide", "restrict", "disallow", "prevent"},
            {"allow", "permit", "unblock", "approve", "whitelist", "let", "enable", "accept"},
            {"time", "limit", "hours", "minutes", "daily", "usage", "screentime"},
            {"bedtime", "night", "sleep", "curfew", "schedule", "school", "break", "lunch", "shabbos", "sabbath"},
            {"app", "application", "program", "software"},
            {"site", "website", "page", "url", "domain", "link", "web"},
            {"browser", "chrome", "jelly", "firefox", "samsung"},
            {"youtube", "yt", "video", "shorts", "channel"},
            {"music", "song", "artist", "album", "playlist"},
            {"call", "phone", "dial", "dialer", "contact", "ring"},
            {"text", "sms", "message", "chat", "whatsapp", "mms"},
            {"location", "gps", "where", "map", "track", "tracking", "locate"},
            {"screenshot", "picture", "photo", "image", "snapshot", "watch", "live", "spy", "monitor"},
            {"remote", "control", "takeover", "tap", "mirror", "teamviewer"},
            {"update", "upgrade", "version", "build", "latest", "new"},
            {"delete", "remove", "uninstall", "erase", "clear", "trash"},
            {"install", "download", "apk", "sideload", "upload", "installer", "setup"},
            {"pause", "suspend", "disable", "turnoff", "off", "temporarily"},
            {"setting", "menu", "option", "preference", "config", "configuration"},
            {"ad", "advert", "advertising", "advertisement", "popup", "banner", "sponsored"},
            {"filter", "filtering", "safe", "safesearch", "protection", "guard", "clean"},
            {"vpn", "dns", "proxy", "inspection", "certificate", "https", "ssl"},
            {"battery", "power", "charge", "charging"},
            {"reset", "factory", "wipe", "restore"},
            {"usb", "debugging", "developer", "adb", "cable"},
            {"account", "google", "login", "signin", "email", "gmail"},
            {"game", "gaming", "play"},
            {"social", "instagram", "tiktok", "facebook", "snapchat", "twitter", "reddit", "reels"},
            {"permission", "access", "grant", "right", "privilege"},
            {"notification", "alert", "notify", "warning", "alarm", "push"},
            {"restriction", "rule", "policy", "setting"},
            {"owner", "client", "customer", "parent", "user", "family", "person"},
            {"store", "playstore", "market", "shop", "shopping"},
            {"camera", "photo", "selfie"},
            {"word", "keyword", "swear", "curse", "bad", "language", "profanity"},
            {"home", "launcher", "kiosk", "homescreen"},
            {"admin", "administrator", "master", "recovery", "manager"},
            {"computer", "pc", "windows", "laptop", "desktop"},
            {"device", "phone", "tablet", "mobile"},
            {"crash", "broken", "stopping", "stopped", "freeze", "fake", "glitch", "fail", "kill", "forcestop"},
            {"focus", "school", "homework", "routine", "downtime", "study"},
            {"strict", "strictness", "sensitivity", "sensitive", "level", "strength", "aggressive"},
            {"shared", "together", "combined", "total", "bundle", "group"},
            {"weekday", "weekend", "sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "day"},
    };

    private static final Set<String> STOP = new HashSet<>(Arrays.asList("the", "a", "an", "to", "of", "on", "in", "for", "and", "or", "my", "i", "how", "do", "can", "is", "it", "me", "with", "from", "at", "by", "be", "this", "that", "where", "what", "want"));
    private static Map<String, Set<String>> syn;
    private static List<String> keys;

    private static synchronized Map<String, Set<String>> synonyms() {
        if (syn != null) return syn;
        Map<String, Set<String>> m = new HashMap<>();
        for (String[] g : GROUPS) {
            Set<String> set = new HashSet<>();
            for (String w : g) for (String x : words(w)) { set.add(x); set.add(stem(x)); }
            for (String x : set) {
                Set<String> cur = m.get(x);
                if (cur != null) cur.addAll(set);
                else m.put(x, new HashSet<>(set));
            }
        }
        syn = m;
        keys = new ArrayList<>(m.keySet());
        java.util.Collections.sort(keys); // the same order as the dashboard: the same word is picked
        return m;
    }

    static List<String> words(String s) {
        String t = Normalizer.normalize(s == null ? "" : s.toLowerCase(Locale.ROOT), Normalizer.Form.NFD)
                .replaceAll("[\\u0300-\\u036f]", "").replaceAll("['\\u2019\\-]", "");
        List<String> out = new ArrayList<>();
        for (String w : t.split("[^a-z0-9]+")) if (!w.isEmpty()) out.add(w);
        return out;
    }

    static String stem(String w) {
        if (w.length() > 4 && w.endsWith("ies")) w = w.substring(0, w.length() - 3) + "y";
        else if (w.length() > 3 && w.endsWith("s") && !w.endsWith("ss")) w = w.substring(0, w.length() - 1);
        if (w.length() > 5 && w.endsWith("ing")) w = w.substring(0, w.length() - 3);
        else if (w.length() > 4 && w.endsWith("ed")) w = w.substring(0, w.length() - 2);
        return w;
    }

    static int typos(String a, String b, int max) {
        if (Math.abs(a.length() - b.length()) > max) return max + 1;
        int[] prev2 = null;
        int[] prev = new int[b.length() + 1];
        for (int j = 0; j <= b.length(); j++) prev[j] = j;
        for (int i = 1; i <= a.length(); i++) {
            int[] cur = new int[b.length() + 1];
            cur[0] = i;
            int rowMin = i;
            for (int j = 1; j <= b.length(); j++) {
                int cost = a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1;
                int v = Math.min(Math.min(prev[j] + 1, cur[j - 1] + 1), prev[j - 1] + cost);
                if (prev2 != null && i > 1 && j > 1 && a.charAt(i - 1) == b.charAt(j - 2) && a.charAt(i - 2) == b.charAt(j - 1)) v = Math.min(v, prev2[j - 2] + 1);
                cur[j] = v;
                if (v < rowMin) rowMin = v;
            }
            if (rowMin > max) return max + 1;
            prev2 = prev;
            prev = cur;
        }
        return prev[b.length()];
    }

    static double wordScore(String q, String t) {
        if (q.equals(t)) return 1;
        String qs = stem(q), ts = stem(t);
        if (qs.equals(ts)) return 0.95;
        if (t.startsWith(q)) return q.length() >= 2 ? 0.9 : 0.6;
        double best = 0;
        if (q.length() >= 3 && t.contains(q)) best = 0.75;
        int allowed = q.length() <= 2 ? 0 : q.length() == 3 ? (t.length() == 4 && t.charAt(0) == q.charAt(0) ? 1 : 0) : q.length() <= 6 ? 1 : 2;
        if (allowed > 0 && best < 0.7) {
            if (typos(q, t, allowed) <= allowed) best = 0.7;
            else if (q.length() >= 4 && t.length() > q.length() && typos(q, t.substring(0, q.length()), 1) <= 1) best = Math.max(best, 0.62);
        }
        if (best < 0.8) {
            Set<String> g = synonyms().get(qs);
            if (g != null && (g.contains(ts) || g.contains(t))) best = 0.8;
        }
        return best;
    }

    /** 0..1: how well a search matches a text (0 = leave it out; 0.6 and up = show it). */
    static double score(String query, String text) {
        List<String> qw = words(query);
        List<String> kept = new ArrayList<>();
        for (String w : qw) if (!STOP.contains(w)) kept.add(w);
        if (!kept.isEmpty()) qw = kept;
        if (qw.isEmpty()) return 0;
        List<String> tw = words(text);
        if (tw.isEmpty()) return 0;
        Map<String, Set<String>> s = synonyms();
        double sum = 0;
        int missed = 0;
        for (String q : qw) {
            double best = 0;
            for (String t : tw) {
                best = Math.max(best, wordScore(q, t));
                if (best == 1) break;
            }
            if (best < 0.9 && q.length() >= 4 && !s.containsKey(stem(q))) {
                int allowed = q.length() <= 6 ? 1 : 2;
                String fixed = null;
                for (String k : keys) if (Math.abs(k.length() - q.length()) <= allowed && typos(q, k, allowed) <= allowed) { fixed = k; break; }
                if (fixed != null) for (String t : tw) best = Math.max(best, 0.9 * wordScore(fixed, t));
            }
            if (best < 0.6) missed++;
            else sum += best;
        }
        if (missed > qw.size() / 3) return 0;
        double score = sum / qw.size();
        return String.join(" ", tw).contains(String.join(" ", qw)) ? Math.min(1, score + 0.1) : score;
    }

    static boolean hit(String query, String text) {
        return query == null || query.trim().isEmpty() || score(query, text) >= 0.6;
    }
}
