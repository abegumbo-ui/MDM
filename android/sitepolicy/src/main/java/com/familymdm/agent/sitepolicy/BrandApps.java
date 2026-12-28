package com.familymdm.agent.sitepolicy;

import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/**
 * Every phone brand's system apps by package name: calculator, camera, gallery, browser, file manager,
 * clock, calendar, contacts, dialer, messages, notes, weather, voice recorder, package installer.
 * When "block calculator" is on, every brand's calculator is blocked. Pure Java, checked on a
 * computer (BrandAppsCheck). Based on what Hamashgiach and Kosher Play hardcode for each brand.
 */
public final class BrandApps {
    private BrandApps() {}

    private static final String[][] ALL = {
            // {package, category, brand}
            {"com.sec.android.app.popupcalculator", "calculator", "samsung"},
            {"com.samsung.android.calculator", "calculator", "samsung"},
            {"com.miui.calculator", "calculator", "xiaomi"},
            {"com.huawei.calculator", "calculator", "huawei"},
            {"com.oneplus.calculator", "calculator", "oneplus"},
            {"com.google.android.calculator", "calculator", "google"},
            {"com.android.calculator2", "calculator", "stock"},

            {"com.sec.android.app.camera", "camera", "samsung"},
            {"com.miui.camera", "camera", "xiaomi"},
            {"com.huawei.camera", "camera", "huawei"},
            {"com.google.android.GoogleCamera", "camera", "google"},
            {"com.android.camera", "camera", "stock"},
            {"com.android.camera2", "camera", "stock"},

            {"com.sec.android.gallery3d", "gallery", "samsung"},
            {"com.samsung.android.gallery", "gallery", "samsung"},
            {"com.miui.gallery", "gallery", "xiaomi"},
            {"com.huawei.photos", "gallery", "huawei"},
            {"com.oneplus.gallery", "gallery", "oneplus"},
            {"com.oppo.gallery3d", "gallery", "oppo"},
            {"com.google.android.apps.photos", "gallery", "google"},
            {"com.android.gallery3d", "gallery", "stock"},

            {"com.samsung.android.app.files", "filemanager", "samsung"},
            {"com.sec.android.app.myfiles", "filemanager", "samsung"},
            {"com.mi.android.globalFileexplorer", "filemanager", "xiaomi"},
            {"com.huawei.filemanager", "filemanager", "huawei"},
            {"com.google.android.documentsui", "filemanager", "google"},
            {"com.android.documentsui", "filemanager", "stock"},

            {"com.sec.android.app.sbrowser", "browser", "samsung"},
            {"com.samsung.android.app.sbrowser", "browser", "samsung"},
            {"com.miui.browser", "browser", "xiaomi"},
            {"com.huawei.browser", "browser", "huawei"},
            {"com.coloros.browser", "browser", "oppo"},
            {"com.oppo.browser", "browser", "oppo"},

            {"com.sec.android.app.clockpackage", "clock", "samsung"},
            {"com.miui.clock", "clock", "xiaomi"},
            {"com.huawei.deskclock", "clock", "huawei"},
            {"com.google.android.deskclock", "clock", "google"},
            {"com.android.deskclock", "clock", "stock"},

            {"com.samsung.android.calendar", "calendar", "samsung"},
            {"com.samsung.android.app.calendarwidget", "calendar", "samsung"},
            {"com.miui.calendar", "calendar", "xiaomi"},
            {"com.google.android.calendar", "calendar", "google"},
            {"com.android.calendar", "calendar", "stock"},

            {"com.samsung.android.contacts", "contacts", "samsung"},
            {"com.miui.contacts", "contacts", "xiaomi"},
            {"com.huawei.contacts", "contacts", "huawei"},
            {"com.google.android.contacts", "contacts", "google"},
            {"com.android.contacts", "contacts", "stock"},

            {"com.samsung.android.dialer", "dialer", "samsung"},
            {"com.google.android.dialer", "dialer", "google"},
            {"com.android.dialer", "dialer", "stock"},

            {"com.samsung.android.messaging", "messages", "samsung"},
            {"com.miui.mms", "messages", "xiaomi"},
            {"com.google.android.apps.messaging", "messages", "google"},
            {"com.android.mms", "messages", "stock"},

            {"com.samsung.android.app.notes", "notes", "samsung"},
            {"com.miui.notes", "notes", "xiaomi"},

            {"com.sec.android.daemonapp", "weather", "samsung"},
            {"com.samsung.android.weather", "weather", "samsung"},
            {"com.miui.weather2", "weather", "xiaomi"},
            {"com.huawei.android.totemweather", "weather", "huawei"},

            {"com.samsung.android.app.voicenote", "voicerecorder", "samsung"},
            {"com.sec.android.app.voicenote", "voicerecorder", "samsung"},
            {"com.miui.voicerecorder", "voicerecorder", "xiaomi"},

            {"com.samsung.android.packageinstaller", "installer", "samsung"},
            {"com.miui.packageinstaller", "installer", "xiaomi"},
            {"com.oppo.packageinstaller", "installer", "oppo"},
            {"com.coloros.packageinstaller", "installer", "oppo"},
            {"com.vivo.packageinstaller", "installer", "vivo"},
            {"com.google.android.packageinstaller", "installer", "google"},
            {"com.android.packageinstaller", "installer", "stock"},
    };

    private static final Map<String, String[]> BY_PKG = new HashMap<>();
    private static final Map<String, Set<String>> BY_CATEGORY = new HashMap<>();
    static {
        for (String[] row : ALL) {
            BY_PKG.put(row[0], row);
            Set<String> cat = BY_CATEGORY.get(row[1]);
            if (cat == null) BY_CATEGORY.put(row[1], cat = new HashSet<>());
            cat.add(row[0]);
        }
    }

    public static String category(String pkg) {
        String[] r = BY_PKG.get(pkg);
        return r == null ? null : r[1];
    }

    public static Set<String> allInCategory(String category) {
        Set<String> s = BY_CATEGORY.get(category);
        return s == null ? Collections.<String>emptySet() : Collections.unmodifiableSet(s);
    }

    public static String brandOf(String pkg) {
        String[] r = BY_PKG.get(pkg);
        return r == null ? null : r[2];
    }

    public static Set<String> categories() {
        return Collections.unmodifiableSet(BY_CATEGORY.keySet());
    }
}
