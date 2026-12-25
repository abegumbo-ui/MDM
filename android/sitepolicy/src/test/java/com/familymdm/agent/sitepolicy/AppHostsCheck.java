package com.familymdm.agent.sitepolicy;

import java.io.ByteArrayInputStream;
import java.util.Set;

public final class AppHostsCheck {
    private static int failed;

    private static void check(boolean ok, String what) {
        System.out.println((ok ? "ok:   " : "FAIL: ") + what);
        if (!ok) failed++;
    }

    private static Set<String> in(String s) throws Exception {
        Set<String> out = AppHosts.names();
        AppHosts.collect(new ByteArrayInputStream(s.getBytes("ISO-8859-1")), out, 5000);
        return out;
    }

    public static void main(String[] a) throws Exception {
        Set<String> s = in("\u0001\u0012https://www.Bread-Shop.com/api/v1\u0000xx\u0000cdn.bread-shop.com\u0000com.bread.shop\u0000java.lang.String\u0000schemas.android.com/apk/res\u0000a.b\u0000img.video.tube");
        check(s.contains("bread-shop.com") && s.contains("cdn.bread-shop.com") && s.contains("img.video.tube"), "website names are found, without www: " + s);
        check(s.size() == 3, "an app's own name, a class and Android's own names are not websites: " + s);
        StringBuilder big = new StringBuilder();
        for (int i = 0; i < 70000; i++) big.append('x');
        check(in(big + "\u0000far-behind.com").contains("far-behind.com"), "also far into a file");
        check(AppHosts.madeFor(3, 6) && AppHosts.madeFor(1, 3) && AppHosts.madeFor(12, 120), "an app made for them");
        check(!AppHosts.madeFor(1, 60) && !AppHosts.madeFor(3, 200) && !AppHosts.madeFor(0, 4), "an app where one turns up");
        check(!AppHosts.madeFor(900, 1000), "somebody's block list");
        if (failed > 0) {
            System.out.println(failed + " failed");
            System.exit(1);
        }
        System.out.println("ALL OK");
    }
}
