package com.familymdm.agent.sitepolicy;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Tells from a page's own words whether it is an adult page, for sites that no list knows yet. A small table of weights, learned from millions of ordinary
 * web pages in many languages (tools/page-judge/train.py), says how much each word and each pair of words speaks for it; that takes a few
 * thousandths of a second and nothing leaves the phone.
 *
 * Only words count here, never a picture. Pure Java, so it can be checked on a computer. See PageJudgeCheck.
 */
public final class PageJudge {
    private PageJudge() {}

    /** From this much certainty a page is taken for an adult one. */
    public static final float SURE = 0.94f;
    /** From this much it may be one: two different pages of the same site that say so are enough. */
    public static final float LIKELY = 0.75f;
    /** Too few words to say anything. */
    private static final int FEWEST = 6;
    private static final int MOST = 600, MOST_TITLE = 30, READ = 600_000;

    private static byte[] weights;
    private static float bias, scale;
    private static boolean tried;

    private static synchronized boolean load() {
        if (tried) return weights != null;
        tried = true;
        try (InputStream in = PageJudge.class.getResourceAsStream("page-judge.bin")) {
            if (in == null) return false;
            ByteArrayOutputStream all = new ByteArrayOutputStream();
            byte[] b = new byte[16384];
            for (int n; (n = in.read(b)) > 0; ) all.write(b, 0, n);
            ByteBuffer f = ByteBuffer.wrap(all.toByteArray());
            if (f.getInt() != 0x4d44504a || f.get() != 1) return false; // "MDPJ", version 1
            int slots = 1 << f.get();
            bias = f.getFloat();
            scale = f.getFloat();
            if (f.remaining() != slots) return false;
            byte[] w = new byte[slots];
            f.get(w);
            weights = w;
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    // ---------- a page ----------

    /** What a page says: its title, and its words from the top. */
    public static final class Page {
        public String title = "";
        public String text = "";
        /** The site labels itself as for adults (a label made for filters: RTA, or "rating: adult"). */
        public boolean labelled;
    }

    public static boolean adult(String html) {
        Page p = read(html);
        return p.labelled || certain(p.title, p.text) >= SURE;
    }

    /** How certain it is that this is an adult page, 0 to 1. 0 when it says too little. */
    public static float certain(String title, String text) {
        if (!load()) return 0;
        int[] s = slots(title, text);
        if (s == null) return 0;
        long sum = 0;
        for (int i : s) sum += weights[i];
        double z = bias + scale * sum / Math.sqrt(s.length);
        return (float) (1 / (1 + Math.exp(-z)));
    }

    // ---------- words -> places in the table (the same as features() in train.py) ----------

    /** The different places of this page's words, or null when there are too few words. */
    static int[] slots(String title, String text) {
        List<String> t = words(title, MOST_TITLE), all = new ArrayList<>(t);
        if (t.size() < MOST) all.addAll(words(text, MOST));
        if (all.size() > MOST) all = all.subList(0, MOST);
        if (all.size() < FEWEST) return null;
        java.util.HashSet<Integer> s = new java.util.HashSet<>(4 * all.size());
        for (String w : t) s.add(slot("t|" + w));
        String before = null;
        for (String w : all) {
            s.add(slot(w));
            if (before != null) s.add(slot(before + " " + w));
            before = w;
        }
        int[] out = new int[s.size()];
        int n = 0;
        for (int i : s) out[n++] = i;
        return out;
    }

    private static int slot(String s) {
        int h = 0x811C9DC5;
        for (byte b : s.getBytes(StandardCharsets.UTF_8)) h = (h ^ (b & 0xff)) * 0x01000193;
        return (h ^ (h >>> 15)) & 0x3ffff;
    }

    private static boolean part(int c) {
        if (Character.isLetter(c) || Character.isDigit(c)) return true;
        int k = Character.getType(c);
        return k == Character.NON_SPACING_MARK || k == Character.COMBINING_SPACING_MARK || k == Character.ENCLOSING_MARK;
    }

    /** Writing without spaces between the words: cut into pairs of letters. */
    private static boolean joined(int o) {
        return o >= 0x0E00 && o <= 0x0EFF || o >= 0x1780 && o <= 0x17FF || o >= 0x1000 && o <= 0x109F || o >= 0x3040 && o <= 0x30FF || o >= 0x3400 && o <= 0x9FFF || o >= 0xF900 && o <= 0xFAFF;
    }

    static List<String> words(String text, int most) {
        List<String> out = new ArrayList<>();
        String s = text.toLowerCase(Locale.ROOT);
        int from = -1, n = s.length();
        for (int i = 0; i <= n; ) {
            int c = i < n ? s.codePointAt(i) : ' ';
            if (part(c)) {
                if (from < 0) from = i;
            } else if (from >= 0) {
                word(s.substring(from, i), out);
                from = -1;
                if (out.size() >= most) break;
            }
            i += i < n ? Character.charCount(c) : 1;
        }
        return out.size() > most ? new ArrayList<>(out.subList(0, most)) : out;
    }

    private static void word(String w, List<String> out) {
        int[] c = w.codePoints().toArray();
        boolean pairs = false, number = true;
        for (int o : c) {
            pairs |= joined(o);
            number &= Character.isDigit(o);
        }
        if (pairs) {
            if (c.length == 1) out.add(w);
            for (int i = 0; i < Math.min(c.length - 1, 200); i++) out.add(new String(c, i, 2));
        } else if (!number || w.equals("18")) out.add(c.length > 24 ? new String(c, 0, 24) : w);
    }

    // ---------- html -> words ----------

    private static final String[] SILENT = {"script", "style", "svg", "template", "noscript", "textarea", "select"};

    /** The title, the description and the words of a page, without its code. */
    public static Page read(String html) {
        Page p = new Page();
        if (html == null) return p;
        int end = Math.min(html.length(), READ);
        StringBuilder text = new StringBuilder(8192), about = new StringBuilder();
        if (html.contains("RTA-5042-1996-1400-1577-RTA")) p.labelled = true;
        int i = 0;
        while (i < end && text.length() < 24000) {
            int lt = html.indexOf('<', i);
            if (lt < 0 || lt >= end) lt = end;
            if (lt > i) plain(html, i, lt, text);
            if (lt >= end) break;
            if (html.startsWith("<!--", lt)) {
                int e = html.indexOf("-->", lt + 4);
                i = e < 0 ? end : e + 3;
                continue;
            }
            int gt = close(html, lt, end);
            String name = name(html, lt + 1, gt);
            if (name.equals("title") && p.title.isEmpty()) {
                int e = find(html, "</title", gt, end);
                StringBuilder t = new StringBuilder();
                plain(html, Math.min(gt + 1, e), e, t);
                p.title = t.toString().trim();
                i = e;
                continue;
            }
            if (name.equals("meta") && about.length() < 2000) {
                String tag = html.substring(lt, Math.min(gt, lt + 3000)), n = attr(tag, "name"), prop = attr(tag, "property");
                String what = (n.isEmpty() ? prop : n).toLowerCase(Locale.ROOT), said = attr(tag, "content");
                if (what.equals("description") || what.equals("keywords") || what.equals("og:title") && p.title.isEmpty()) plain(said, 0, said.length(), about);
                if (what.equals("rating") && said.trim().equalsIgnoreCase("adult")) p.labelled = true;
            }
            boolean silent = false;
            for (String s : SILENT) {
                if (!name.equals(s) || html.charAt(Math.max(lt, gt - 1)) == '/') continue;
                int e = find(html, "</" + s, gt, end);
                i = e >= end ? end : close(html, e, end) + 1;
                silent = true;
                break;
            }
            if (silent) continue;
            if (name.equals("img") && text.length() < 20000) {
                String alt = attr(html.substring(lt, Math.min(gt, lt + 2000)), "alt");
                if (alt.length() > 3) plain(alt, 0, Math.min(alt.length(), 200), text);
            }
            text.append(' ');
            i = gt + 1;
        }
        p.text = about + " " + text;
        return p;
    }

    /** Where this tag ends (a ">" inside quotes does not end it). */
    private static int close(String s, int lt, int end) {
        char q = 0;
        for (int i = lt + 1; i < end; i++) {
            char c = s.charAt(i);
            if (q != 0) {
                if (c == q) q = 0;
                else if (i - lt > 20000) return s.indexOf('>', lt) < 0 ? end - 1 : s.indexOf('>', lt); // a quote that was never closed
            } else if ((c == '"' || c == '\'') && s.charAt(i - 1) == '=') q = c;
            else if (c == '>') return i;
        }
        return end - 1;
    }

    private static String name(String s, int from, int to) {
        int i = from;
        while (i < to && i - from < 12 && Character.isLetterOrDigit(s.charAt(i))) i++;
        return s.substring(from, Math.max(from, i)).toLowerCase(Locale.ROOT);
    }

    private static int find(String s, String what, int from, int end) {
        for (int i = s.indexOf('<', from); i >= 0 && i < end; i = s.indexOf('<', i + 1)) if (s.regionMatches(true, i, what, 0, what.length())) return i;
        return end;
    }

    private static String attr(String tag, String name) {
        for (int i = 0; (i = tag.toLowerCase(Locale.ROOT).indexOf(name + "=", i)) >= 0; i += name.length()) {
            if (i > 0 && !Character.isWhitespace(tag.charAt(i - 1))) continue;
            int from = i + name.length() + 1;
            if (from >= tag.length()) return "";
            char q = tag.charAt(from);
            if (q == '"' || q == '\'') {
                int to = tag.indexOf(q, from + 1);
                return tag.substring(from + 1, to < 0 ? tag.length() : to);
            }
            int to = from;
            while (to < tag.length() && !Character.isWhitespace(tag.charAt(to)) && tag.charAt(to) != '>') to++;
            return tag.substring(from, to);
        }
        return "";
    }

    /** The text as it is read: "&amp;amp;" is "&". */
    private static void plain(String s, int from, int to, StringBuilder out) {
        for (int i = from; i < to; i++) {
            char c = s.charAt(i);
            if (c != '&') {
                out.append(c);
                continue;
            }
            int semi = s.indexOf(';', i);
            if (semi < 0 || semi - i > 10 || semi >= to) {
                out.append(' ');
                continue;
            }
            String e = s.substring(i + 1, semi);
            i = semi;
            try {
                if (e.startsWith("#x") || e.startsWith("#X")) out.appendCodePoint(Integer.parseInt(e.substring(2), 16));
                else if (e.startsWith("#")) out.appendCodePoint(Integer.parseInt(e.substring(1)));
                else out.append(named(e));
            } catch (IllegalArgumentException odd) {
                out.append(' ');
            }
        }
        out.append(' ');
    }

    /** Letters with something on them are written like "&eacute;": the letter is enough to know the word by in most of them. */
    private static String named(String e) {
        switch (e) {
            case "amp": return "&";
            case "szlig": return "ß";
            case "auml": return "ä";
            case "ouml": return "ö";
            case "uuml": return "ü";
            case "Auml": return "Ä";
            case "Ouml": return "Ö";
            case "Uuml": return "Ü";
            case "eacute": return "é";
            case "egrave": return "è";
            case "agrave": return "à";
            case "aacute": return "á";
            case "iacute": return "í";
            case "oacute": return "ó";
            case "uacute": return "ú";
            case "ntilde": return "ñ";
            case "ccedil": return "ç";
            case "atilde": return "ã";
            case "otilde": return "õ";
            case "rsquo": case "lsquo": case "apos": return "'";
            default: return " ";
        }
    }
}
