package com.familymdm.agent;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.familymdm.agent.sitepolicy.ScreenTimeRules;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashSet;
import java.util.Iterator;
import java.util.TreeMap;

/**
 * Screen time: how long the phone was used, in which hours and by which apps, today and on the days before, and every time rule the parent set,
 * with how much of it is used right now:
 *  - the phone (daily screen time, school time, bedtime),
 *  - apps with a daily limit, and apps that share one allowance,
 *  - apps that only open during set hours,
 *  - apps opened for a while.
 * It only shows. The parent changes these on the dashboard; when time is up LockGuard's own page shows (AppBlockedActivity).
 */
public class SchedulesActivity extends Screen implements Ui.SubPage {
    static Intent open(Context c) {
        return new Intent(c, SchedulesActivity.class);
    }

    /** Only the rules: when the phone and which apps are open and closed. */
    static Intent rules(Context c) {
        return open(c).putExtra("rules", true);
    }

    private static final String[] DAYS = {"Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"};

    /** The day that is shown: 0 today, 1 yesterday... */
    private int back;
    private final java.util.Map<Integer, AppTimes.Phone> known = new java.util.HashMap<>();

    @Override
    protected void onCreate(android.os.Bundle saved) {
        super.onCreate(saved);
        if (saved != null) back = Math.max(0, Math.min(AppUseActivity.DAYS - 1, saved.getInt("back")));
    }

    @Override
    protected void onSaveInstanceState(android.os.Bundle out) {
        super.onSaveInstanceState(out);
        out.putInt("back", back);
    }

    @Override
    protected void onResume() {
        super.onResume();
        build();
        load(back);
    }

    private void load(final int day) {
        if (day > 0 && known.containsKey(day)) return;
        final Context app = getApplicationContext();
        new Thread(() -> {
            AppTimes.Phone p = AppTimes.phone(app, day);
            runOnUiThread(() -> {
                known.put(day, p);
                if (day == back && !isFinishing()) build();
            });
        }, "phone-times").start();
    }

    private void pick(int day) {
        back = day;
        build();
        load(day);
    }

    /** A day that is over: its total, its hours and its apps. The rules are about now, so they are not here. */
    private void pastDay(Page page) {
        AppTimes.Phone p = known.get(back);
        PackageManager pm = getPackageManager();
        Theme t = Ui.th(this);
        page.put(Ui.text(this, p == null ? "\u2026" : Ui.span(p.minutes), 24, true, t.text), 4);
        page.put(Ui.note(this, AppUseActivity.dayName(back)), 2);
        page.put(AppUseActivity.days(this, back, this::pick), 16);
        chart(page, p == null ? new int[24] : p.hours, 24, null);
        if (p == null) return;
        if (p.apps.isEmpty()) {
            page.put(Ui.note(this, p.unknown ? "The phone keeps no record of that day any more." : p.minutes > 0 ? "No app was open for a full minute." : "Not used that day."), 14);
            return;
        }
        page.put(Ui.section(this, "Apps"), 22);
        for (String[] x : p.apps) {
            String label = MyAppsActivity.labelOf(pm, x[0]);
            if (label == null) continue; // gone from the phone since, or a nameless part of it
            page.put(Ui.item(this, Ui.appIcon(this, MyAppsActivity.iconOf(pm, x[0]), false), label, null, Ui.end(this, Ui.span(Integer.parseInt(x[1]))), app(x[0])), 0);
        }
    }

    private void chart(Page page, int[] hours, int now, JSONObject cfg) {
        Theme t = Ui.th(this);
        HourChart c = new HourChart(this, now, t.text, t.data);
        if (cfg != null) DayView.bands(cfg, Calendar.getInstance().get(Calendar.DAY_OF_WEEK) - 1, c);
        c.set(hours, false);
        page.put(c, 18);
    }

    @Override
    public void finish() {
        super.finish();
        Page.closing(this);
    }

    private void build() {
        final boolean rules = getIntent().getBooleanExtra("rules", false);
        Page page = new Page(this).back().title(rules ? "Schedule" : "Screen time");
        if (back > 0) {
            pastDay(page);
            page.nav(Ui.NAV_APPS).show();
            return;
        }
        JSONObject policy = DayView.policy(this), cfg = policy.optJSONObject("screenTime"), rep = DayView.report(this);
        boolean counting = rep == null || rep.optBoolean("ok", true);
        PackageManager pm = getPackageManager();
        Calendar cal = Calendar.getInstance();
        int dow = cal.get(Calendar.DAY_OF_WEEK) - 1, mins = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE);
        int total = rep == null ? 0 : rep.optInt("total", 0), daily = dailyLimitToday(cfg, dow);
        Theme t = Ui.th(this);

