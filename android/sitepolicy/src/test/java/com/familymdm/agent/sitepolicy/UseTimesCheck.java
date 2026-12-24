package com.familymdm.agent.sitepolicy;

import java.util.List;
import java.util.Map;

/** When an app was used. Run by CI and by hand: java -cp ... UseTimesCheck */
public final class UseTimesCheck {
    private static void check(boolean ok, String what) {
        if (!ok) throw new AssertionError("FAILED: " + what);
        System.out.println("ok:   " + what);
    }

    public static void main(String[] args) {
        long m = 60_000L;
        int f = ScreenTimeRules.FOREGROUND, b = ScreenTimeRules.BACKGROUND, off = ScreenTimeRules.SCREEN_OFF;
        // chrome 10..20, waze 20..21, chrome 21..40 (screen off), chrome 100..125, still open since 128 at 130.
        long[] t = {10 * m, 12 * m, 20 * m, 20 * m, 21 * m, 40 * m, 100 * m, 125 * m, 128 * m};
        String[] p = {"chrome", "chrome", "chrome", "waze", "chrome", "android", "chrome", "chrome", "chrome"};
        int[] y = {f, f, b, f, f, off, f, b, f};
        List<long[]> parts = UseTimes.parts(t, p, y, "chrome", 130 * m, true);
        check(parts.size() == 4, "each time it was in front: " + parts.size());
        for (String pkg : new String[]{"chrome", "waze"}) {
            Map<String, Long> all = ScreenTimeRules.tally(t, p, y, 130 * m, true);
            check(UseTimes.sum(UseTimes.parts(t, p, y, pkg, 130 * m, true)) == all.get(pkg), pkg + " adds up to the day's total: " + all.get(pkg) / m);
        }
        List<long[]> one = UseTimes.together(parts, 2 * m);
        check(one.size() == 3 && one.get(0)[0] == 10 * m && one.get(0)[1] == 40 * m && one.get(0)[2] == 29 * m, "a short look at another app is no new time");
        long[] hours = new long[25];
        for (int h = 0; h < 25; h++) hours[h] = h * 60 * m;
        int[] by = UseTimes.byHour(parts, hours);
        check(by[0] == 29 && by[1] == 20 && by[2] == 7 && by[3] == 0, "by the hour: " + by[0] + " " + by[1] + " " + by[2]);
        check(UseTimes.parts(t, p, y, "chrome", 130 * m, false).size() == 3, "not counted on while the screen is off");
        check(UseTimes.parts(new long[0], new String[0], new int[0], "chrome", m, true).isEmpty(), "nothing at all");
        System.out.println("UseTimesCheck OK");
    }
}
