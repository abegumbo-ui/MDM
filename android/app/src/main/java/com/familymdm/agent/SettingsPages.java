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

    /** Called for every window of Settings that opens. True when it was one to close. */
    static boolean closes(AccessibilityService s, AccessibilityEvent e) {
        if (EmergencyUnlock.isActive(s) || SelfSetup.released || !Agent.isOwner(s)) return false;
        if (reset == null) reset = words(s, "reset_app_preferences_title", "Reset app preferences?");
        boolean hit = false;
        for (CharSequence t : e.getText()) hit |= t != null && reset.equalsIgnoreCase(t.toString().trim());
        if (!hit) {
            AccessibilityNodeInfo root = s.getRootInActiveWindow();
            if (root != null && SETTINGS.contentEquals(root.getPackageName() == null ? "" : root.getPackageName()))
                for (AccessibilityNodeInfo n : root.findAccessibilityNodeInfosByText(reset)) hit |= n.getText() != null && reset.equalsIgnoreCase(n.getText().toString().trim());
        }
        if (!hit) return false;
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
