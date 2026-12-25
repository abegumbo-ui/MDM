package com.familymdm.agent.sitepolicy;

import java.io.IOException;
import java.io.InputStream;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/** The website names written inside an app's files: an app made for one kind of site has them in it. */
public final class AppHosts {
    private AppHosts() {}

    private static final Pattern HOST = Pattern.compile("(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.){1,5}(?:com|net|org|tv|xxx|porn|sex|adult|cam|cams|live|video|tube|club|fun|top|site|online|pro|vip|one|me|to|cc|co|io|app|ru|eu|de|fr|it|nl|es|pl|cz|jp|uk|br|in|su|ws|is|link|info|biz|mobi|love|red|pink|sexy|webcam)");
    /** In nearly every app, and saying nothing about it. */
    private static final Pattern EVERYWHERE = Pattern.compile("(?:.*\\.)?(?:android|google|googleapis|gstatic|googlesyndication|googleadservices|google-analytics|googletagmanager|doubleclick|firebaseio|firebase|crashlytics|app-measurement|w3|apache|xml|xmlpull|github|kotlinlang|jetbrains|squareup|facebook|fbcdn|adobe|example|schema|mozilla|unity3d|applovin|appsflyer|adjust|sentry|bugsnag|amazonaws|cloudfront|cloudflare|json-schema|openssl|ietf|iana|sun|oracle|java|javax|slf4j|reactjs|reactnative|flutter|dart|expo)\\.[a-z.]+");

    /** Adds the names found in this stream; at most so many in all. */
    public static void collect(InputStream in, Set<String> out, int most) throws IOException {
        byte[] buf = new byte[65536];
        StringBuilder word = new StringBuilder(128);
        boolean dot = false;
        for (int n; (n = in.read(buf)) > 0; ) {
            for (int i = 0; i < n; i++) {
                int b = buf[i];
                boolean part = b >= 'a' && b <= 'z' || b >= '0' && b <= '9' || b == '-' || b == '.' || b >= 'A' && b <= 'Z';
                if (part && word.length() < 120) {
                    word.append((char) b);
                    if (b == '.') dot = true;
                    continue;
                }
                if (dot && word.length() > 4) add(word, out);
                if (out.size() >= most) return;
                word.setLength(0);
                dot = false;
            }
        }
        if (dot && word.length() > 4) add(word, out);
    }

    private static void add(StringBuilder word, Set<String> out) {
        String h = word.toString().toLowerCase(Locale.ROOT);
        while (h.startsWith(".") || h.startsWith("-")) h = h.substring(1);
        while (h.endsWith(".") || h.endsWith("-")) h = h.substring(0, h.length() - 1);
        if (h.startsWith("www.")) h = h.substring(4);
        if (h.length() < 5 || !HOST.matcher(h).matches() || EVERYWHERE.matcher(h).matches()) return;
        // com.example.app is an app's own name, not a website
        if (h.matches("(?:com|org|net|io|de|me|app|co|tv)\\..*")) return;
        out.add(h);
    }

    /**
     * Is this an app for such sites? some: how many of its names are of that kind; all: how many there are. Many hundreds are a list of what somebody blocks
     * (an ad blocker, another filter), and one among many is an app where such links turn up.
     */
    public static boolean madeFor(int some, int all) {
        return some > 0 && some <= 250 && (some * 100 >= all * 15 || some >= 5 && some * 100 >= all * 5);
    }

    public static Set<String> names() {
        return new LinkedHashSet<>();
    }
}