        // ---- today ----
        if (rules) {
            if (daily > 0) page.put(limitRow(this, Ui.badge(this, R.drawable.ic_schedule_tile, "phone"), "The phone, each day", total, daily, null, null), 4);
            JSONObject paused = ClosedTime.pauses(this);
            for (Iterator<String> it = paused.keys(); it.hasNext(); ) {
                String pkg = it.next(), label = MyAppsActivity.labelOf(pm, pkg);
                if (label != null) page.put(Ui.item(this, Ui.appIcon(this, MyAppsActivity.iconOf(pm, pkg), true), label, "Paused until " + Ui.time(this, paused.optJSONObject(pkg).optLong("until")), null, app(pkg)), 0);
            }
            if (!TimeRules.any(this) && policy.optJSONObject("schedules") == null && paused.length() == 0) page.put(Ui.note(this, "No hours or limits are set on this phone."), 4);
        } else if (!counting) {
            TextView n = Ui.note(this, "Nothing to show yet today.");
            n.setTextColor(t.warn);
            page.put(n, 4);
        } else {
            page.put(Ui.text(this, Ui.span(total), 24, true, t.text), 4);
            page.put(Ui.note(this, AppUseActivity.dayName(0)), 2);
            if (daily > 0) {
                Ui.Bar b = new Ui.Bar(this, 8, total >= daily ? t.error : t.data, t.surfaceHigh);
                b.set((float) total / daily, false);
                page.put(b, 14);
                page.put(Ui.note(this, total >= daily ? "The " + Ui.span(daily) + " for today are used up. It starts again tomorrow." : Ui.span(daily - total) + " left of " + Ui.span(daily) + "."), 10);
            }
        }

        if (counting && !rules) {
            page.put(AppUseActivity.days(this, back, this::pick), 16);
            AppTimes.Phone p = known.get(0);
            chart(page, p == null ? new int[24] : p.hours, cal.get(Calendar.HOUR_OF_DAY), cfg);
        }

        // ---- school and bedtime ----
        boolean first = true;
        for (Object[] k : ScreenTime.windows(cfg)) {
            JSONObject w = (JSONObject) k[2];
            String does = "bedtime".equals(k[0]) ? "The phone is locked." : "Only the basics open.";
            if (minutesOf(w.optString("from")) < 0 || minutesOf(w.optString("to")) < 0) continue;
            boolean now = ScreenTimeRules.inWindow((int[]) k[3], minutesOf(w.optString("from")), minutesOf(w.optString("to")), dow, mins);
            JSONObject brk = "schoolTime".equals(k[0]) ? cfg.optJSONObject("schoolBreak") : null;
            if (now && brk != null && mins >= minutesOf(brk.optString("from")) && mins < minutesOf(brk.optString("to"))) now = false; // lunch break
            if (first) page.put(Ui.section(this, "School and bedtime"), 22);
            first = false;
            String when = Ui.clock(this, w.optString("from")) + " to " + Ui.clock(this, w.optString("to")) + ", " + daysText(w.optJSONArray("days"));
            page.put(Ui.item(this, Ui.badge(this, "bedtime".equals(k[0]) ? R.drawable.ic_moon : R.drawable.ic_school, (String) k[1]), (String) k[1], now ? when + ". " + does : when, now ? Ui.end(this, "now") : null, null), 0);
        }

        // ---- apps with a daily limit ----
        JSONObject used = usedByApp(this);
        TreeMap<String, String[]> limited = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
        JSONObject limits = cfg == null ? null : cfg.optJSONObject("appLimits"), dayLimits = cfg == null ? null : cfg.optJSONObject("appDayLimits");
        HashSet<String> pk = new HashSet<>();
        for (JSONObject o : new JSONObject[]{limits, dayLimits}) for (Iterator<String> it = o == null ? new ArrayList<String>().iterator() : o.keys(); it.hasNext(); ) pk.add(it.next());
        for (String pkg : pk) {
            int lim = limits == null ? 0 : limits.optInt(pkg, 0);
            int v = ScreenTime.dayValue(dayLimits == null ? null : dayLimits.optJSONArray(pkg), dow);
            if (v >= 0) lim = v;
            String label = MyAppsActivity.labelOf(pm, pkg);
            if (lim > 0 && label != null) limited.put(label + "\u0000" + pkg, new String[]{pkg, String.valueOf(lim)});
        }
        if (!limited.isEmpty()) {
            page.put(Ui.section(this, "Apps with a limit"), 22);
            for (String[] e : limited.values()) page.put(limitRow(this, Ui.appIcon(this, MyAppsActivity.iconOf(pm, e[0]), false), MyAppsActivity.labelOf(pm, e[0]), used.optInt(e[0], 0), Integer.parseInt(e[1]), null, app(e[0])), 0);
        }

