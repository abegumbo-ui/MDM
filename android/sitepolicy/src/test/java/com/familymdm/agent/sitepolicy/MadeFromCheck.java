package com.familymdm.agent.sitepolicy;

import java.util.Arrays;

/** Plain checks for MadeFrom. Run on a computer like ProxyRouteCheck. */
public class MadeFromCheck {
    static int failures = 0;

    static void check(String want, String... screens) {
        String got = MadeFrom.of(Arrays.asList(screens));
        boolean ok = want.equals(got);
        if (!ok) failures++;
        System.out.println((ok ? "ok:   " : "FAIL: ") + want + (ok ? "" : " but got " + got));
    }

    public static void main(String[] args) {
        check("com.instagram.android", "com.instagram.mainactivity.InstagramMainActivity", "com.instagram.android.activity.MainTabActivity", "com.instagram.android.activity.UrlHandlerActivity",
                "com.instagram.modal.ModalActivity", "com.google.android.gms.common.api.GoogleApiActivity", "com.facebook.FacebookActivity");
        check("com.ss.android", "com.ss.android.ugc.aweme.splash.SplashActivity", "com.ss.android.ugc.aweme.main.MainActivity", "com.zhiliaoapp.musically.Entry");
        check("com.my.game", "com.my.game.Main", "com.facebook.ads.AudienceNetworkActivity", "com.facebook.ads.Other", "com.facebook.ads.Third", "com.google.android.gms.ads.AdActivity");
        check("", "com.google.android.gms.ads.AdActivity", "androidx.core.app.Some");
        check("");
        check("com.pinterest.Main", "com.pinterest.Main");
        check("", "Main", "a.b");
        if (failures > 0) throw new AssertionError(failures + " failed");
    }
}
