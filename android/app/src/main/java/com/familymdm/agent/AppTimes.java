package com.familymdm.agent;

import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.os.PowerManager;

import com.familymdm.agent.sitepolicy.ScreenTimeRules;
import com.familymdm.agent.sitepolicy.UseTimes;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;

/** When an app was used, today or on one of the days before (Android itself keeps about a week of it). */
final class AppTimes {
    private AppTimes() {}

    /** A day's events, as Android wrote them down. */
    private static final class Events {
        final List<Long> times = new ArrayList<>();
        final List<String> pkgs = new ArrayList<>();
        final List<Integer> types = new ArrayList<>();

        List<long[]> parts(String pkg, long now, boolean screenOn) {
            long[] t = new long[times.size()];
            int[] y = new int[t.length];
            for (int i = 0; i < t.length; i++) {
                t[i] = times.get(i);
                y[i] = types.get(i);
            }
            return UseTimes.parts(t, pkgs.toArray(new String[0]), y, pkg, now, screenOn);
        }
    }

    static final class Day {
        /** Each time it was open, {from, to, milliseconds}; short breaks do not start a new one. */
        List<long[]> times = new ArrayList<>();
        int[] hours = new int[24];
        int minutes;
        /** Android has no record of that day (any more). */
        boolean unknown;
    }

    /** The start of the day this many days ago. */
    static Calendar start(int back) {
        Calendar c = Calendar.getInstance();
        c.set(Calendar.HOUR_OF_DAY, 0);
        c.set(Calendar.MINUTE, 0);
        c.set(Calendar.SECOND, 0);
        c.set(Calendar.MILLISECOND, 0);
        c.add(Calendar.DAY_OF_MONTH, -back);
        return c;
    }

    private static Events events(Context c, long from, long to) {
        UsageStatsManager usm = (UsageStatsManager) c.getSystemService(Context.USAGE_STATS_SERVICE);
        if (usm == null || !Agent.usageAccessOn(c)) return null;
        Events out = new Events();
        UsageEvents all = usm.queryEvents(from, to);
        UsageEvents.Event e = new UsageEvents.Event();
        while (all != null && all.hasNextEvent()) {
            all.getNextEvent(e);
            int t = e.getEventType();
            if (t != ScreenTimeRules.FOREGROUND && t != ScreenTimeRules.BACKGROUND && t != ScreenTimeRules.SCREEN_OFF
                    && t != ScreenTimeRules.KEYGUARD_SHOWN && t != ScreenTimeRules.SHUTDOWN) continue;
            out.times.add(e.getTimeStamp());
            out.pkgs.add(e.getPackageName());
            out.types.add(t);
        }
        return out;
    }

    private static boolean screenOn(Context c) {
        PowerManager pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
        return pm == null || pm.isInteractive();
    }

    /** Android forgets an app's day when LockGuard puts the app away for a while; LockGuard's own notes of today do not. */
    private static List<long[]> today(Context c, Events e, String pkg, long now, boolean on) {
        List<long[]> parts = e == null ? new ArrayList<long[]>() : e.parts(pkg, now, on), own = FgLog.parts(c, pkg, now, on);
        return UseTimes.sum(own) > UseTimes.sum(parts) + 60_000L ? own : parts;
    }

    /** Takes a moment: not on the main thread. */
    static Day day(Context c, String pkg, int back) {
        Day d = new Day();
        try {
            long[] hours = hoursOf(start(back));
            long to = Math.min(System.currentTimeMillis(), hours[24]);
            Events e = events(c, hours[0], to);
            List<long[]> parts;
            if (back == 0) parts = today(c, e, pkg, to, screenOn(c));
            else {
                parts = e == null ? new ArrayList<long[]>() : e.parts(pkg, to, false);
                d.unknown = e == null || e.times.isEmpty();
            }
            d.times = UseTimes.together(parts, 2 * 60_000L);
            d.hours = UseTimes.byHour(parts, hours);
            d.minutes = (int) (UseTimes.sum(parts) / 60_000L);
        } catch (Exception x) {
            d.unknown = true;
        }
        return d;
    }

