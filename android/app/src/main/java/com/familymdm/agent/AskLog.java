package com.familymdm.agent;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * What was asked from this phone and what the parent answered, for the Ask screen and Home. Newest first, the last 20. Each goes away after a day,
 * or sooner when what it was about is over (until): more time for today at midnight, an app closed for school when school is out.
 */
final class AskLog {
    private AskLog() {}

    static final int WAITING = 0, YES = 1, NO = 2;
    static final long DAY = 24 * 3600_000L;

    /** key: the name the request has on both sides (Agent.requestKey), to take it back with. */
    static synchronized void asked(Context c, String what, long until, String key) {
        if (what == null || what.trim().isEmpty()) return;
        try {
            JSONArray old = list(c), out = new JSONArray();
            out.put(new JSONObject().put("w", what.trim()).put("at", System.currentTimeMillis()).put("s", WAITING).put("u", until).put("k", key));
            for (int i = 0; i < old.length() && out.length() < 20; i++) {
                JSONObject o = old.getJSONObject(i);
                if (o.optInt("s") == WAITING && same(o.optString("w"), what)) continue; // asked again
                out.put(o);
            }
            Agent.prefs(c).edit().putString("askLog", out.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    /** Taken back: not waiting any more. */
    static synchronized void remove(Context c, String key) {
        JSONArray all = list(c), out = new JSONArray();
        for (int i = 0; i < all.length(); i++) if (!(all.optJSONObject(i).optInt("s") == WAITING && key.equals(all.optJSONObject(i).optString("k")))) out.put(all.optJSONObject(i));
        Agent.prefs(c).edit().putString("askLog", out.toString()).apply();
    }

    /** span: for how long ("for 1 hour, until 8:08 PM"), or empty. */
    static synchronized void answered(Context c, String what, boolean yes, String span) {
        try {
            long now = System.currentTimeMillis();
            JSONArray all = list(c);
            JSONObject hit = null;
            for (int i = 0; i < all.length() && hit == null; i++) if (all.getJSONObject(i).optInt("s") == WAITING && same(all.getJSONObject(i).optString("w"), what)) hit = all.getJSONObject(i);
            if (hit != null) {
                // The answer stays a day too, unless what it is about ends before that.
                boolean soon = ends(hit) < hit.optLong("at") + DAY - 60_000L;
                hit.put("u", soon ? ends(hit) : now + DAY).put("s", yes ? YES : NO).put("at", now).put("f", span);
            } else {
                JSONArray out = new JSONArray().put(new JSONObject().put("w", what).put("at", now).put("s", yes ? YES : NO).put("u", now + DAY).put("f", span));
                for (int i = 0; i < all.length() && out.length() < 20; i++) out.put(all.get(i));
                all = out;
            }
            Agent.prefs(c).edit().putString("askLog", all.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    /** The ones that still matter. */
    static synchronized JSONArray list(Context c) {
        JSONArray out = new JSONArray();
        try {
            JSONArray all = new JSONArray(Agent.prefs(c).getString("askLog", "[]"));
            long now = System.currentTimeMillis();
            for (int i = 0; i < all.length(); i++) if (all.optJSONObject(i) != null && ends(all.optJSONObject(i)) > now) out.put(all.optJSONObject(i));
        } catch (Exception ignored) {
        }
        return out;
    }

    private static long ends(JSONObject o) {
        return o.optLong("u", 0) > 0 ? o.optLong("u") : o.optLong("at") + DAY;
    }

    /**
     * When a new request has no point any more: a day from now, or sooner when what it is about is over by then. kind and what: "time"; "app" and
     * its package; "site" and its address; anything else waits the whole day.
     */
    static long until(Context c, String kind, String what) {
        long now = System.currentTimeMillis(), day = now + DAY;
        try {
            java.util.Calendar cal = java.util.Calendar.getInstance();
            int dow = cal.get(java.util.Calendar.DAY_OF_WEEK) - 1, mins = cal.get(java.util.Calendar.HOUR_OF_DAY) * 60 + cal.get(java.util.Calendar.MINUTE);
            long minute = now - now % 60_000L;
            cal.set(java.util.Calendar.HOUR_OF_DAY, 0);
            cal.set(java.util.Calendar.MINUTE, 0);
            cal.set(java.util.Calendar.SECOND, 0);
            cal.set(java.util.Calendar.MILLISECOND, 0);
            cal.add(java.util.Calendar.DAY_OF_MONTH, 1);
            long midnight = cal.getTimeInMillis();
            android.content.SharedPreferences p = Agent.prefs(c);
            if ("time".equals(kind)) {
                // Locked for the night: it opens by itself in the morning. Else it is about today's time, and a new day brings new time.
                long lock = p.getLong("lockUntil", 0);
                return ScreenTime.lockIsOurs(c) && lock > now ? Math.min(day, lock) : midnight;
            }
            if (what == null) return day;
            JSONObject policy = DayView.policy(c), st = policy.optJSONObject("screenTime");
            if ("app".equals(kind)) {
                if (Agent.getSet(c, "overLimit").contains(what)) {
                    JSONObject school = st == null ? null : st.optJSONObject("schoolTime");
                    boolean usedUp = SchedulesActivity.limitToday(st, what, dow) > 0 && SchedulesActivity.usedByApp(c).optInt(what, 0) >= SchedulesActivity.limitToday(st, what, dow);
                    if (!usedUp && school != null && p.getBoolean("schoolNow", false))
                        return Math.min(day, minute + com.familymdm.agent.sitepolicy.ScreenTimeRules.minutesToEnd(SchedulesActivity.minutesOf(school.optString("to")), mins) * 60_000L);
                    return midnight;
                }
                JSONObject open = policy.optJSONObject("schedules") == null ? null : policy.optJSONObject("schedules").optJSONObject(what);
                if (open != null && Protection.scheduleLocked(c, what)) { // it opens by itself at its set hours
                    int from = SchedulesActivity.minutesOf(open.optString("from"));
                    int[] days = SchedulesActivity.intDays(open.optJSONArray("days"));
                    for (int d = 0; from >= 0 && d <= 1; d++) {
                        boolean that = days.length == 0;
                        for (int x : days) that |= x == (dow + d) % 7;
                        if (that && d * 1440 + from > mins) return Math.min(day, minute + (d * 1440L + from - mins) * 60_000L);
                    }
                }
            } else if ("site".equals(kind) && SiteSchedules.any(c)) {
                String host = android.net.Uri.parse(what.contains("://") ? what : "https://" + what).getHost();
                JSONArray hours = SiteSchedules.list(c);
                if (com.familymdm.agent.sitepolicy.SiteSchedule.closedNow(hours, host, dow, mins) != null) // closed by its hours: until they open it
                    for (int m = 1; m < 1440; m++)
                        if (com.familymdm.agent.sitepolicy.SiteSchedule.closedNow(hours, host, (dow + (mins + m) / 1440) % 7, (mins + m) % 1440) == null) return minute + m * 60_000L;
            }
        } catch (Exception ignored) {
        }
        return day;
    }

    /** The request with this name (Agent.requestKey) that has no answer yet, or null. */
    static JSONObject waitingFor(Context c, String key) {
        JSONArray all = list(c);
        for (int i = 0; i < all.length(); i++) if (key.equals(all.optJSONObject(i).optString("k")) && waiting(all.optJSONObject(i))) return all.optJSONObject(i);
        return null;
    }

    static boolean waiting(JSONObject o) {
        return o.optInt("s") == WAITING && System.currentTimeMillis() < ends(o);
    }

    /** "www.nasa.gov/kids" and "nasa.gov", "Chrome" and "Chrome (app)": the same thing. */
    private static boolean same(String a, String b) {
        String x = plain(a), y = plain(b);
        return !x.isEmpty() && !y.isEmpty() && (x.equals(y) || x.contains(y) || y.contains(x));
    }

    private static String plain(String s) {
        return s == null ? "" : s.toLowerCase(java.util.Locale.ROOT).replaceAll("^https?://", "").replaceAll("^(www|m)\\.", "").replaceAll("/+$", "").trim();
    }

    /** "just now", "5 min ago", "2 hours ago", "yesterday", "Dec 21". */
    static String when(long at) {
        long now = System.currentTimeMillis(), min = Math.max(0, now - at) / 60_000;
        if (min < 1) return "just now";
        if (min < 60) return min + " min ago";
        java.util.Calendar then = java.util.Calendar.getInstance(), day = java.util.Calendar.getInstance();
        then.setTimeInMillis(at);
        if (min < 12 * 60 || same(then, day)) return min < 120 ? "1 hour ago" : min / 60 + " hours ago";
        day.add(java.util.Calendar.DAY_OF_YEAR, -1);
        if (same(then, day)) return "yesterday";
        return new java.text.SimpleDateFormat("MMM d", java.util.Locale.US).format(new java.util.Date(at));
    }

    private static boolean same(java.util.Calendar a, java.util.Calendar b) {
        return a.get(java.util.Calendar.YEAR) == b.get(java.util.Calendar.YEAR) && a.get(java.util.Calendar.DAY_OF_YEAR) == b.get(java.util.Calendar.DAY_OF_YEAR);
    }
}
