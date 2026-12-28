package com.familymdm.agent.sitepolicy;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/**
 * Words that should not appear in the Settings search bar: accessibility, factory reset, developer
 * options and the like. English and Hebrew. Pure Java, checked on a computer (SettingsKeywordsCheck).
 */
public final class SettingsKeywords {
    private SettingsKeywords() {}

    private static final Set<String> DANGEROUS = new HashSet<>(Arrays.asList(
            "accessibility", "screen reader", "talkback", "full access to your device", "has full access",
            "clear lock", "app blocker", "force stop", "uninstall", "permissions", "disabled apps",
            "enable app", "enable this app", "privacy", "device admin", "special access", "usage access",
            "multiple users", "add user", "switch user", "factory reset", "erase all data", "developer",
            "usb debugging", "battery optimization", "not optimized",
            // Hebrew
            "\u05e0\u05d2\u05d9\u05e9\u05d5\u05ea", "\u05e7\u05d5\u05e8\u05d0 \u05de\u05e1\u05da",
            "\u05d2\u05d9\u05e9\u05d4 \u05de\u05dc\u05d0\u05d4 \u05dc\u05de\u05db\u05e9\u05d9\u05e8",
            "\u05de\u05d9\u05d3\u05e2 \u05e2\u05dc \u05d4\u05d0\u05e4\u05dc\u05d9\u05e7\u05e6\u05d9\u05d4",
            "\u05e2\u05e6\u05d9\u05e8\u05d4 \u05d1\u05db\u05d5\u05d7",
            "\u05d4\u05e1\u05e8\u05ea \u05d4\u05ea\u05e7\u05e0\u05d4",
            "\u05d4\u05e8\u05e9\u05d0\u05d5\u05ea", "\u05e4\u05e8\u05d8\u05d9\u05d5\u05ea",
            "\u05de\u05e0\u05d4\u05dc \u05de\u05db\u05e9\u05d9\u05e8",
            "\u05d2\u05d9\u05e9\u05d4 \u05de\u05d9\u05d5\u05d7\u05d3\u05ea",
            "\u05de\u05e9\u05ea\u05de\u05e9\u05d9\u05dd \u05de\u05e8\u05d5\u05d1\u05d9\u05dd",
            "\u05d0\u05d9\u05e4\u05d5\u05e1",
            "\u05d0\u05e4\u05e9\u05e8\u05d5\u05d9\u05d5\u05ea \u05dc\u05de\u05e4\u05ea\u05d7\u05d9\u05dd"
    ));

    private static final Set<String> HOTSPOT = new HashSet<>(Arrays.asList(
            "hotspot", "tethering",
            "\u05e0\u05e7\u05d5\u05d3\u05d4 \u05d7\u05de\u05d4",
            "\u05e9\u05d9\u05ea\u05d5\u05e3 \u05d0\u05d9\u05e0\u05d8\u05e8\u05e0\u05d8"
    ));

    /** True when the search text contains a word that would open a dangerous page. */
    public static boolean dangerous(String searchText, boolean hotspotBlocked) {
        if (searchText == null) return false;
        String s = searchText.toLowerCase(Locale.ROOT);
        for (String w : DANGEROUS) if (s.contains(w)) return true;
        if (hotspotBlocked) for (String w : HOTSPOT) if (s.contains(w)) return true;
        return false;
    }
}
