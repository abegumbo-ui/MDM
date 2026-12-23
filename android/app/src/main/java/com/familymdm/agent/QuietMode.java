package com.familymdm.agent;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.location.Location;
import android.location.LocationManager;
import android.os.Handler;
import android.os.Looper;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.HashSet;
import java.util.Set;
import java.util.TimeZone;

/**
 * Shabbos mode (dashboard: Screen time -> Shabbos mode). From shortly before sunset on Friday to after nightfall on
 * Saturday, worked out here from where the phone is and its own clock (or between set times), only calls and the
 * apps the parent chose open; everything else goes straight back to the home screen. Optionally no internet either.
 * Incoming calls, the keyboard, the clock (alarms) and the home screen always work.
 * Everything stands down while "Turn off all restrictions" runs.
 */
final class QuietMode {
    private QuietMode() {}

    private static volatile JSONObject cfg;
    private static volatile long cachedAt;
    private static volatile boolean cachedActive;
    private static volatile long cachedUntil;
    private static volatile Set<String> essentials;
    /** What is running now: Shabbos mode's settings or one Focus time's (its name, allowApps, noInternet). */
    private static volatile JSONObject cachedEntry;
    private static volatile String cachedName = "Shabbos mode";
    private static volatile long essentialsAt;
    private static long lastToldAt;

    /** Work it out again at the next look (a new position arrived). */
    static void recheck() {
        cachedAt = 0;
    }

    static void apply(Context c, JSONObject policy) {
        Whereabouts.applyPlaces(c, policy);
        JSONObject q = policy.optJSONObject("quietMode");
        JSONArray f = policy.optJSONArray("focusTimes");
        Agent.prefs(c).edit().putString("quietMode", q == null ? "{}" : q.toString())
                .putString("focusTimes", f == null ? "[]" : f.toString())
                .putString("modeNow", policy.optJSONObject("modeNow") == null ? "" : policy.optJSONObject("modeNow").toString()).apply();
        cfg = null;
        cachedAt = 0;
    }

    private static JSONObject cfg(Context c) {
        JSONObject j = cfg;
        if (j != null) return j;
        try {
            j = new JSONObject(Agent.prefs(c).getString("quietMode", "{}"));
        } catch (Exception e) {
            j = new JSONObject();
        }
        cfg = j;
        return j;
    }

    /** Is Shabbos mode, or one of the Focus times, on right now? Worked out at most every 30 seconds. */
    static boolean active(Context c) {
        long now = System.currentTimeMillis();
        if (now - cachedAt < 30_000) return cachedActive;
        boolean on = false;
        long until = 0;
        JSONObject entry = null;
        String name = "Shabbos mode";
        if (!EmergencyUnlock.isActive(c)) {
            // A mode the parent switched on with one tap (School, Bedtime, Travel...) goes first; it ends by itself at its time.
            try {
                String mn = Agent.prefs(c).getString("modeNow", "");
                JSONObject m = mn.isEmpty() ? null : new JSONObject(mn);
                if (m != null && m.optLong("until", 0) > now) {
                    on = true;
                    until = m.optLong("until", 0);
                    entry = m;
                    name = m.optString("name", "Focus time");
                }
            } catch (Exception ignored) {
            }
            JSONObject q = cfg(c);
            if (!on && q.optBoolean("on", false)) {
                long[] w = window(c, q, now);
                if (w != null && now >= w[0] && now < w[1]) {
                    on = true;
                    until = w[1];
                    entry = q;
                }
            }
            if (!on) {
                JSONArray list = focusTimes(c);
                for (int i = 0; i < list.length(); i++) {
                    JSONObject f = list.optJSONObject(i);
                    if (f == null || !f.optBoolean("on", true)) continue;
                    long[] w = focusWindow(f, now);
                    // Tied to a place ("only at school"): it counts only while the phone is there.
                    if (w != null && !f.optString("place", "").isEmpty() && !Whereabouts.atPlace(c, f.optString("place"))) w = null;
                    if (w != null) {
                        on = true;
                        until = w[1];
                        entry = f;
                        name = f.optString("name", "Focus time");
                        break;
                    }
                }
            }
        }
        cachedActive = on;
        cachedUntil = until;
        cachedEntry = entry;
        cachedName = name;
        cachedAt = now;
        return on;
    }

