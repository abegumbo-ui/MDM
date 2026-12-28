package com.familymdm.agent.sitepolicy;

import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Play Store control: detect Install/Update buttons and prices on the screen. The caller decides
 * what to do (press BACK, cover the button). Pure Java, checked on a computer (StoreGuardCheck).
 *
 * Modes: "open" (no restriction), "noPaid" (block paid apps), "noInstall" (block all installs).
 */
public final class StoreGuard {
    private StoreGuard() {}

    public static final String STORE = "com.android.vending";

    private static final Pattern PRICE = Pattern.compile(
            "[$\\u20ac\\u00a3\\u20aa\\u00a5\\u20b9\\u20bd\\u20a9]\\s?\\d|\\d[\\d.,]*\\s?[$\\u20ac\\u00a3\\u20aa\\u00a5\\u20b9\\u20bd\\u20a9]");

    /** True when this text looks like a price. */
    public static boolean isPrice(String text) {
        return text != null && PRICE.matcher(text).find();
    }

    /** True when this button text is an install or update action. */
    public static boolean isInstallButton(String text) {
        if (text == null) return false;
        String t = text.trim().toLowerCase(Locale.ROOT);
        return t.equals("install") || t.equals("update") || t.equals("get") || t.equals("free")
                || t.startsWith("install ") || t.startsWith("update ");
    }

    /** True when this button should never be pressed (account, payment). */
    public static boolean isDangerous(String text) {
        if (text == null) return false;
        String t = text.trim().toLowerCase(Locale.ROOT);
        return t.contains("buy") || t.contains("purchase") || t.contains("subscribe") || t.contains("pay")
                || t.contains("sign in") || t.contains("add account");
    }

    /**
     * Should this button be blocked?
     * mode: "noPaid" or "noInstall".
     * Returns: null = allow, "paid" = blocked because it has a price, "install" = blocked because installs are off.
     */
    public static String verdict(String buttonText, String mode) {
        if (mode == null || "open".equals(mode) || buttonText == null) return null;
        if (isDangerous(buttonText)) return "paid";
        if (isPrice(buttonText)) return "paid";
        if ("noInstall".equals(mode) && isInstallButton(buttonText)) return "install";
        if ("noPaid".equals(mode) && isPrice(buttonText)) return "paid";
        return null;
    }
}