    /** A whole day of the phone: its hours, and the apps by time. */
    static final class Phone {
        int[] hours = new int[24];
        int minutes;
        /** {package, minutes}, the most used first. */
        final List<String[]> apps = new ArrayList<>();
        boolean unknown;
    }

    /** Counted like today's total: without the home screen, LockGuard, and the apps that do not count. Takes a moment: not on the main thread. */
    static Phone phone(Context c, int back) {
        Phone p = new Phone();
        try {
            Calendar at = start(back);
            long[] hours = hoursOf(at);
            long now = System.currentTimeMillis(), to = Math.min(now, hours[24]);
            Events e = events(c, hours[0], to);
            if (e == null || e.times.isEmpty()) {
                p.unknown = true;
                return p;
            }
            java.util.Set<String> not = ScreenTime.notCounted(c), basic = PolicyApplier.neverHide(c);
            List<long[]> all = new ArrayList<>();
            List<String> names = new ArrayList<>();
            final java.util.Map<String, Integer> used = new java.util.HashMap<>();
            for (String pkg : new java.util.HashSet<>(e.pkgs)) {
                if (basic.contains(pkg)) continue;
                List<long[]> parts = e.parts(pkg, to, back == 0 && screenOn(c));
                int m = (int) (UseTimes.sum(parts) / 60_000L);
                if (!not.contains(pkg)) all.addAll(parts);
                if (m < 1) continue;
                names.add(pkg);
                used.put(pkg, m);
            }
            java.util.Collections.sort(names, (x, y) -> used.get(y) - used.get(x));
            for (String pkg : names) p.apps.add(new String[]{pkg, String.valueOf(used.get(pkg))});
            p.hours = UseTimes.byHour(all, hours);
            p.minutes = (int) (UseTimes.sum(all) / 60_000L);
        } catch (Exception x) {
            p.unknown = true;
        }
        return p;
    }

    /** When each hour of the day began, and when the day ends (25 numbers). */
    private static long[] hoursOf(Calendar day) {
        long[] hours = new long[25];
        for (int h = 0; h < 24; h++) {
            Calendar x = (Calendar) day.clone();
            x.set(Calendar.HOUR_OF_DAY, h);
            hours[h] = x.getTimeInMillis();
        }
        Calendar end = (Calendar) day.clone();
        end.add(Calendar.DAY_OF_MONTH, 1);
        hours[24] = end.getTimeInMillis();
        return hours;
    }

    /** For the dashboard: when each app on today's list was used, [[minute of the day it began, minutes], ...]. */
    static JSONObject add(Context c, JSONObject report) {
        try {
            JSONArray apps = report == null ? null : report.optJSONArray("apps");
            if (apps == null || apps.length() == 0 || !DayView.day().equals(report.optString("day"))) return report;
            long now = System.currentTimeMillis();
            boolean on = screenOn(c);
            Events e = events(c, start(0).getTimeInMillis(), now);
            Calendar x = Calendar.getInstance();
            for (int i = 0; i < apps.length(); i++) {
                JSONObject a = apps.getJSONObject(i);
                List<long[]> all = UseTimes.together(today(c, e, a.getString("p"), now, on), 5 * 60_000L);
                JSONArray w = new JSONArray();
                for (int k = Math.max(0, all.size() - 40); k < all.size(); k++) {
                    long[] p = all.get(k);
                    if (p[2] < 30_000L) continue;
                    x.setTimeInMillis(p[0]);
                    w.put(new JSONArray().put(x.get(Calendar.HOUR_OF_DAY) * 60 + x.get(Calendar.MINUTE)).put((int) Math.max(1, Math.round(p[2] / 60_000d))));
                }
                if (w.length() > 0) a.put("w", w);
            }
        } catch (Exception ignored) {
        }
        return report;
    }
}
