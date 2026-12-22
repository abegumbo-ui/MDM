package com.familymdm.agent;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.os.Bundle;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.familymdm.agent.sitepolicy.ScreenTimeRules;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.DateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Iterator;
import java.util.TreeMap;

/**
 * "Schedules": every time rule the parent set on this phone, in one place, with how much of it is used right now:
 *  - the phone (daily screen time, bedtime, school time),
 *  - apps with a daily limit (used today, what is left),
 *  - apps that share one allowance,
 *  - apps that only open during set hours (open or locked right now),
 *  - apps opened for a while.
 * It only shows. The parent changes these on the dashboard; when time is up LockGuard's own page shows (AppBlockedActivity).
 */
public class SchedulesActivity extends Activity {
    static Intent open(Context c) {
        return new Intent(c, SchedulesActivity.class);
    }

    private static final String[] DAYS = {"Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"};

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        build();
    }

    @Override
    protected void onResume() {
        super.onResume();
        build();
    }

    private void build() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        int pad = Ui.dp(this, 20);
        root.setPadding(pad, Ui.dp(this, 12), pad, pad);
        Ui.add(root, Ui.banner(this, "Schedules"), 0);

        JSONObject policy;
        try {
            policy = new JSONObject(Agent.prefs(this).getString("policy", "{}"));
        } catch (Exception e) {
            policy = new JSONObject();
        }
        JSONObject cfg = policy.optJSONObject("screenTime");
        JSONObject rep = ScreenTime.report(this);
        boolean counting = rep == null || rep.optBoolean("ok", true);
        PackageManager pm = getPackageManager();
        Calendar cal = Calendar.getInstance();
        int dow = cal.get(Calendar.DAY_OF_WEEK) - 1;
        int mins = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE);
        int shown = 0;

        if (!counting) {
            LinearLayout w = Ui.card(this, root);
            w.addView(Ui.titleText(this, "Time can't be counted right now"));
            w.addView(Ui.body(this, "This phone is not letting LockGuard see how long apps are used. Ask your parent to check it on the dashboard.", true));
        }

        // ---- the phone ----
        LinearLayout phone = new LinearLayout(this);
        phone.setOrientation(LinearLayout.VERTICAL);
        int phoneRows = 0;
        int daily = dailyLimitToday(cfg, dow);
        if (daily > 0) {
            int used = rep == null ? 0 : rep.optInt("total", 0);
            Ui.add(phone, limitRow(null, "Screen time today", used >= daily
                    ? "Used up for today (" + Requests.words(daily) + "). The phone opens again tomorrow."
                    : Requests.words(Math.max(1, daily - used)) + " left today, of " + Requests.words(daily), used, daily), phoneRows++ == 0 ? 0 : 8);
        }
        JSONObject bed = cfg == null ? null : cfg.optJSONObject("bedtime");
        if (bed != null && minutesOf(bed.optString("from")) >= 0 && minutesOf(bed.optString("to")) >= 0) {
            boolean now = ScreenTimeRules.inWindow(intDays(bed.optJSONArray("days")), minutesOf(bed.optString("from")), minutesOf(bed.optString("to")), dow, mins);
            Ui.add(phone, windowRow("Bedtime", AppBlockedActivity.clock12(bed.optString("from")) + " to " + AppBlockedActivity.clock12(bed.optString("to")) + daysText(bed.optJSONArray("days")),
                    now ? "Bedtime now. The phone is locked." : "Not now", now), phoneRows++ == 0 ? 0 : 8);
        }
        JSONObject school = cfg == null ? null : cfg.optJSONObject("schoolTime");
        if (school != null && minutesOf(school.optString("from")) >= 0 && minutesOf(school.optString("to")) >= 0) {
            boolean now = ScreenTimeRules.inWindow(intDays(school.optJSONArray("days")), minutesOf(school.optString("from")), minutesOf(school.optString("to")), dow, mins);
            JSONObject brk = cfg.optJSONObject("schoolBreak");
            if (now && brk != null && mins >= minutesOf(brk.optString("from")) && mins < minutesOf(brk.optString("to"))) now = false;
            Ui.add(phone, windowRow("School time", AppBlockedActivity.clock12(school.optString("from")) + " to " + AppBlockedActivity.clock12(school.optString("to")) + daysText(school.optJSONArray("days")),
                    now ? "School time now. Only the basics open." : "Not now", now), phoneRows++ == 0 ? 0 : 8);
        }
        if (phoneRows > 0) {
            Ui.add(root, Ui.sectionLabel(this, "This phone"), 16);
            Ui.add(root, phone, 6);
            shown += phoneRows;
        }

        // ---- apps with a daily limit ----
        JSONObject used = new JSONObject();
        JSONArray usedApps = rep == null ? null : rep.optJSONArray("apps");
        for (int i = 0; usedApps != null && i < usedApps.length(); i++) {
            JSONObject o = usedApps.optJSONObject(i);
            if (o != null) try {
                used.put(o.optString("p"), o.optInt("m"));
            } catch (Exception ignored) {
            }
        }
        TreeMap<String, String[]> limited = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
        JSONObject limits = cfg == null ? null : cfg.optJSONObject("appLimits");
        JSONObject dayLimits = cfg == null ? null : cfg.optJSONObject("appDayLimits");
        java.util.HashSet<String> pk = new java.util.HashSet<>();
        for (Iterator<String> it = limits == null ? new java.util.ArrayList<String>().iterator() : limits.keys(); it.hasNext(); ) pk.add(it.next());
        for (Iterator<String> it = dayLimits == null ? new java.util.ArrayList<String>().iterator() : dayLimits.keys(); it.hasNext(); ) pk.add(it.next());
        for (String pkg : pk) {
            int lim = limits == null ? 0 : limits.optInt(pkg, 0);
            int v = ScreenTime.dayValue(dayLimits == null ? null : dayLimits.optJSONArray(pkg), dow);
            if (v >= 0) lim = v;
            String label = MyAppsActivity.labelOf(pm, pkg);
            if (lim <= 0 || label == null) continue;
            limited.put(label + "\u0000" + pkg, new String[]{pkg, String.valueOf(lim)});
        }
        if (!limited.isEmpty()) {
            Ui.add(root, Ui.sectionLabel(this, "Apps with a daily limit (" + limited.size() + ")"), 22);
            int n = 0;
            for (String[] e : limited.values()) {
                int lim = Integer.parseInt(e[1]), u = used.optInt(e[0], 0);
                String line = u >= lim ? "Time's up for today (" + Requests.words(lim) + " a day). Opens again tomorrow."
                        : Requests.words(Math.max(1, lim - u)) + " left today, of " + Requests.words(lim);
                Ui.add(root, limitRow(e[0], MyAppsActivity.labelOf(pm, e[0]), line, u, lim), n++ == 0 ? 6 : 8);
            }
            shown += limited.size();
        }

        // ---- apps that share one allowance ----
        JSONArray groups = cfg == null ? null : cfg.optJSONArray("groups");
        int gShown = 0;
        for (int gi = 0; groups != null && gi < groups.length(); gi++) {
            JSONObject g = groups.optJSONObject(gi);
            JSONArray apps = g == null ? null : g.optJSONArray("apps");
            if (g == null || apps == null) continue;
            int lim = g.optInt("minutes", 0);
            int v = ScreenTime.dayValue(g.optJSONArray("days"), dow);
            if (v >= 0) lim = v;
            if (lim <= 0) continue;
            int sum = 0;
            StringBuilder names = new StringBuilder();
            for (int i = 0; i < apps.length(); i++) {
                sum += used.optInt(apps.optString(i), 0);
                String l = MyAppsActivity.labelOf(pm, apps.optString(i));
                if (l != null && names.length() < 60) names.append(names.length() == 0 ? "" : ", ").append(l);
            }
            if (gShown++ == 0) Ui.add(root, Ui.sectionLabel(this, "Apps that share time"), 22);
            Ui.add(root, limitRow(null, g.optString("name", "Group"), (sum >= lim ? "Used up for today. " : Requests.words(Math.max(1, lim - sum)) + " left of " + Requests.words(lim) + ". ")
                    + names, sum, lim), gShown == 1 ? 6 : 8);
            shown++;
        }

        // ---- apps that only open during set hours ----
        JSONObject sched = policy.optJSONObject("schedules");
        TreeMap<String, String> hours = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
        for (Iterator<String> it = sched == null ? new java.util.ArrayList<String>().iterator() : sched.keys(); it.hasNext(); ) {
            String pkg = it.next();
            JSONObject w = sched.optJSONObject(pkg);
            String label = MyAppsActivity.labelOf(pm, pkg);
            if (w == null || label == null || minutesOf(w.optString("from")) < 0 || minutesOf(w.optString("to")) < 0) continue;
            hours.put(label + "\u0000" + pkg, pkg);
        }
        if (!hours.isEmpty()) {
            Ui.add(root, Ui.sectionLabel(this, "Apps with open hours (" + hours.size() + ")"), 22);
            int n = 0;
            for (String pkg : hours.values()) {
                JSONObject w = sched.optJSONObject(pkg);
                boolean open = PolicyApplier.withinSchedule(w);
                String when = "Open " + AppBlockedActivity.clock12(w.optString("from")) + " to " + AppBlockedActivity.clock12(w.optString("to")) + daysText(w.optJSONArray("days"));
                Ui.add(root, appRow(pm, pkg, when + ". " + (open ? "Open now." : "Locked now.")), n++ == 0 ? 6 : 8);
            }
            shown += hours.size();
        }

        // ---- apps opened for a while ----
        DateFormat tf = DateFormat.getTimeInstance(DateFormat.SHORT);
        int n = 0;
        java.util.HashSet<String> seen = new java.util.HashSet<>();
        for (String key : new String[]{"appsUntil", "appsUntilLocal"}) {
            try {
                JSONObject u = new JSONObject(Agent.prefs(this).getString(key, "{}"));
                for (Iterator<String> it = u.keys(); it.hasNext(); ) {
                    String pkg = it.next();
                    long until = u.optLong(pkg);
                    if (until <= System.currentTimeMillis() || !seen.add(pkg) || MyAppsActivity.labelOf(pm, pkg) == null) continue;
                    if (n++ == 0) Ui.add(root, Ui.sectionLabel(this, "Open for a while"), 22);
                    Ui.add(root, appRow(pm, pkg, "Open until " + tf.format(new Date(until)) + ", then locked again"), n == 1 ? 6 : 8);
                    shown++;
                }
            } catch (Exception ignored) {
            }
        }

        if (shown == 0) {
            Ui.add(root, Ui.body(this, "No time rules are set on this phone. If your parent adds a daily limit, bedtime or open hours, they show here.", true), 16);
        }
        Ui.setScreen(this, root, Ui.NAV_APPS);
    }

    /**
     * What matters right now, for Home: {title, line, "schedules" or "apps"}, at most five, empty when there is nothing to say.
     * Time left today, bedtime or school, the app closest to its limit, apps opened for a while, and what was asked and not answered.
     */
    static java.util.List<String[]> today(Context c) {
        java.util.List<String[]> out = new java.util.ArrayList<>();
        try {
            JSONObject cfg = new JSONObject(Agent.prefs(c).getString("policy", "{}")).optJSONObject("screenTime");
            JSONObject rep = ScreenTime.report(c);
            PackageManager pm = c.getPackageManager();
            Calendar cal = Calendar.getInstance();
            int dow = cal.get(Calendar.DAY_OF_WEEK) - 1, mins = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE);
            int daily = dailyLimitToday(cfg, dow);
            if (daily > 0) {
                int used = rep == null ? 0 : rep.optInt("total", 0);
                out.add(new String[] {used >= daily ? "Screen time is used up" : Requests.words(daily - used) + " of screen time left",
                        used >= daily ? "It starts again tomorrow" : "Used " + (used == 0 ? "none" : Requests.words(used)) + " of " + Requests.words(daily) + " today", "schedules"});
            }
            for (String[] k : new String[][] {{"bedtime", "Bedtime"}, {"schoolTime", "School time"}}) {
                JSONObject w = cfg == null ? null : cfg.optJSONObject(k[0]);
                int from = w == null ? -1 : minutesOf(w.optString("from")), to = w == null ? -1 : minutesOf(w.optString("to"));
                if (from < 0 || to < 0) continue;
                int[] days = intDays(w.optJSONArray("days"));
                boolean todayToo = days.length == 0;
                for (int d : days) todayToo |= d == dow;
                if (ScreenTimeRules.inWindow(days, from, to, dow, mins)) out.add(new String[] {k[1] + " now", "Until " + AppBlockedActivity.clock12(w.optString("to")), "schedules"});
                else if (todayToo && from > mins) out.add(new String[] {k[1] + " at " + AppBlockedActivity.clock12(w.optString("from")), "Starts in " + Requests.words(from - mins), "schedules"});
            }
            // The app with the least time left, once it has been used today.
            JSONObject limits = cfg == null ? null : cfg.optJSONObject("appLimits"), dayLimits = cfg == null ? null : cfg.optJSONObject("appDayLimits");
            JSONArray apps = rep == null ? null : rep.optJSONArray("apps");
            String best = null;
            int bestLeft = Integer.MAX_VALUE;
            for (int i = 0; apps != null && i < apps.length(); i++) {
                JSONObject o = apps.optJSONObject(i);
                if (o == null || o.optInt("m") <= 0) continue;
                String p = o.optString("p");
                int lim = limits == null ? 0 : limits.optInt(p, 0), v = ScreenTime.dayValue(dayLimits == null ? null : dayLimits.optJSONArray(p), dow);
                if (v >= 0) lim = v;
                if (lim <= 0 || MyAppsActivity.labelOf(pm, p) == null || lim - o.optInt("m") >= bestLeft) continue;
                best = p;
                bestLeft = Math.max(0, lim - o.optInt("m"));
            }
            if (best != null) out.add(new String[] {MyAppsActivity.labelOf(pm, best) + (bestLeft == 0 ? ": time's up" : ": " + Requests.words(bestLeft) + " left"), bestLeft == 0 ? "It opens again tomorrow" : "Its own limit for today", "schedules"});
            DateFormat tf = DateFormat.getTimeInstance(DateFormat.SHORT);
            java.util.HashSet<String> seen = new java.util.HashSet<>();
            for (String key : new String[] {"appsUntil", "appsUntilLocal"}) {
                JSONObject u = new JSONObject(Agent.prefs(c).getString(key, "{}"));
                for (Iterator<String> it = u.keys(); it.hasNext(); ) {
                    String p = it.next();
                    if (u.optLong(p) <= System.currentTimeMillis() || MyAppsActivity.labelOf(pm, p) == null || !seen.add(p)) continue;
                    out.add(new String[] {MyAppsActivity.labelOf(pm, p) + " is open", "Until " + tf.format(new Date(u.optLong(p))), "schedules"});
                }
            }
            StringBuilder asked = new StringBuilder();
            int n = 0;
            for (String k : Agent.prefs(c).getAll().keySet()) {
                if (!k.startsWith("askedApp.") || !MyAppsActivity.asked(c, k.substring(9))) continue;
                String l = MyAppsActivity.labelOf(pm, k.substring(9));
                if (l == null) continue;
                asked.append(n++ == 0 ? "" : ", ").append(l);
            }
            if (n > 0) out.add(new String[] {n == 1 ? "1 request waiting" : n + " requests waiting", asked + ". Your parent has not answered yet", "apps"});
        } catch (Exception ignored) {
        }
        return out.size() > 5 ? out.subList(0, 5) : out;
    }

    /** The minutes allowed today for the whole phone: the day-of-week limit wins over the weekend one, which wins over the usual one. */
    private static int dailyLimitToday(JSONObject cfg, int dow) {
        if (cfg == null) return 0;
        int limit = cfg.optInt("dailyLimit", 0);
        int weekend = cfg.optInt("weekendLimit", 0);
        JSONArray wd = cfg.optJSONArray("weekendDays");
        for (int i = 0; weekend > 0 && wd != null && i < wd.length(); i++) if (wd.optInt(i, -1) == dow) limit = weekend;
        int today = ScreenTime.dayValue(cfg.optJSONArray("dayLimits"), dow);
        return today >= 0 ? today : limit;
    }

    private static int minutesOf(String hhmm) {
        try {
            String[] p = hhmm.split(":");
            int h = Integer.parseInt(p[0].trim()), m = Integer.parseInt(p[1].trim());
            return h >= 0 && h < 24 && m >= 0 && m < 60 ? h * 60 + m : -1;
        } catch (Exception e) {
            return -1;
        }
    }

    private static int[] intDays(JSONArray d) {
        int[] out = new int[d == null ? 0 : d.length()];
        for (int i = 0; i < out.length; i++) out[i] = d.optInt(i, -1);
        return out;
    }

    /** " every day" or " on Mon, Tue". */
    private static String daysText(JSONArray d) {
        if (d == null || d.length() == 0 || d.length() >= 7) return " every day";
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < d.length(); i++) {
            int n = d.optInt(i, -1);
            if (n >= 0 && n < 7) sb.append(sb.length() == 0 ? "" : ", ").append(DAYS[n]);
        }
        return sb.length() == 0 ? " every day" : " on " + sb;
    }

    // ---- rows ----

    private LinearLayout rowBox() {
        Theme th = Ui.th(this);
        LinearLayout r = new LinearLayout(this);
        r.setOrientation(LinearLayout.VERTICAL);
        int p = Ui.dp(this, 12);
        r.setPadding(p, p, p, p);
        r.setBackground(Ui.shape(th.surfaceHigh, Ui.dp(this, th.radius), 0, 0));
        return r;
    }

    private View head(String pkg, String title, String sub) {
        LinearLayout top = new LinearLayout(this);
        top.setGravity(Gravity.CENTER_VERTICAL);
        if (pkg != null) {
            ImageView icon = new ImageView(this);
            Drawable d = MyAppsActivity.iconOf(getPackageManager(), pkg);
            if (d != null) icon.setImageDrawable(d);
            top.addView(icon, new LinearLayout.LayoutParams(Ui.dp(this, 44), Ui.dp(this, 44)));
        }
        LinearLayout text = new LinearLayout(this);
        text.setOrientation(LinearLayout.VERTICAL);
        text.setPadding(pkg == null ? 0 : Ui.dp(this, 12), 0, 0, 0);
        TextView name = Ui.body(this, title, false);
        name.setTypeface(Typeface.DEFAULT_BOLD);
        name.setSingleLine(true);
        name.setEllipsize(TextUtils.TruncateAt.END);
        text.addView(name);
        TextView s = Ui.body(this, sub, true);
        s.setTextSize(13);
        text.addView(s);
        top.addView(text, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        return top;
    }

    /** A row with a bar: how much of a limit is used. */
    private View limitRow(String pkg, String title, String line, int used, int limit) {
        LinearLayout r = rowBox();
        r.addView(head(pkg, title, line));
        Theme th = Ui.th(this);
        float f = limit <= 0 ? 0f : Math.min(1f, (float) used / limit);
        LinearLayout track = new LinearLayout(this);
        track.setBackground(Ui.shape(th.outline, Ui.dp(this, 4), 0, 0));
        View fill = new View(this);
        fill.setBackground(Ui.shape(used >= limit ? th.error : th.accent, Ui.dp(this, 4), 0, 0));
        track.addView(fill, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, f));
        track.addView(new View(this), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f - f));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(this, 8));
        lp.topMargin = Ui.dp(this, 10);
        r.addView(track, lp);
        return r;
    }

    /** A row for a time window of the phone (bedtime, school). */
    private View windowRow(String title, String when, String state, boolean active) {
        LinearLayout r = rowBox();
        r.addView(head(null, title, when + ". " + state));
        if (active) r.setBackground(Ui.shape(Ui.th(this).accentContainer, Ui.dp(this, Ui.th(this).radius), 0, 0));
        return r;
    }

    private View appRow(PackageManager pm, String pkg, String line) {
        LinearLayout r = rowBox();
        String l = MyAppsActivity.labelOf(pm, pkg);
        r.addView(head(pkg, l == null ? pkg : l, line));
        return r;
    }
}
