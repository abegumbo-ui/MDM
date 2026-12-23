package com.familymdm.agent;

import android.accessibilityservice.AccessibilityService;
import android.content.Context;
import android.content.res.Resources;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;

/**
 * Boxes of Android's own Settings that would undo part of what LockGuard set. "Reset app preferences" (Settings, Apps, the three dots) takes back
 * every special access, usage access too, so no time would be counted until LockGuard has it again: that box is closed as it opens.
 */
final class SettingsPages {
    private SettingsPages() {}

    private static final String SETTINGS = "com.android.settings";
    private static String reset;

    private static final android.os.Handler main = new android.os.Handler(android.os.Looper.getMainLooper());
    private static long closedAt;

    /** Called for every window of Settings that opens. True when it was one to close. */
    static boolean closes(AccessibilityService s, AccessibilityEvent e) {
        if (EmergencyUnlock.isActive(s) || SelfSetup.released || !Agent.isOwner(s)) return false;
        if (reset == null) reset = words(s, "reset_app_preferences_title", "Reset app preferences?");
        for (CharSequence t : e.getText()) if (t != null && reset.equalsIgnoreCase(t.toString().trim())) return close(s);
        if (shows(s)) return close(s);
        // On newer phones the box is on the screen a moment before its words can be read.
        for (long wait : new long[]{150, 450, 1100}) main.postDelayed(() -> { if (shows(s)) close(s); }, wait);
        return false;
    }

    /** Is that box on the screen? */
    private static boolean shows(AccessibilityService s) {
        try {
            AccessibilityNodeInfo root = s.getRootInActiveWindow(); // the box itself: it is what can be pressed now
            if (root == null || root.getPackageName() == null || !SETTINGS.contentEquals(root.getPackageName())) return false;
            if (has(root, new int[]{250})) return true;
        } catch (Exception ignored) {
        }
        return false;
    }

    /** Read one by one: the newer pages of Settings do not answer a search for a text. left: how many more to read at most. */
    private static boolean has(AccessibilityNodeInfo n, int[] left) {
        if (n == null || left[0]-- <= 0) return false;
        if (n.getText() != null && reset.equalsIgnoreCase(n.getText().toString().trim())) return true;
        for (int i = 0; i < n.getChildCount(); i++) if (has(n.getChild(i), left)) return true;
        return false;
    }

    private static boolean close(AccessibilityService s) {
        if (System.currentTimeMillis() - closedAt < 700) return true;
        closedAt = System.currentTimeMillis();
        s.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK);
        Agent.addEvent(s, "restriction", "Tried to reset all app preferences in Settings: closed");
        return true;
    }

    /** A text of Settings in the phone's own language. */
    private static String words(Context c, String name, String fallback) {
        try {
            Resources r = c.getPackageManager().getResourcesForApplication(SETTINGS);
            int id = r.getIdentifier(name, "string", SETTINGS);
            return id == 0 ? fallback : r.getString(id);
        } catch (Exception e) {
            return fallback;
        }
    }

    /** Is Android's "Advanced Protection" on (Android 16 and newer)? From Android 17 on it keeps some apps from using Accessibility. For the dashboard's health check. */
    static boolean advancedProtection(Context c) {
        if (android.os.Build.VERSION.SDK_INT < 36) return false;
        try {
            Object m = c.getSystemService("advanced_protection");
            return m != null && (boolean) Class.forName("android.security.advancedprotection.AdvancedProtectionManager").getMethod("isAdvancedProtectionEnabled").invoke(m);
        } catch (Throwable e) {
            return false;
        }
    }
}
