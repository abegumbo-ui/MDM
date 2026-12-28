package com.familymdm.agent.sitepolicy;

import java.util.Locale;

/**
 * Android says "Action not allowed" for every closed setting alike and does not tell which one it was. This finds out from what was pressed, the name
 * of the page in Android's Settings, and its title; and says whether it is one of the locks that keep LockGuard itself working (nothing to ask about).
 */
public final class ClosedSettings {
    private ClosedSettings() {}

    /** One closed setting: a short key, its name for the page, and whether it belongs to the protection. */
    public static final class What {
        public final String key, name;
        public final boolean core;

        What(String key, String name, boolean core) {
            this.key = key;
            this.name = name;
            this.core = core;
        }
    }

    public static final What OTHER = new What("other", "This setting", false);

    /** {key, name, "core" or "", words on the button or the title, part of the page's own name}. The first that fits counts. */
    private static final String[][] ALL = {
            {"vpn", "VPN", "core", "\\bvpns?\\b", "vpn"},
            {"network", "Network reset", "core", "reset (mobile )?network|reset (wi-?fi|bluetooth)", "resetnetwork"},
            {"reset", "Factory reset", "core", "factory (data )?reset|erase all data|delete all data", "masterclear|factoryreset"},
            {"dns", "Private DNS", "core", "private dns", "privatedns"},
            {"developer", "Developer options", "core", "developer options|usb debugging|wireless debugging|oem unlock|build number", "development"},
            {"clock", "Date and time", "core", "date (and|&) time|automatic (date|time)|time zone|^(set )?(date|time)$", "datetime|timezone"},
            {"users", "Adding users", "core", "add (a )?(user|guest)|multiple users|^users$|secure folder|private space|work profile", "usersettings|privatespace"},
            {"hotspot", "Hotspot", "", "hotspot|tethering", "tether|hotspot"},
            {"wifi", "Wi-Fi", "", "wi-?fi|add network", "wifi"},
            {"bluetooth", "Bluetooth", "", "bluetooth", "bluetooth"},
            {"mobile", "Mobile networks", "", "mobile (networks?|data)|data roaming|airplane mode|sim (manager|cards?)", "mobilenetwork|simsettings"},
            {"location", "Location", "", "^(use )?location", "location"},
            {"accounts", "Accounts", "", "accounts?\\b", "account"},
            {"lock", "Screen lock", "", "screen lock|fingerprints?|face recognition|biometrics|^(pin|password|pattern)$", "chooselock|fingerprint|biometric"},
            {"install", "Installing app files", "", "install unknown apps|unknown sources|allow from this source", "externalsources|unknownsources"},
            {"defaults", "Default apps", "", "default (apps?|browser)|browser app|phone app|sms app", "defaultapp"},
            {"apps", "Changing apps", "", "uninstall|force stop|clear (data|cache)|^disable$", "installedappdetails|appinfo"},
            {"screen", "Screen settings", "", "brightness|screen timeout|wallpaper|always on display", "display|screentimeout|wallpaper"},
            {"language", "Language", "", "languages?\\b", "locale|language"},
            {"sound", "Volume", "", "volume", "soundsettings|volume"},
    };

    /** pressed: the words of what was pressed a moment ago; page: the page's own name in Android; title: what is written above it. Any may be null. */
    public static What of(String pressed, String page, String title) {
        What w = words(pressed);
        if (w == null && page != null) {
            String p = page.toLowerCase(Locale.ROOT);
            p = p.substring(Math.max(p.lastIndexOf('.'), p.lastIndexOf('$')) + 1);
            for (String[] x : ALL) if (java.util.regex.Pattern.compile(x[4]).matcher(p).find()) return what(x);
        }
        if (w == null) w = words(title);
        return w == null ? OTHER : w;
    }

    private static What words(String s) {
        if (s == null) return null;
        String t = s.trim().toLowerCase(Locale.ROOT);
        if (t.isEmpty() || t.length() > 200) return null;
        for (String[] x : ALL) if (java.util.regex.Pattern.compile(x[3]).matcher(t).find()) return what(x);
        return null;
    }

    /** The one with this key, for the page that shows it. */
    public static What byKey(String key) {
        for (String[] x : ALL) if (x[0].equals(key)) return what(x);
        return OTHER;
    }

    private static What what(String[] x) {
        return new What(x[0], x[1], "core".equals(x[2]));
    }
}
