package com.familymdm.agent.sitepolicy;

import java.util.List;
import java.util.regex.Pattern;

/**
 * Is what a home screen says about something that was tapped the icon of this app? Each maker's home screen says it a little differently: the name
 * alone, "Predicted app: YouTube" (Pixel), "YouTube has 2 notifications". A folder says that it is a folder, and is never taken for the app in it.
 */
public final class IconWords {
    private IconWords() {}

    private static final Pattern BEFORE = Pattern.compile("(?i)^(predicted|suggested) app:\\s*");
    private static final Pattern AFTER = Pattern.compile("(?i)^[\\s,]*(has\\s+)?\\d+\\+?\\s+((new|unread|active)\\s+)*notifications?\\.?$");

    /** texts: what is written on it; said: what the home screen tells a screen reader (may be null). At least one of the two has to be there. */
    public static boolean is(String label, List<String> texts, String said) {
        if (label == null || label.isEmpty() || texts.isEmpty() && said == null) return false;
        for (String t : texts) if (!label.equals(t)) return false;
        if (said == null || label.equals(said)) return true;
        String s = BEFORE.matcher(said).replaceFirst("");
        return s.startsWith(label) && (s.length() == label.length() || AFTER.matcher(s.substring(label.length())).matches());
    }
}