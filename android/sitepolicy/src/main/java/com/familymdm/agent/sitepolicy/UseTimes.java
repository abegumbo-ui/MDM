package com.familymdm.agent.sitepolicy;

import java.util.ArrayList;
import java.util.List;

/**
 * When one app was on the screen: from when to when, and how much of each hour. It follows the same events in the same way as
 * ScreenTimeRules.tally, so the times add up to the app's total of the day.
 */
public final class UseTimes {
    private UseTimes() {}

    /** Each time this app was in front, {from, to, milliseconds}, the oldest first. */
    public static List<long[]> parts(long[] times, String[] pkgs, int[] types, String pkg, long now, boolean screenOnNow) {
        List<long[]> out = new ArrayList<>();
        long start = -1;
        for (int i = 0; i < times.length; i++) {
            int t = types[i];
            boolean me = pkg.equals(pkgs[i]);
            if (t == ScreenTimeRules.FOREGROUND && me) {
                if (start < 0) start = times[i];
            } else if (start >= 0 && (t == ScreenTimeRules.FOREGROUND || t == ScreenTimeRules.BACKGROUND && me
                    || t == ScreenTimeRules.SCREEN_OFF || t == ScreenTimeRules.KEYGUARD_SHOWN || t == ScreenTimeRules.SHUTDOWN)) {
                if (times[i] > start) out.add(new long[]{start, times[i], times[i] - start});
                start = -1;
            }
        }
        if (start >= 0 && screenOnNow && now > start) out.add(new long[]{start, now, now - start});
        return out;
    }

    /** Times with a short break between them (a look at another app) as one; the milliseconds stay the real ones. */
    public static List<long[]> together(List<long[]> parts, long gap) {
        List<long[]> out = new ArrayList<>();
        for (long[] p : parts) {
            long[] last = out.isEmpty() ? null : out.get(out.size() - 1);
            if (last != null && p[0] - last[1] <= gap) {
                last[1] = Math.max(last[1], p[1]);
                last[2] += p[2];
            } else out.add(p.clone());
        }
        return out;
    }

    public static long sum(List<long[]> parts) {
        long s = 0;
        for (long[] p : parts) s += p[2];
        return s;
    }

    /** Minutes in each hour of the day; hours: when each of them began, and the end of the last one (25 numbers). */
    public static int[] byHour(List<long[]> parts, long[] hours) {
        int[] out = new int[hours.length - 1];
        for (int h = 0; h < out.length; h++) {
            long ms = 0;
            for (long[] p : parts) ms += Math.max(0, Math.min(p[1], hours[h + 1]) - Math.max(p[0], hours[h]));
            out[h] = ms <= 0 ? 0 : (int) Math.max(1, Math.min(60, Math.round(ms / 60_000d)));
        }
        return out;
    }
}