        // ---- apps that share one allowance ----
        JSONArray groups = cfg == null ? null : cfg.optJSONArray("groups");
        first = true;
        for (int gi = 0; groups != null && gi < groups.length(); gi++) {
            JSONObject g = groups.optJSONObject(gi);
            JSONArray apps = g == null ? null : g.optJSONArray("apps");
            if (apps == null) continue;
            int lim = g.optInt("minutes", 0), v = ScreenTime.dayValue(g.optJSONArray("days"), dow);
            if (v >= 0) lim = v;
            if (lim <= 0) continue;
            int sum = 0, named = 0;
            StringBuilder names = new StringBuilder();
            for (int i = 0; i < apps.length(); i++) {
                sum += used.optInt(apps.optString(i), 0);
                String l = MyAppsActivity.labelOf(pm, apps.optString(i));
                if (l != null && named++ < 4) names.append(names.length() == 0 ? "" : ", ").append(l);
            }
            if (named > 4) names.append(" and ").append(named - 4).append(" more");
            if (first) page.put(Ui.section(this, "Apps that share time"), 22);
            first = false;
            page.put(limitRow(this, Ui.badge(this, R.drawable.ic_apps_tile, "apps"), g.optString("name", "Group"), sum, lim, names.toString(), null), 0);
        }

        // ---- apps that only open during set hours ----
        JSONObject sched = policy.optJSONObject("schedules");
        TreeMap<String, String> hours = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
        for (Iterator<String> it = sched == null ? new ArrayList<String>().iterator() : sched.keys(); it.hasNext(); ) {
            String pkg = it.next(), label = MyAppsActivity.labelOf(pm, pkg);
            JSONObject w = sched.optJSONObject(pkg);
            if (w == null || label == null || minutesOf(w.optString("from")) < 0 || minutesOf(w.optString("to")) < 0) continue;
            hours.put(label + "\u0000" + pkg, pkg);
        }
        if (!hours.isEmpty()) {
            page.put(Ui.section(this, "Open at set hours"), 22);
            for (String pkg : hours.values()) {
                JSONObject w = sched.optJSONObject(pkg);
                boolean open = PolicyApplier.withinSchedule(w);
                page.put(Ui.item(this, Ui.appIcon(this, MyAppsActivity.iconOf(pm, pkg), !open), MyAppsActivity.labelOf(pm, pkg),
                        Ui.clock(this, w.optString("from")) + " to " + Ui.clock(this, w.optString("to")) + ", " + daysText(w.optJSONArray("days")),
                        Ui.state(this, open ? "Open" : "Locked", open ? R.drawable.ic_check : R.drawable.ic_lock_tile, open ? t.good : t.muted), app(pkg)), 0);
            }
        }

        // ---- apps opened for a while ----
        HashSet<String> seen = new HashSet<>();
        for (String key : new String[]{"appsUntil", "appsUntilLocal"}) {
            try {
                JSONObject u = new JSONObject(Agent.prefs(this).getString(key, "{}"));
                for (Iterator<String> it = u.keys(); it.hasNext(); ) {
                    String pkg = it.next();
                    if (u.optLong(pkg) <= System.currentTimeMillis() || MyAppsActivity.labelOf(pm, pkg) == null || !seen.add(pkg)) continue;
                    if (seen.size() == 1) page.put(Ui.section(this, "Open for a while"), 22);
                    page.put(Ui.item(this, Ui.appIcon(this, MyAppsActivity.iconOf(pm, pkg), false), MyAppsActivity.labelOf(pm, pkg), "Until " + Ui.time(this, u.optLong(pkg)) + ", then locked again", null, app(pkg)), 0);
                }
            } catch (Exception ignored) {
            }
        }

