package com.familymdm.agent.sitepolicy;

/** Run with: java com.familymdm.agent.sitepolicy.ClosedSettingsCheck */
public final class ClosedSettingsCheck {
    private static int bad;

    private static void is(String pressed, String page, String title, String key, boolean core) {
        ClosedSettings.What w = ClosedSettings.of(pressed, page, title);
        if (w.key.equals(key) && w.core == core && ClosedSettings.byKey(w.key).name.equals(w.name)) return;
        bad++;
        System.out.println("FAIL " + pressed + " / " + page + " / " + title + ": " + w.key + " " + w.core + ", expected " + key + " " + core);
    }

    public static void main(String[] a) {
        String sub = "com.android.settings.SubSettings", s = "com.android.settings.Settings$";
        // The locks that keep LockGuard working.
        is("VPN Set up and manage Virtual Private Networks", sub, "More connection settings", "vpn", true);
        is(null, s + "VpnSettingsActivity", null, "vpn", true);
        is(null, sub, "VPN", "vpn", true);
        is("Factory data reset", sub, "Reset", "reset", true);
        is("Reset network settings", sub, "Reset", "network", true);
        is("Reset mobile network settings", sub, "Reset", "network", true);
        is("Private DNS", sub, "More connection settings", "dns", true);
        is("Build number", sub, "Software information", "developer", true);
        is(null, s + "DateTimeSettingsActivity", null, "clock", true);
        is("Automatic time zone", sub, "Date and time", "clock", true);
        is("Add user or profile", sub, "Users", "users", true);
        // What can be asked for.
        is("Wi-Fi", s + "ConnectionsSettingsActivity", "Connections", "wifi", false);
        is("Mobile Hotspot and Tethering", sub, "Connections", "hotspot", false);
        is("Bluetooth", sub, "Connections", "bluetooth", false);
        is("Add account", sub, "Manage accounts", "accounts", false);
        is("Uninstall", s + "InstalledAppDetailsActivity", "App info", "apps", false);
        is("Brightness", sub, "Display", "screen", false);
        // Not known: nothing is claimed about it.
        is(null, null, null, "other", false);
        is("", sub, "", "other", false);
        is("Something else", sub, "Lab", "other", false);
        if (bad > 0) throw new AssertionError(bad + " failed");
        System.out.println("ClosedSettings OK");
    }
}
