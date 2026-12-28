package com.familymdm.agent.sitepolicy;

import java.util.Locale;

/**
 * Some makers stop apps in the background on top of what Android does, unless the app is switched on in a list of their own ("Autostart"). Android has
 * no call for it. These are the pages with that list; one maker can have several, from different years. Samsung, Pixel and Motorola have none.
 */
public final class MakerPages {
    private MakerPages() {}

    private static final String[][] XIAOMI = {{"com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"}};
    private static final String[][] OPPO = {
            {"com.oplus.safecenter", "com.oplus.safecenter.permission.startup.StartupAppListActivity"},
            {"com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity"},
            {"com.coloros.safecenter", "com.coloros.safecenter.startupapp.StartupAppListActivity"},
            {"com.oppo.safe", "com.oppo.safe.permission.startup.StartupAppListActivity"},
            {"com.oneplus.security", "com.oneplus.security.chainlaunch.view.ChainLaunchAppListActivity"}};
    private static final String[][] VIVO = {
            {"com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity"},
            {"com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.BgStartUpManager"}};
    private static final String[][] HUAWEI = {
            {"com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity"},
            {"com.huawei.systemmanager", "com.huawei.systemmanager.appcontrol.activity.StartupAppControlActivity"},
            {"com.hihonor.systemmanager", "com.hihonor.systemmanager.startupmgr.ui.StartupNormalAppListActivity"}};
    private static final String[][] ASUS = {{"com.asus.mobilemanager", "com.asus.mobilemanager.autostart.AutoStartActivity"}};

    /** {app, page} of this maker's list, best first; empty when it has none. */
    public static String[][] of(String maker) {
        switch (maker == null ? "" : maker.trim().toLowerCase(Locale.ROOT)) {
            case "xiaomi": case "redmi": case "poco": return XIAOMI;
            case "oppo": case "realme": case "oneplus": return OPPO;
            case "vivo": case "iqoo": return VIVO;
            case "huawei": case "honor": return HUAWEI;
            case "asus": return ASUS;
            default: return new String[0][];
        }
    }
}