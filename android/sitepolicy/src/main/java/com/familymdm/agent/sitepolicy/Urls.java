package com.familymdm.agent.sitepolicy;

import java.net.URI;
import java.net.URISyntaxException;

/**
 * An address taken apart the way a browser does it. Java refuses a whole address for one character it finds odd (a backslash, |, ^, or a % on its own), while
 * the browser opens it all the same: a rule that asked Java then saw no address at all, and let the page through.
 */
public final class Urls {
    private Urls() {}

    /** Reads an address, with or without "https://" in front. */
    public static URI uri(String url) throws URISyntaxException {
        String u = url.trim();
        if (!u.contains("://")) u = "https://" + u;
        StringBuilder b = new StringBuilder(u.length() + 16);
        int host = u.indexOf("://") + 3;
        boolean path = false, query = false, fragment = false;
        for (int i = 0; i < u.length(); i++) {
            char c = u.charAt(i);
            if (i >= host && !query && !fragment) {
                if (c == '\\') c = '/'; // so does a browser, before the question mark
                if (c == '/') path = true;
                if (c == '?') query = true;
            }
            if (c == '#') {
                if (fragment) { b.append("%23"); continue; }
                fragment = true;
            }
            if (c == '%' && !(i + 2 < u.length() && Character.digit(u.charAt(i + 1), 16) >= 0 && Character.digit(u.charAt(i + 2), 16) >= 0)) b.append("%25");
            else if (c <= ' ' || c == 127 || "\"<>\\^`{|}".indexOf(c) >= 0 || (c == '[' || c == ']') && (path || query || fragment)) b.append(String.format("%%%02X", (int) c));
            else b.append(c);
        }
        return new URI(b.toString());
    }
}