    private static JSONArray focusTimes(Context c) {
        try {
            return new JSONArray(Agent.prefs(c).getString("focusTimes", "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    /** A Focus time that contains now (today's, or yesterday's running past midnight): {start, end}, else null. */
    static long[] focusWindow(JSONObject f, long now) {
        JSONArray days = f.optJSONArray("days");
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(now);
        for (int back = 0; back <= 1; back++) {
            Calendar d = (Calendar) cal.clone();
            d.add(Calendar.DAY_OF_MONTH, -back);
            int dow = d.get(Calendar.DAY_OF_WEEK) - 1; // 0 = Sunday, as on the dashboard
            boolean listed = false;
            for (int i = 0; days != null && i < days.length(); i++) if (days.optInt(i, -1) == dow) listed = true;
            if (!listed) continue;
            long start = at(d, f.optString("from", "08:00")), end = at(d, f.optString("to", "15:00"));
            if (end <= start) end += 86400_000L;
            if (now >= start && now < end) return new long[]{start, end};
        }
        return null;
    }

    static boolean noInternet(Context c) {
        if (!active(c)) return false;
        JSONObject e = cachedEntry;
        return e != null && e.optBoolean("noInternet", false);
    }

    /** The window that contains now, or the last one before it: {start, end} in ms. */
    static long[] window(Context c, JSONObject q, long now) {
        boolean sunset = !"times".equals(q.optString("how", "sunset"));
        double[] where = sunset ? location(c, q) : null;
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(now);
        // The most recent start day (Friday, or the chosen day) on or before today, then the week before it.
        int startDay = sunset && where != null ? Calendar.FRIDAY : q.optInt("fromDay", 5) + 1;
        for (int back = 0; back <= 1; back++) {
            Calendar s = (Calendar) cal.clone();
            int diff = (s.get(Calendar.DAY_OF_WEEK) - startDay + 7) % 7 + back * 7;
            s.add(Calendar.DAY_OF_MONTH, -diff);
            long start, end;
            if (sunset && where != null) {
                start = sunsetMs(s, where[0], where[1]) - q.optInt("beforeMin", 18) * 60_000L;
                Calendar sat = (Calendar) s.clone();
                sat.add(Calendar.DAY_OF_MONTH, 1);
                end = sunsetMs(sat, where[0], where[1]) + q.optInt("afterMin", 50) * 60_000L;
            } else {
                start = at(s, q.optString("fromTime", "16:00"));
                Calendar e = (Calendar) s.clone();
                int toDay = q.optInt("toDay", 6) + 1;
                e.add(Calendar.DAY_OF_MONTH, (toDay - startDay + 7) % 7);
                end = at(e, q.optString("toTime", "18:30"));
                if (end <= start) end += 7 * 86400_000L;
            }
            if (now >= start && now < end) return new long[]{start, end};
            if (back == 0 && now >= start) return new long[]{start, end}; // this week's, already over
        }
        return null;
    }

    private static long at(Calendar day, String hhmm) {
        Calendar d = (Calendar) day.clone();
        try {
            String[] p = hhmm.split(":");
            d.set(Calendar.HOUR_OF_DAY, Integer.parseInt(p[0]));
            d.set(Calendar.MINUTE, Integer.parseInt(p[1]));
        } catch (Exception e) {
            d.set(Calendar.HOUR_OF_DAY, 18);
            d.set(Calendar.MINUTE, 0);
        }
        d.set(Calendar.SECOND, 0);
        d.set(Calendar.MILLISECOND, 0);
        return d.getTimeInMillis();
    }

    /** Where the phone is: its last known place (kept, so it still works without a fix), else the dashboard's, else null. */
    private static double[] location(Context c, JSONObject q) {
        try {
            LocationManager lm = c.getSystemService(LocationManager.class);
            Location best = null;
            for (String p : lm.getProviders(true)) {
                Location l = lm.getLastKnownLocation(p);
                if (l != null && (best == null || l.getTime() > best.getTime())) best = l;
            }
            if (best != null) {
                Agent.prefs(c).edit().putString("quietWhere", best.getLatitude() + "," + best.getLongitude()).apply();
                return new double[]{best.getLatitude(), best.getLongitude()};
            }
        } catch (SecurityException ignored) {
        } catch (Exception ignored) {
        }
        String kept = Agent.prefs(c).getString("quietWhere", "");
        if (kept.contains(",")) {
            try {
                String[] p = kept.split(",");
                return new double[]{Double.parseDouble(p[0]), Double.parseDouble(p[1])};
            } catch (Exception ignored) {
            }
        }
        if (q.has("lat") && q.has("lon")) return new double[]{q.optDouble("lat"), q.optDouble("lon")};
        return null;
    }

    /** Sunset on that day at that place, in ms (the standard almanac formula; within about a minute). */
    static long sunsetMs(Calendar day, double lat, double lon) {
        int year = day.get(Calendar.YEAR), month = day.get(Calendar.MONTH) + 1, d = day.get(Calendar.DAY_OF_MONTH);
        double n1 = Math.floor(275.0 * month / 9), n2 = Math.floor((month + 9) / 12.0), n3 = 1 + Math.floor((year - 4 * Math.floor(year / 4.0) + 2) / 3);
        double n = n1 - n2 * n3 + d - 30;
        double lngHour = lon / 15;
        double t = n + (18 - lngHour) / 24;
        double m = 0.9856 * t - 3.289;
        double l = norm(m + 1.916 * sin(m) + 0.020 * sin(2 * m) + 282.634, 360);
        double ra = norm(Math.toDegrees(Math.atan(0.91764 * Math.tan(Math.toRadians(l)))), 360);
        ra = (ra + Math.floor(l / 90) * 90 - Math.floor(ra / 90) * 90) / 15;
        double sinDec = 0.39782 * sin(l), cosDec = Math.cos(Math.asin(sinDec));
        double cosH = (Math.cos(Math.toRadians(90.833)) - sinDec * sin(lat)) / (cosDec * Math.cos(Math.toRadians(lat)));
        if (cosH > 1 || cosH < -1) return at(day, "18:00"); // no sunset that day (far north/south)
        double h = Math.toDegrees(Math.acos(cosH)) / 15;
        double ut = norm(h + ra - 0.06571 * t - 6.622 - lngHour, 24);
        Calendar utc = Calendar.getInstance(TimeZone.getTimeZone("UTC"));
        utc.clear();
        utc.set(year, month - 1, d, 0, 0, 0);
        long base = utc.getTimeInMillis() + Math.round(ut * 3600_000);
        // The sunset belongs to that local day: after its noon, before the next noon.
        long noon = at(day, "12:00");
        while (base < noon) base += 86400_000L;
        while (base > noon + 86400_000L) base -= 86400_000L;
        return base;
    }

    private static double sin(double deg) {
        return Math.sin(Math.toRadians(deg));
    }

    private static double norm(double v, double range) {
        v %= range;
        return v < 0 ? v + range : v;
    }

    /** May this app open during Shabbos mode? The chosen apps, and what a phone needs to work at all. */
    static boolean allowed(Context c, String pkg) {
        if (pkg == null) return true;
        JSONObject e = cachedEntry;
        JSONArray allow = (e != null ? e : cfg(c)).optJSONArray("allowApps");
        for (int i = 0; allow != null && i < allow.length(); i++) if (pkg.equals(allow.optString(i))) return true;
        return essentials(c).contains(pkg) || pkg.contains("incallui") || pkg.contains("telecom") || pkg.contains("clock")
                || pkg.contains("contacts") || pkg.contains("permissioncontroller") || pkg.contains("systemui") || pkg.contains("emergency");
    }

    private static Set<String> essentials(Context c) {
        long now = System.currentTimeMillis();
        Set<String> s = essentials;
        if (s != null && now - essentialsAt < 3600_000L) return s;
        s = new HashSet<>();
        s.add(c.getPackageName());
        s.add("android");
        s.add("com.android.phone");
        s.add("com.android.settings.intelligence");
        try {
            android.telecom.TelecomManager tm = c.getSystemService(android.telecom.TelecomManager.class);
            if (tm != null && tm.getDefaultDialerPackage() != null) s.add(tm.getDefaultDialerPackage());
        } catch (Exception ignored) {
        }
        try {
            for (ResolveInfo r : c.getPackageManager().queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), PackageManager.MATCH_DEFAULT_ONLY))
                s.add(r.activityInfo.packageName); // home screens
        } catch (Exception ignored) {
        }
        try {
            android.view.inputmethod.InputMethodManager im = c.getSystemService(android.view.inputmethod.InputMethodManager.class);
            for (android.view.inputmethod.InputMethodInfo i : im.getEnabledInputMethodList()) s.add(i.getPackageName()); // keyboards
        } catch (Exception ignored) {
        }
        essentials = s;
        essentialsAt = now;
        return s;
    }

    /**
     * Our own Browser, YouTube and Music are apps like any other in a mode: closed, unless the parent picked them
     * ("com.familymdm.agent.browser" / ".youtube" / ".music" in the mode's list). The rest of LockGuard stays open.
     */
    static boolean oursClosed(Context c, String... names) {
        if (!active(c)) return false;
        JSONObject e = cachedEntry;
        JSONArray allow = (e != null ? e : cfg(c)).optJSONArray("allowApps");
        for (int i = 0; allow != null && i < allow.length(); i++)
            for (String n : names) if ((c.getPackageName() + "." + n).equals(allow.optString(i))) return false;
        return true;
    }

    /** One of our own screens is in front during a mode that closes it: say why and leave it. True when it was closed. */
    static boolean closeOurs(android.app.Activity a, String... names) {
        if (!oursClosed(a, names)) return false;
        tell(a);
        try {
            a.startActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception ignored) {
            a.moveTaskToBack(true);
        }
        return true;
    }

    /** A short note each time an app is closed (at most every 4 seconds). */
    static void tell(Context c) {
        long now = System.currentTimeMillis();
        if (now - lastToldAt < 4000) return;
        lastToldAt = now;
        boolean today = cachedUntil > 0 && android.text.format.DateUtils.isToday(cachedUntil);
        String until = cachedUntil > 0 ? new java.text.SimpleDateFormat(today ? "h:mm a" : "EEEE h:mm a", java.util.Locale.getDefault()).format(new java.util.Date(cachedUntil)) : "later";
        final String text = cachedName + ": only calls" + (cachedEntry != null && cachedEntry.optJSONArray("allowApps") != null && cachedEntry.optJSONArray("allowApps").length() > 0 ? " and a few apps" : "") + " until " + until + ".";
        final Context app = c.getApplicationContext();
        new Handler(Looper.getMainLooper()).post(() -> Say.it(app, text, true));
    }
}
