package com.familymdm.agent.sitepolicy;

import java.util.Locale;

/**
 * Gboard's search and GIF/sticker panels: detected by the view IDs Gboard gives them. When either
 * is on the screen, pressing BACK closes it and returns to the letters. Pure Java, checked on a
 * computer (GboardBlockCheck).
 */
public final class GboardBlock {
    private GboardBlock() {}

    public static final String PACKAGE = "com.google.android.inputmethod.latin";

    private static final String BACK_TO_LETTERS = "com.google.android.inputmethod.latin:id/key_pos_back_to_prime";
    private static final String SEARCH_HEADER = "com.google.android.inputmethod.latin:id/key_pos_search_header_search";

    /** True when this view ID is a marker of Gboard's search or media panel being open. */
    public static boolean isSearchMarker(String viewId) {
        return BACK_TO_LETTERS.equals(viewId) || SEARCH_HEADER.equals(viewId);
    }

    /** True when this class name is Gboard's GIF, sticker or emoji panel. */
    public static boolean isMediaPanel(String className) {
        if (className == null) return false;
        String c = className.toLowerCase(Locale.ROOT);
        return c.contains("gif") || c.contains("sticker") || c.contains("emoji") || c.contains("mediapicker");
    }

    public static boolean isGboard(String pkg) {
        return PACKAGE.equals(pkg) || (pkg != null && pkg.startsWith(PACKAGE));
    }
}
