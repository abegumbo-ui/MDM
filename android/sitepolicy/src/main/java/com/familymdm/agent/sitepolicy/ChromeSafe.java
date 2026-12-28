package com.familymdm.agent.sitepolicy;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Enforce SafeSearch on Google in Chrome and other browsers: if the URL bar shows a Google search
 * without safe=active, return the corrected URL. Pure Java, checked on a computer (ChromeSafeCheck).
 */
public final class ChromeSafe {
    private ChromeSafe() {}

    private static final Pattern GOOGLE_SEARCH = Pattern.compile("^https?://(?:www\\.)?google\\.[a-z.]+/search\\?", Pattern.CASE_INSENSITIVE);
    private static final Pattern SAFE_PARAM = Pattern.compile("[?&]safe=active(?:&|$)", Pattern.CASE_INSENSITIVE);
    private static final Pattern EXISTING_SAFE = Pattern.compile("([?&])safe=[^&]*", Pattern.CASE_INSENSITIVE);

    /** True when this URL is a Google search (any country domain). */
    public static boolean isGoogleSearch(String url) {
        return url != null && GOOGLE_SEARCH.matcher(url).find();
    }

    /** Returns the URL with safe=active, or null if already safe or not a Google search. */
    public static String enforceSafe(String url) {
        if (url == null || !isGoogleSearch(url)) return null;
        if (SAFE_PARAM.matcher(url).find()) return null;
        Matcher m = EXISTING_SAFE.matcher(url);
        if (m.find()) return m.replaceFirst(m.group(1) + "safe=active");
        return url + (url.contains("?") ? "&" : "?") + "safe=active";
    }
}