        // ---- every app of today ----
        JSONArray apps = rep == null || rules ? null : rep.optJSONArray("apps");
        first = true;
        for (int i = 0; apps != null && i < apps.length(); i++) {
            JSONObject o = apps.optJSONObject(i);
            if (o == null || o.optInt("m") <= 0) continue;
            String pkg = o.optString("p"), label = MyAppsActivity.labelOf(pm, pkg);
            if (first) page.put(Ui.section(this, "Used today"), 22);
            first = false;
            page.put(Ui.item(this, Ui.appIcon(this, MyAppsActivity.iconOf(pm, pkg), false), label == null ? o.optString("l") : label, null, Ui.end(this, Ui.span(o.optInt("m"))), app(pkg)), 0);
        }
        page.nav(Ui.NAV_APPS).show();
    }

    /** Opens that app's own page: when it was used. */
    private View.OnClickListener app(String pkg) {
        return v -> Page.open(this, AppUseActivity.open(this, pkg).putExtra("back", back));
    }

    /** Minutes used today by app. */
    static JSONObject usedByApp(Context c) {
        JSONObject used = new JSONObject(), rep = DayView.report(c);
        JSONArray apps = rep == null ? null : rep.optJSONArray("apps");
        for (int i = 0; apps != null && i < apps.length(); i++) {
            JSONObject o = apps.optJSONObject(i);
            if (o != null) try {
                used.put(o.optString("p"), o.optInt("m"));
            } catch (Exception ignored) {
            }
        }
        return used;
    }

    /** An app (or a group of them) with a limit: what is left of it, and a bar for what is used. */
    static View limitRow(Activity a, View lead, String name, int used, int limit, String who, View.OnClickListener press) {
        String line = used >= limit ? "Time's up, opens again tomorrow" : Ui.span(limit - used) + " left of " + Ui.span(limit);
        Ui.Row r = Ui.item(a, lead, name, who == null || who.isEmpty() ? line : line + "\n" + who, null, press);
        LinearLayout words = (LinearLayout) r.getChildAt(r.getChildCount() - 1);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = Ui.dp(a, 8);
        words.addView(Ui.limitBar(a, used, limit), lp);
        return r;
    }

    /** This app's daily limit for today in minutes: the one for this day of the week, or the usual one; 0 = none. */
    static int limitToday(JSONObject st, String pkg, int dow) {
        JSONObject limits = st == null ? null : st.optJSONObject("appLimits"), days = st == null ? null : st.optJSONObject("appDayLimits");
        int v = ScreenTime.dayValue(days == null ? null : days.optJSONArray(pkg), dow);
        return v >= 0 ? v : limits == null ? 0 : limits.optInt(pkg, 0);
    }
    /** The minutes allowed today for the whole phone: the day-of-week limit wins over the weekend one, which wins over the usual one. */
    static int dailyLimitToday(JSONObject cfg, int dow) {
        if (cfg == null) return 0;
        JSONObject only = cfg.optJSONObject("today"); // "only today" from the dashboard wins over everything
        if (only != null && DayView.day().equals(only.optString("day"))) return Math.max(0, only.optInt("limit", 0));
        int limit = cfg.optInt("dailyLimit", 0);
        int weekend = cfg.optInt("weekendLimit", 0);
        JSONArray wd = cfg.optJSONArray("weekendDays");
        for (int i = 0; weekend > 0 && wd != null && i < wd.length(); i++) if (wd.optInt(i, -1) == dow) limit = weekend;
        int today = ScreenTime.dayValue(cfg.optJSONArray("dayLimits"), dow);
        return today >= 0 ? today : limit;
    }

    static int minutesOf(String hhmm) {
        try {
            String[] p = hhmm.split(":");
            int h = Integer.parseInt(p[0].trim()), m = Integer.parseInt(p[1].trim());
            return h >= 0 && h < 24 && m >= 0 && m < 60 ? h * 60 + m : -1;
        } catch (Exception e) {
            return -1;
        }
    }

    static int[] intDays(JSONArray d) {
        int[] out = new int[d == null ? 0 : d.length()];
        for (int i = 0; i < out.length; i++) out[i] = d.optInt(i, -1);
        return out;
    }

    /** "every day", "Monday to Friday", "Saturday and Sunday", or "Mon, Wed, Fri". */
    static String daysText(JSONArray d) {
        boolean[] on = new boolean[7];
        int n = 0;
        for (int x : intDays(d)) if (x >= 0 && x < 7 && !on[x]) {
            on[x] = true;
            n++;
        }
        if (n == 0 || n == 7) return "every day";
        if (n == 5 && !on[0] && !on[6]) return "Monday to Friday";
        if (n == 2 && on[0] && on[6]) return "Saturday and Sunday";
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 7; i++) if (on[i]) sb.append(sb.length() == 0 ? "" : ", ").append(DAYS[i]);
        return sb.toString();
    }
}
