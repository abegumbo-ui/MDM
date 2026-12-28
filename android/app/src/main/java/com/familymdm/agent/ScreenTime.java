package com.familymdm.agent;

import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.PowerManager;

import com.familymdm.agent.sitepolicy.ScreenTimeRules;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Screen time: a daily limit for the whole phone, a bedtime, daily limits for single apps, and the
 * usage report the dashboard shows. The rules are in ScreenTimeRules; this class reads Android's
 * usage events twice a minute and acts on what the rules say.
 *
 *  - Bedtime or the daily limit reached: the same full-screen lock the dashboard's "Lock" uses
 *    (emergency calls and the administrator's code still work), until bedtime ends or midnight.
 *  - An app past its own limit: hidden until midnight, like a blocked app.
 *  - Extra time from the administrator ("addTime") lifts all of it for that many minutes.
 *
 * Needs Android's "usage access" for the Agent. As device owner the Agent asks for it by itself;
 * on phones that refuse, it is one switch under the Agent's Administrator > Security > App access.
 * Without it the limits cannot count anything, and the dashboard is told so.
 */
final class ScreenTime {
    private ScreenTime() {}

    private static final long TICK_MS = 30_000;
    private static final String BY = "screentime";
    private static HandlerThread thread;
    private static Handler handler;
    private static Context app;

    private static final Runnable TICK = new Runnable() {
        @Override
        public void run() {
            try {
                tick(app);
            } catch (Throwable t) {
                android.util.Log.w("MdmScreenTime", "tick failed: " + t);
            }
            if (handler != null) handler.postDelayed(this, TICK_MS);
        }
    };

    static synchronized void start(Context c) {
        if (thread != null) return;
        app = c.getApplicationContext();
        SettingsMenu.tryGrantUsageAccess(app);
        thread = new HandlerThread("mdm-screen-time");
        thread.start();
        handler = new Handler(thread.getLooper());
        handler.post(TICK);
    }

    /** Re-check right now (a new policy arrived, extra time was given). */
    static void soon() {
        Handler h = handler;
        if (h != null) {
            h.removeCallbacks(TICK);
            h.post(TICK);
        }
    }

    private static JSONObject config(Context c) {
        try {
            return new JSONObject(Agent.prefs(c).getString("policy", "{}")).optJSONObject("screenTime");
        } catch (Exception e) {
            return null;
        }
    }

    static boolean lockIsOurs(Context c) {
        return BY.equals(Agent.prefs(c).getString("lockBy", ""));
    }

    /** The administrator gives extra time: nothing is locked for time for this many minutes. */
    static void grant(Context c, int minutes, String by) {
        int m = Math.max(1, Math.min(minutes, 24 * 60));
        Agent.prefs(c).edit().putLong("timeFreeUntil", System.currentTimeMillis() + m * 60_000L).apply();
        Agent.addEvent(c, "lock", m + " minutes of extra time given (" + by + ")");
        if (lockIsOurs(c) && Actions.timedLockActive(c)) Actions.endTimedLock(c);
        soon();
        try {
            PolicyApplier.applyStored(c); // the Browser is told that the site limits are lifted now
        } catch (Exception ignored) {
        }
    }

    /** The administrator ends the extra time early: the limits and bedtime count again. */
    static void endGrant(Context c) {
        if (Agent.prefs(c).getLong("timeFreeUntil", 0) <= System.currentTimeMillis()) return;
        Agent.prefs(c).edit().remove("timeFreeUntil").apply();
        Agent.addEvent(c, "lock", "Extra time ended (from the dashboard)");
        soon();
        try {
            PolicyApplier.applyStored(c); // the site limits too
        } catch (Exception ignored) {
        }
    }

    /** What is sent to the dashboard with each check-in: today's total and the most-used apps. */
    static JSONObject report(Context c) {
        try {
            String s = Agent.prefs(c).getString("usageToday", null);
            return s == null ? null : new JSONObject(s);
        } catch (Exception e) {
            return null;
        }
    }

    /** Every set of bedtime hours: the usual ones, and those of the nights that have their own. */
    static java.util.List<JSONObject> beds(JSONObject cfg) {
        return sets(cfg, "bedtime");
    }

    /** The same for "schoolTime". */
    static java.util.List<JSONObject> sets(JSONObject cfg, String key) {
        java.util.List<JSONObject> out = new java.util.ArrayList<>();
        JSONObject bed = cfg == null ? null : cfg.optJSONObject(key);
        if (bed == null) return out;
        out.add(bed);
        JSONArray more = bed.optJSONArray("more");
        for (int i = 0; more != null && i < more.length(); i++) if (more.optJSONObject(i) != null) out.add(more.optJSONObject(i));
        return out;
    }

    /** The days those hours begin on. "Friday night at 12:30" is Saturday to the clock. */
    static int[] bedDays(JSONObject w) {
        int[] days = SchedulesActivity.intDays(w.optJSONArray("days"));
        int from = SchedulesActivity.minutesOf(w.optString("from")), to = SchedulesActivity.minutesOf(w.optString("to"));
        if (from >= 0 && from < 5 * 60 && from < to) for (int i = 0; i < days.length; i++) if (days[i] >= 0) days[i] = (days[i] + 1) % 7;
        return days;
    }

    /** The bedtime this minute is in, or null. */
    static JSONObject bedAt(JSONObject cfg, int dow, int mins) {
        return at(cfg, "bedtime", dow, mins);
    }

    static JSONObject at(JSONObject cfg, String key, int dow, int mins) {
        for (JSONObject w : sets(cfg, key)) if (ScreenTimeRules.inWindow(bedDays(w), SchedulesActivity.minutesOf(w.optString("from")), SchedulesActivity.minutesOf(w.optString("to")), dow, mins)) return w;
        return null;
    }

    /** School time and every bedtime: {"schoolTime" or "bedtime", its name, its hours, the days they begin on}. */
    static java.util.List<Object[]> windows(JSONObject cfg) {
        java.util.List<Object[]> out = new java.util.ArrayList<>();
        for (JSONObject s : sets(cfg, "schoolTime")) out.add(new Object[] {"schoolTime", "School time", s, SchedulesActivity.intDays(s.optJSONArray("days"))});
        for (JSONObject b : beds(cfg)) out.add(new Object[] {"bedtime", "Bedtime", b, bedDays(b)});
        return out;
    }

    private static int minutesOf(String hhmm) {
        try {
            String[] p = hhmm.split(":");
            int h = Integer.parseInt(p[0]), m = Integer.parseInt(p[1]);
            return h >= 0 && h < 24 && m >= 0 && m < 60 ? h * 60 + m : -1;
        } catch (Exception e) {
            return -1;
        }
    }

    /**
     * Android erases an app's usage history when the app is hidden (it treats it like an app that was removed), so an app
     * put away for its limit, or closed by "Looks broken", would come back with a fresh allowance at the next count. Seen
     * on the A16: Calculator hidden for its limit, then shown again 10 seconds later with 0 minutes used. What was counted
     * today is remembered: when an app's count goes down, what it had before is kept and the new count adds to it.
     */
    private static Map<String, Long> keepCounted(Context c, String day, Map<String, Long> now) {
        try {
            JSONObject keep = new JSONObject(Agent.prefs(c).getString("usageKeep", "{}"));
            if (!day.equals(keep.optString("day"))) keep = new JSONObject().put("day", day).put("last", new JSONObject()).put("base", new JSONObject());
            JSONObject last = keep.getJSONObject("last"), base = keep.getJSONObject("base");
            Set<String> all = new HashSet<>(now.keySet());
            for (java.util.Iterator<String> it = last.keys(); it.hasNext(); ) all.add(it.next());
            Map<String, Long> out = new HashMap<>(now);
            boolean changed = false;
            for (String p : all) {
                Long n = now.get(p);
                long cur = n == null ? 0 : n, prev = last.optLong(p, 0), b = base.optLong(p, 0);
                if (cur + 5_000L < prev) { // the history was erased: keep what had been counted
                    b += prev;
                    base.put(p, b);
                    changed = true;
                }
                if (cur != prev) {
                    last.put(p, cur);
                    changed = true;
                }
                if (b > 0) out.put(p, b + cur);
            }
            if (changed) Agent.prefs(c).edit().putString("usageKeep", keep.toString()).apply();
            return out;
        } catch (Exception e) {
            return now;
        }
    }

    /** The minutes set for this day of the week in a [Sun..Sat] list, or -1 when that day keeps the usual limit. */
    static int dayValue(JSONArray days, int dow) {
        if (days == null || days.length() != 7 || dow < 0 || dow > 6 || days.isNull(dow)) return -1;
        return days.optInt(dow, -1);
    }

    private static void tick(Context c) throws Exception {
        if (c == null || !Agent.isOwner(c)) return;
        guardUsageAccess(c);
        ClockGuard.check(c);
        watchWindows(c);
        Tamper.check(c); // remembers the phone is on (for "was off for ...") and watches the SIM
        Whereabouts.check(c); // location history, when switched on
        Driving.check(c); // speed alert, when switched on
        JSONObject cfg = config(c);
        if (EmergencyUnlock.isActive(c)) cfg = null; // "all restrictions off": no daily limit, bedtime, school time or app limits (usage is still counted)
        long now = System.currentTimeMillis();
        Calendar cal = Calendar.getInstance();
        int dow = cal.get(Calendar.DAY_OF_WEEK) - 1;
        int mins = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE);
        cal.set(Calendar.HOUR_OF_DAY, 0);
        cal.set(Calendar.MINUTE, 0);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        long dayStart = cal.getTimeInMillis();
        String day = String.format(java.util.Locale.US, "%04d-%02d-%02d", cal.get(Calendar.YEAR), cal.get(Calendar.MONTH) + 1, cal.get(Calendar.DAY_OF_MONTH));
        cal.add(Calendar.DAY_OF_MONTH, 1);
        long nextMidnight = cal.getTimeInMillis();

        boolean canCount = Agent.usageAccessOn(c);
        Map<String, Long> used;
        if (canCount) {
            used = keepCounted(c, day, usage(c, dayStart, now));
        } else {
            // No usage access: what the accessibility service saw come to the front today (FgLog), so the limits still count.
            PowerManager pmFg = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
            Map<String, Long> fg = FgLog.tally(c, day, now, pmFg == null || pmFg.isInteractive());
            canCount = fg != null;
            used = fg != null ? fg : new HashMap<String, Long>();
        }

        Set<String> excluded = new HashSet<>(PolicyApplier.neverHide(c)); // the home screen, system UI, the Agent itself
        if (cfg != null) {
            JSONArray ex = cfg.optJSONArray("exempt");
            for (int i = 0; ex != null && i < ex.length(); i++) excluded.add(ex.optString(i));
        }
        long dayTotal = ScreenTimeRules.total(used, excluded);
        long floated = canCount ? Floating.add(c, cfg, day, now, used, excluded) : 0; // floating windows and split screen
        long total = dayTotal + floated;
        saveReport(c, day, used, excluded, total, canCount);

        boolean free = Agent.prefs(c).getLong("timeFreeUntil", 0) > now;
        // The day's own limit wins over the weekend's, which wins over the usual one; "only today" over all of them.
        int dailyLimit = SchedulesActivity.dailyLimitToday(cfg, dow);
        JSONObject bed = bedAt(cfg, dow, mins);
        boolean bedNow = bed != null;
        int bedTo = bed == null ? -1 : minutesOf(bed.optString("to"));

        // ---- a warning 10 minutes before ----
        int soonDow = mins + 10 >= 24 * 60 ? (dow + 1) % 7 : dow, soonMins = (mins + 10) % (24 * 60);
        JSONObject soon = bedNow ? null : bedAt(cfg, soonDow, soonMins);
        if (soon != null) warnOnce(c, "bed:" + day, "Bedtime in 10 minutes", "The phone locks at " + Ui.clock(c, soon.optString("from")) + ".");
        JSONObject schoolSoon = at(cfg, "schoolTime", dow, mins) != null ? null : at(cfg, "schoolTime", soonDow, soonMins);
        if (schoolSoon != null) warnOnce(c, "school:" + day, "School time in 10 minutes", "Only the basics open from " + Ui.clock(c, schoolSoon.optString("from")) + ".");
        if (dailyLimit > 0 && !free && canCount && total < dailyLimit * 60_000L && total >= (dailyLimit - 10) * 60_000L)
            warnOnce(c, "limit:" + day, "10 minutes of screen time left today", "When it is used up, the phone locks until tomorrow. You can ask for more time.");

        // ...and shortly before it closes, so a game or a call is not cut off without a word.
        if (dailyLimit > 2 && !free && canCount && total < dailyLimit * 60_000L && total >= (dailyLimit - 2) * 60_000L)
            warnOnce(c, "limit2:" + day + ":" + dailyLimit, "2 minutes left today", "Finish what you are doing. Then the phone locks until tomorrow.");
        long freeEnds = Agent.prefs(c).getLong("timeFreeUntil", 0);
        if (free && freeEnds - now <= 2 * 60_000L) warnOnce(c, "free:" + freeEnds, "Extra time ends in 2 minutes", "Finish what you are doing.");

        // ---- the whole phone ----
        int reason = ScreenTimeRules.reason(bedNow, dailyLimit, total, free);
        boolean ours = lockIsOurs(c);
        boolean locked = Actions.timedLockActive(c);
        if (reason != ScreenTimeRules.NONE) {
            // Never replace a lock the administrator set from the dashboard.
            if (!locked || ours) {
                long until = reason == ScreenTimeRules.BEDTIME ? now + ScreenTimeRules.minutesToEnd(bedTo, mins) * 60_000L : nextMidnight;
                String msg = reason == ScreenTimeRules.BEDTIME
                        ? "Bedtime. The phone opens again at " + Ui.clock(c, bed.optString("to")) + "."
                        : "Today's screen time is used up. The phone opens again tomorrow.";
                long had = Agent.prefs(c).getLong("lockUntil", 0);
                if (!locked || Math.abs(had - until) > 90_000L) {
                    Agent.prefs(c).edit().putLong("lockUntil", until).putString("lockMsg", msg).putString("lockBy", BY).apply();
                    if (!locked) Agent.addEvent(c, "lock", reason == ScreenTimeRules.BEDTIME ? "Locked for bedtime" : "Locked: daily screen time used up");
                }
                if (!LockActivity.alive) Actions.startTimedLock(c);
            }
        } else if (ours) {
            if (locked) Actions.endTimedLock(c);
            Agent.prefs(c).edit().remove("lockBy").apply();
        }

        // ---- single apps ----
        Map<String, Integer> limits = new HashMap<>();
        JSONObject al = cfg == null ? null : cfg.optJSONObject("appLimits");
        if (al != null) {
            java.util.Iterator<String> it = al.keys();
            while (it.hasNext()) {
                String pkg = it.next();
                limits.put(pkg, al.optInt(pkg, 0));
            }
        }
        // A different limit for an app on this day of the week (0 = no limit for it today).
        JSONObject adl = cfg == null ? null : cfg.optJSONObject("appDayLimits");
        if (adl != null) {
            java.util.Iterator<String> it = adl.keys();
            while (it.hasNext()) {
                String pkg = it.next();
                int v = dayValue(adl.optJSONArray(pkg), dow);
                if (v == 0) limits.remove(pkg);
                else if (v > 0) limits.put(pkg, v);
            }
        }
        Set<String> timeUp = new java.util.HashSet<>(ScreenTimeRules.overLimit(used, limits, free));
        if (!free && canCount) for (Map.Entry<String, Integer> l : limits.entrySet()) {
            Long ms = used.get(l.getKey());
            int lim = l.getValue();
            if (ms != null && lim > 5 && ms < lim * 60_000L && ms >= (lim - 5) * 60_000L)
                warnOnce(c, "app:" + day + ":" + l.getKey() + ":" + lim, "5 minutes left for " + labelOf(c, l.getKey()), "Then it closes until tomorrow. You can ask for more time.");
        }
        // Apps that share one allowance ("all games together 1 hour"): when the group's time is used up, all of them go.
        Set<String> groupUp = new java.util.HashSet<>();
        JSONArray groups = cfg == null ? null : cfg.optJSONArray("groups");
        for (int gi = 0; groups != null && !free && gi < groups.length(); gi++) {
            JSONObject g = groups.optJSONObject(gi);
            if (g == null) continue;
            int lim = g.optInt("minutes", 0);
            int v = dayValue(g.optJSONArray("days"), dow);
            if (v >= 0) lim = v;
            JSONArray apps = g.optJSONArray("apps");
            if (lim <= 0 || apps == null) continue;
            long sum = 0;
            for (int i = 0; i < apps.length(); i++) {
                Long ms = used.get(apps.optString(i));
                if (ms != null) sum += ms;
            }
            String name = g.optString("name", "Group");
            if (sum >= lim * 60_000L) {
                for (int i = 0; i < apps.length(); i++) groupUp.add(apps.optString(i));
                String key = "groupUp:" + day + ":" + name;
                if (!Agent.prefs(c).getBoolean(key, false)) {
                    Agent.prefs(c).edit().putBoolean(key, true).apply();
                    Agent.addEvent(c, "restriction", name + " has used its shared " + SiteTime.words(lim) + " for today (" + apps.length() + (apps.length() == 1 ? " app" : " apps") + ")");
                }
            } else if (lim > 10 && canCount && sum >= (lim - 10) * 60_000L) {
                warnOnce(c, "group:" + day + ":" + name, "10 minutes left for " + name, "These apps share " + SiteTime.words(lim) + " a day. When it is used up they close until tomorrow.");
            }
        }
        Set<String> over = new java.util.HashSet<>(timeUp);
        over.addAll(groupUp);
        // School time: during its hours every app is away except the basics and the "never counted" ones.
        boolean schoolNow = false;
        if (cfg != null && !free) {
            schoolNow = at(cfg, "schoolTime", dow, mins) != null;
            JSONObject brk = cfg.optJSONObject("schoolBreak");
            if (schoolNow && brk != null && mins >= minutesOf(brk.optString("from")) && mins < minutesOf(brk.optString("to"))) schoolNow = false; // lunch break
        }
        if (schoolNow) {
            Set<String> stay = excluded;
            JSONArray chosen = cfg.optJSONArray("schoolApps"); // the apps the parent chose for school time; none chosen yet: the ones that never count
            if (chosen != null) {
                stay = new HashSet<>(PolicyApplier.neverHide(c));
                for (int i = 0; i < chosen.length(); i++) stay.add(chosen.optString(i));
            }
            over.addAll(schoolBlocked(c, stay));
        }
        boolean wasSchool = Agent.prefs(c).getBoolean("schoolNow", false);
        if (schoolNow != wasSchool) {
            Agent.prefs(c).edit().putBoolean("schoolNow", schoolNow).apply();
            Agent.addEvent(c, "restriction", schoolNow ? "School time started: only the basics open" : "School time is over");
        }
        Set<String> was = Agent.getSet(c, "overLimit");
        if (!over.equals(was)) {
            for (String pkg : timeUp) if (!was.contains(pkg)) Agent.addEvent(c, "restriction", labelOf(c, pkg) + " has used its time for today");
            Agent.putSet(c, "overLimit", over);
            PolicyApplier.applyStored(c); // hides the ones over their limit, shows the ones no longer over
        }
    }

    /**
     * Usage access is what counts the time. As device owner the Agent grants it to itself; if it is switched off anyway, the
     * grant is put back on the next tick (every 30 seconds) and the dashboard's log says so. Nothing else is counting meanwhile
     * except the accessibility service's own tally (FgLog), so the limits keep working, just less exactly.
     */
    private static void guardUsageAccess(Context c) {
        if (Agent.usageAccessOn(c)) return;
        SettingsMenu.tryGrantUsageAccess(c);
        long now = System.currentTimeMillis();
        if (now - Agent.prefs(c).getLong("usageOffNoteAt", 0) < 6 * 3600_000L) return;
        Agent.prefs(c).edit().putLong("usageOffNoteAt", now).apply();
        Agent.addEvent(c, "restriction", Agent.usageAccessOn(c)
                ? "Usage access was off; LockGuard switched it back on"
                : "Usage access is off and this phone would not let LockGuard switch it back on, so time limits count less exactly");
    }

    /**
     * Apps with allowed hours: the moment a window opens or closes, the lock is re-applied (within 30 seconds), not at the
     * next check-in. Remembers which apps were outside their hours at the last tick and re-applies when that list changes.
     */
    private static void watchWindows(Context c) {
        try {
            JSONObject s = new JSONObject(Agent.prefs(c).getString("policy", "{}")).optJSONObject("schedules");
            java.util.TreeSet<String> outside = new java.util.TreeSet<>();
            for (java.util.Iterator<String> it = s == null ? new java.util.ArrayList<String>().iterator() : s.keys(); it.hasNext(); ) {
                String pkg = it.next();
                if (!PolicyApplier.withinSchedule(s.optJSONObject(pkg))) outside.add(pkg);
            }
            String now = android.text.TextUtils.join(",", outside);
            if (now.equals(Agent.prefs(c).getString("schedOutside", ""))) return;
            Agent.prefs(c).edit().putString("schedOutside", now).apply();
            PolicyApplier.applyStored(c);
        } catch (Exception ignored) {
        }
    }

    /** Apps put away during school time: every app with an icon, except the basics and the "never counted" ones. */
    private static Set<String> schoolBlocked(Context c, Set<String> neverCounted) {
        Set<String> out = new java.util.HashSet<>();
        android.content.pm.PackageManager pm = c.getPackageManager();
        Set<String> keep = new java.util.HashSet<>(neverCounted);
        keep.add(c.getPackageName());
        for (String action : new String[]{android.content.Intent.ACTION_DIAL, android.content.Intent.ACTION_SENDTO}) {
            android.content.Intent i = new android.content.Intent(action, android.net.Uri.parse(action.equals(android.content.Intent.ACTION_DIAL) ? "tel:1" : "smsto:1"));
            android.content.pm.ResolveInfo r = pm.resolveActivity(i, 0);
            if (r != null && r.activityInfo != null) keep.add(r.activityInfo.packageName);
        }
        android.content.pm.ResolveInfo home = pm.resolveActivity(new android.content.Intent(android.content.Intent.ACTION_MAIN).addCategory(android.content.Intent.CATEGORY_HOME), 0);
        if (home != null && home.activityInfo != null) keep.add(home.activityInfo.packageName);
        for (String basic : new String[]{"com.android.settings", "com.google.android.contacts", "com.android.contacts", "com.google.android.deskclock",
                "com.android.deskclock", "com.google.android.calculator", "com.android.calculator2", "com.android.emergency", "com.android.phone",
                "com.sec.android.app.clockpackage", "com.sec.android.app.popupcalculator", "com.samsung.android.app.contacts", "com.samsung.android.emergency"}) keep.add(basic);
        android.content.Intent launcher = new android.content.Intent(android.content.Intent.ACTION_MAIN).addCategory(android.content.Intent.CATEGORY_LAUNCHER);
        for (android.content.pm.ResolveInfo r : pm.queryIntentActivities(launcher, 0)) {
            String p = r.activityInfo.packageName;
            if (!keep.contains(p)) out.add(p);
        }
        return out;
    }

    /** A notification on the phone, once per key (kind and day). */
    private static void warnOnce(Context c, String key, String title, String text) {
        android.content.SharedPreferences p = Agent.prefs(c);
        if (p.getBoolean("warned:" + key, false)) return;
        p.edit().putBoolean("warned:" + key, true).apply();
        try {
            android.app.NotificationManager nm = c.getSystemService(android.app.NotificationManager.class);
            NoBadge.install(nm, "timewarn2", "Screen time warnings", android.app.NotificationManager.IMPORTANCE_HIGH, "timewarn");
            nm.notify(44, new android.app.Notification.Builder(c, "timewarn2").setContentTitle(title).setContentText(text)
                    .setStyle(new android.app.Notification.BigTextStyle().bigText(text)).setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setAutoCancel(true).build());
        } catch (Exception ignored) {
        }
    }

    private static Map<String, Long> usage(Context c, long from, long to) {
        UsageStatsManager usm = (UsageStatsManager) c.getSystemService(Context.USAGE_STATS_SERVICE);
        if (usm == null) return new HashMap<>();
        UsageEvents events = usm.queryEvents(from, to);
        List<Long> times = new ArrayList<>();
        List<String> pkgs = new ArrayList<>();
        List<Integer> types = new ArrayList<>();
        UsageEvents.Event e = new UsageEvents.Event();
        while (events != null && events.hasNextEvent()) {
            events.getNextEvent(e);
            int t = e.getEventType();
            if (t == ScreenTimeRules.FOREGROUND || t == ScreenTimeRules.BACKGROUND || t == ScreenTimeRules.SCREEN_OFF
                    || t == ScreenTimeRules.KEYGUARD_SHOWN || t == ScreenTimeRules.SHUTDOWN) {
                times.add(e.getTimeStamp());
                pkgs.add(e.getPackageName());
                types.add(t);
            }
        }
        long[] ta = new long[times.size()];
        int[] ya = new int[times.size()];
        for (int i = 0; i < ta.length; i++) {
            ta[i] = times.get(i);
            ya[i] = types.get(i);
        }
        PowerManager pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
        return ScreenTimeRules.tally(ta, pkgs.toArray(new String[0]), ya, to, pm == null || pm.isInteractive());
    }

    /**
     * Today's screen time for each hour (24 numbers, minutes), or null when this phone does not let LockGuard count. Counted the same way as the
     * day's total: the time up to each full hour, less the time up to the hour before. Takes a moment: not on the main thread.
     */
    static int[] hours(Context c) {
        try {
            UsageStatsManager usm = (UsageStatsManager) c.getSystemService(Context.USAGE_STATS_SERVICE);
            if (usm == null || !Agent.usageAccessOn(c)) return null;
            Calendar cal = Calendar.getInstance();
            int nowHour = cal.get(Calendar.HOUR_OF_DAY);
            cal.set(Calendar.HOUR_OF_DAY, 0);
            cal.set(Calendar.MINUTE, 0);
            cal.set(Calendar.SECOND, 0);
            cal.set(Calendar.MILLISECOND, 0);
            long start = cal.getTimeInMillis(), now = System.currentTimeMillis();
            UsageEvents events = usm.queryEvents(start, now);
            List<Long> times = new ArrayList<>();
            List<String> pkgs = new ArrayList<>();
            List<Integer> types = new ArrayList<>();
            UsageEvents.Event e = new UsageEvents.Event();
            while (events != null && events.hasNextEvent()) {
                events.getNextEvent(e);
                int t = e.getEventType();
                if (t != ScreenTimeRules.FOREGROUND && t != ScreenTimeRules.BACKGROUND && t != ScreenTimeRules.SCREEN_OFF
                        && t != ScreenTimeRules.KEYGUARD_SHOWN && t != ScreenTimeRules.SHUTDOWN) continue;
                times.add(e.getTimeStamp());
                pkgs.add(e.getPackageName());
                types.add(t);
            }
            Set<String> excluded = new HashSet<>(PolicyApplier.neverHide(c));
            JSONObject cfg = config(c);
            JSONArray ex = cfg == null ? null : cfg.optJSONArray("exempt");
            for (int i = 0; ex != null && i < ex.length(); i++) excluded.add(ex.optString(i));
            int[] out = new int[24];
            long before = 0;
            for (int h = 0, n = 0; h <= nowHour; h++) {
                cal.set(Calendar.HOUR_OF_DAY, h);
                cal.set(Calendar.MINUTE, 59);
                cal.set(Calendar.SECOND, 59);
                cal.set(Calendar.MILLISECOND, 999);
                long end = Math.min(cal.getTimeInMillis(), now);
                while (n < times.size() && times.get(n) <= end) n++;
                long[] ta = new long[n];
                int[] ya = new int[n];
                for (int i = 0; i < n; i++) {
                    ta[i] = times.get(i);
                    ya[i] = types.get(i);
                }
                long sum = ScreenTimeRules.total(ScreenTimeRules.tally(ta, pkgs.subList(0, n).toArray(new String[0]), ya, end, true), excluded);
                out[h] = (int) Math.max(0, Math.min(60, Math.round((sum - before) / 60_000d)));
                before = Math.max(before, sum);
            }
            return out;
        } catch (Exception e) {
            return null;
        }
    }

    /** All of yesterday's screen time in minutes, counted the same way as today's; -1 when this phone does not let LockGuard count or keeps no record. */
    static int yesterday(Context c) {
        try {
            if (!Agent.usageAccessOn(c)) return -1;
            Calendar cal = Calendar.getInstance();
            cal.set(Calendar.HOUR_OF_DAY, 0);
            cal.set(Calendar.MINUTE, 0);
            cal.set(Calendar.SECOND, 0);
            cal.set(Calendar.MILLISECOND, 0);
            long end = cal.getTimeInMillis();
            cal.add(Calendar.DAY_OF_MONTH, -1);
            Set<String> excluded = new HashSet<>(PolicyApplier.neverHide(c));
            JSONObject cfg = config(c);
            JSONArray ex = cfg == null ? null : cfg.optJSONArray("exempt");
            for (int i = 0; ex != null && i < ex.length(); i++) excluded.add(ex.optString(i));
            Map<String, Long> used = usage(c, cal.getTimeInMillis(), end);
            return used.isEmpty() ? -1 : (int) (ScreenTimeRules.total(used, excluded) / 60_000L);
        } catch (Exception e) {
            return -1;
        }
    }

    /** What the day's total leaves out: the home screen, the system, LockGuard, and the apps the parent marked as not counting. */
    static Set<String> notCounted(Context c) {
        Set<String> out = new HashSet<>(PolicyApplier.neverHide(c));
        JSONObject cfg = config(c);
        JSONArray ex = cfg == null ? null : cfg.optJSONArray("exempt");
        for (int i = 0; ex != null && i < ex.length(); i++) out.add(ex.optString(i));
        return out;
    }

    private static String labelOf(Context c, String pkg) {
        try {
            PackageManager pm = c.getPackageManager();
            return pm.getApplicationInfo(pkg, PackageManager.MATCH_UNINSTALLED_PACKAGES).loadLabel(pm).toString();
        } catch (Exception e) {
            return pkg;
        }
    }

    private static void saveReport(Context c, String day, Map<String, Long> used, Set<String> excluded, long total, boolean canCount) throws Exception {
        List<Map.Entry<String, Long>> list = new ArrayList<>();
        for (Map.Entry<String, Long> e : used.entrySet()) {
            if (!PolicyApplier.neverHide(c).contains(e.getKey()) && e.getValue() >= 60_000L) list.add(e);
        }
        java.util.Collections.sort(list, (a, b) -> Long.compare(b.getValue(), a.getValue()));
        JSONArray apps = new JSONArray();
        for (int i = 0; i < list.size() && i < 15; i++) {
            JSONObject o = new JSONObject();
            o.put("p", list.get(i).getKey());
            o.put("l", labelOf(c, list.get(i).getKey()));
            o.put("m", (int) (list.get(i).getValue() / 60_000L));
            apps.put(o);
        }
        JSONObject r = new JSONObject();
        r.put("day", day);
        r.put("total", (int) (total / 60_000L));
        r.put("apps", apps);
        r.put("ok", canCount); // false: the Agent has no usage access, so nothing can be counted
        r.put("sites", SiteTime.report(c)); // the day's allowance used per site (YouTube icons and the Browser)
        long free = Agent.prefs(c).getLong("timeFreeUntil", 0);
        if (free > System.currentTimeMillis()) r.put("extraUntil", free);
        Agent.prefs(c).edit().putString("usageToday", r.toString()).apply();
    }
}
