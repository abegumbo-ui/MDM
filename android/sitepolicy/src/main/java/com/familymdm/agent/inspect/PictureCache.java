package com.familymdm.agent.inspect;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;

/**
 * A browser keeps the pictures it has seen, for months if the website says so. Without this, a stricter picture setting
 * would not touch what was seen before it (and a looser one would keep hiding).
 *
 * A checked picture goes out with a mark that says with which settings it was checked, and the browser is told to ask
 * before it shows its copy again. That question is answered here, on the phone: the same settings, so the copy is good
 * (nothing is downloaded or checked again), or other settings, so it is fetched and checked anew.
 */
final class PictureCache {
    private PictureCache() {}

    /** After this long the picture is fetched from the website again, whatever the mark says. */
    private static final long HOURS = 24;
    /** A picture that no filter looked at is kept by the browser for at most this many seconds. */
    static final long UNCHECKED_SECONDS = 3600;

    /** The mark (an ETag) of a picture checked with these settings now. */
    static String tag(String settings, long now) {
        return "\"lg-" + shorten(settings) + "-" + Long.toString(now / 3600000, 36) + "\"";
    }

    private static String shorten(String settings) {
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(settings.getBytes(StandardCharsets.UTF_8));
            StringBuilder b = new StringBuilder();
            for (int i = 0; i < 8; i++) b.append(String.format(Locale.ROOT, "%02x", d[i] & 0xFF));
            return b.toString();
        } catch (java.security.NoSuchAlgorithmException e) {
            return Integer.toHexString(settings.hashCode());
        }
    }

    /** Is the browser asking about a copy that came from here (whatever its settings were)? */
    static boolean ours(String ifNoneMatch) {
        return ifNoneMatch != null && ifNoneMatch.contains("\"lg-");
    }

    /** The mark in the browser's question that is still good, or null: checked with these same settings, less than a day ago. */
    static String good(String ifNoneMatch, String settings, long now) {
        if (settings == null || !ours(ifNoneMatch)) return null;
        String start = "\"lg-" + shorten(settings) + "-";
        for (String t : ifNoneMatch.split(",")) {
            t = t.trim();
            if (t.startsWith("W/")) t = t.substring(2);
            if (!t.startsWith(start) || !t.endsWith("\"")) continue;
            try {
                long age = now / 3600000 - Long.parseLong(t.substring(start.length(), t.length() - 1), 36);
                if (age >= 0 && age < HOURS) return t;
            } catch (NumberFormatException ignored) {
            }
        }
        return null;
    }

    /** The answer's headers for a picture that was checked with these settings. */
    static void checked(InspectProxy.Headers h, String settings, long now) {
        String was = h.get("Cache-Control");
        for (String n : new String[]{"ETag", "Last-Modified", "Expires", "Pragma", "Age", "Cache-Control"}) h.remove(n);
        if (was != null && was.toLowerCase(Locale.ROOT).contains("no-store")) {
            h.set("Cache-Control", "no-store"); // the website does not want it kept at all
            return;
        }
        h.set("Cache-Control", "private, no-cache");
        h.set("ETag", tag(settings, now));
    }

    /** The answer's headers for a picture that was not checked: kept for an hour at most, so that switching the filter on counts soon. */
    static void unchecked(InspectProxy.Headers h) {
        String was = h.get("Cache-Control");
        if (was == null) {
            if (h.get("Expires") == null) return;
            h.remove("Expires");
            h.set("Cache-Control", "private, max-age=" + UNCHECKED_SECONDS);
            return;
        }
        String c = was.toLowerCase(Locale.ROOT);
        if (c.contains("no-store") || c.contains("no-cache")) return;
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("(?<![a-z-])max-age\\s*=\\s*\"?(\\d{1,12})").matcher(c);
        boolean found = m.find();
        if (found && Long.parseLong(m.group(1)) <= UNCHECKED_SECONDS) return;
        h.remove("Expires");
        h.remove("Age");
        h.set("Cache-Control", "private, max-age=" + UNCHECKED_SECONDS);
    }
}
