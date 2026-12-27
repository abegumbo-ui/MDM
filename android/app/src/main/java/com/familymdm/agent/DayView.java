package com.familymdm.agent;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.text.SpannableStringBuilder;
import android.text.style.RelativeSizeSpan;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.familymdm.agent.sitepolicy.ScreenTimeRules;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Set;

/**
 * Home: a block of strong color with the one figure that matters (what is left of today's time, or how much it was), the hours of the day under
 * it, and then plain rows: how the phone is, the most used apps, what comes next, what can be asked and what was asked.
 */
final class DayView {
    private DayView() {}

    /** The hours of today, as bars or as a clock. */
    interface Hours {
        /** Minutes of the day; a window past midnight is given as its two pieces. */
        void band(int from, int to, String name);

        void set(int[] minutes, boolean grow);
    }

    /** How the phone itself is, worked out by Home. */
    static final class Status {
        /** All well; not heard from the dashboard for a while. */
        boolean good, stale;
        /** There is a dashboard to ask. */
        boolean online;
        String title, checked;
    }

    /** What was last counted, shown at once the next time Home opens while it is counted again. */
    private static int[] lastHours;
    private static String lastDay, yesterdayOf;
    private static int yesterday = -1;

    static String day() {
        return new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(new java.util.Date());
    }

    static JSONObject policy(Context c) {
        try {
            return new JSONObject(Agent.prefs(c).getString("policy", "{}"));
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    /** Today's count, or null when there is none yet (right after midnight the last one is still yesterday's). */
    static JSONObject report(Context c) {
        JSONObject r = ScreenTime.report(c);
        return r == null || !day().equals(r.optString("day")) ? null : r;
    }

    /* ---------------- the block of strong color ---------------- */

    static void hero(MainActivity a, Page page, Status st, View.OnClickListener menu) {
        Theme t = Ui.th(a);
        JSONObject cfg = policy(a).optJSONObject("screenTime"), rep = report(a);
        Calendar cal = Calendar.getInstance();
        int dow = cal.get(Calendar.DAY_OF_WEEK) - 1, hour = cal.get(Calendar.HOUR_OF_DAY);
        int used = rep == null ? 0 : rep.optInt("total", 0), daily = SchedulesActivity.dailyLimitToday(cfg, dow), left = Math.max(0, daily - used);
        boolean counting = rep == null || rep.optBoolean("ok", true);
        long extra = rep == null ? 0 : rep.optLong("extraUntil", 0);
        boolean low = daily > 0 && counting && left <= 10 && extra <= System.currentTimeMillis();
        int[] colors = low ? t.heroWarn : new int[]{t.hero, t.onHero};
        int color = colors[0], ink = colors[1], bars = color == t.hero ? t.heroBar : ink, soft = Theme.soft(ink, color);
        String called = t.look.name.isEmpty() ? "LockGuard" : t.look.name;

        LinearLayout h = new LinearLayout(a);
        h.setOrientation(LinearLayout.VERTICAL);
        h.setBackgroundColor(color);
        h.setPadding(Ui.gutter(a), 0, Ui.gutter(a), Ui.dp(a, 14));

        LinearLayout top = new LinearLayout(a);
        top.setGravity(Gravity.CENTER_VERTICAL);
        if (t.look.sign.isEmpty()) top.addView(Ui.icon(a, R.drawable.ic_mark, ink), new LinearLayout.LayoutParams(Ui.dp(a, 22), Ui.dp(a, 22)));
        else top.addView(Ui.text(a, t.look.sign, 20, false, ink));
        TextView name = Ui.oneLine(Ui.text(a, called, 17, true, ink));
        name.setLetterSpacing(-0.01f);
        LinearLayout.LayoutParams nl = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        nl.leftMargin = Ui.dp(a, 8);
        top.addView(name, nl);
        ImageView more = Ui.icon(a, R.drawable.ic_more_dots, ink);
        int p = Ui.dp(a, 12);
        more.setPadding(p, p, p, p);
        more.setContentDescription("More");
        more.setBackground(Ui.press(a, 0, 24));
        more.setOnClickListener(menu);
        LinearLayout.LayoutParams ml = new LinearLayout.LayoutParams(Ui.dp(a, 48), Ui.dp(a, 48));
        ml.rightMargin = -Ui.dp(a, 13);
        top.addView(more, ml);
        h.addView(top, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(a, 54)));

        boolean over = daily > 0 && left == 0 && counting, clock = counting && "clock".equals(t.look.chart);
        // Not counted right now: the day itself, and not a word about it (the child's screen; the dashboard tells the parent).
        final String caption = !counting ? "Today" : daily <= 0 ? "Screen time today" : over ? "Time's up for today" : "Left today";
        final CharSequence figure = counting ? figure(daily > 0 ? left : used) : new java.text.SimpleDateFormat("EEEE", java.util.Locale.getDefault()).format(new java.util.Date());
        final TextView over1 = Ui.text(a, caption, clock ? 14 : 15, false, soft), big = Ui.text(a, figure, counting ? (clock ? 40 : 64) : 36, true, ink);
        final HourClock dial = clock ? new HourClock(a, hour, ink, bars) : null;
        if (clock) {
            // The figure sits in the middle of the clock.
            int size = Math.min(Ui.dp(a, 300), a.getResources().getDisplayMetrics().widthPixels - 2 * Ui.gutter(a));
            fit(big, Math.round(size * 0.55f), 40, 20);
            over1.setGravity(Gravity.CENTER);
            big.setGravity(Gravity.CENTER);
            LinearLayout mid = new LinearLayout(a);
            mid.setOrientation(LinearLayout.VERTICAL);
            Ui.add(mid, over1, 0);
            Ui.add(mid, big, 5);
            android.widget.FrameLayout face = new android.widget.FrameLayout(a);
            face.addView(dial, new android.widget.FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            android.widget.FrameLayout.LayoutParams ml2 = new android.widget.FrameLayout.LayoutParams(Math.round(size * 0.58f), ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER);
            face.addView(mid, ml2);
            LinearLayout.LayoutParams fl = new LinearLayout.LayoutParams(size, size);
            fl.gravity = Gravity.CENTER_HORIZONTAL;
            fl.topMargin = Ui.dp(a, 2);
            h.addView(face, fl);
            dial.told = (hr, m) -> { // the hour under the finger
                over1.setText(hr < 0 ? caption : HourChart.hour(a, hr));
                big.setText(hr < 0 ? figure : figure(m));
            };
        } else {
            Ui.add(h, over1, 10);
            fit(big, a.getResources().getDisplayMetrics().widthPixels - 2 * Ui.gutter(a), 60, 32);
            big.setTranslationX(-Ui.dp(a, 2)); // the big figures have some air of their own on the left
            Ui.add(h, big, 6);
        }
        if (daily > 0 && counting) {
            Ui.Bar b = new Ui.Bar(a, 10, bars, Ui.mix(ink, color, 0.2f));
            b.set((float) used / daily, false);
            Ui.add(h, b, 14);
        }
        TextView say = Ui.text(a, "", 15, false, soft);
        say.setLineSpacing(0f, 1.12f);
        if (clock) say.setGravity(Gravity.CENTER_HORIZONTAL);
        Ui.add(h, say, daily > 0 && counting ? 12 : 8);
        final String first = !counting ? java.text.DateFormat.getDateInstance(java.text.DateFormat.LONG).format(new java.util.Date())
                : extra > System.currentTimeMillis() ? "Extra time until " + Ui.time(a, extra) + "."
                : daily > 0 ? (used == 0 ? "Nothing used yet, of " + Ui.span(daily) + "." : Ui.span(used) + " used of " + Ui.span(daily) + ".")
                : mostly(a, rep, used);
        final boolean compare = daily <= 0 && counting;
        sayIt(say, first, compare);

        final HourChart line = clock || "none".equals(t.look.chart) ? null : new HourChart(a, hour, ink, bars);
        final Hours chart = clock ? dial : line;
        if (chart != null) bands(cfg, dow, chart);
        final String today = day();
        boolean known = lastHours != null && today.equals(lastDay);
        if (chart != null) chart.set(known ? lastHours : new int[24], false);
        if (line != null) {
            line.setVisibility(counting && Agent.usageAccessOn(a) || known ? View.VISIBLE : View.GONE);
            Ui.add(h, line, 16);
        } else Ui.add(h, new View(a), 8);
        final Context app = a.getApplicationContext();
        new Thread(() -> {
            int[] hours = chart == null ? null : ScreenTime.hours(app);
            int before = today.equals(yesterdayOf) ? yesterday : ScreenTime.yesterday(app);
            a.runOnUiThread(() -> {
                yesterday = before;
                yesterdayOf = today;
                if (hours != null) {
                    boolean grow = lastHours == null || !today.equals(lastDay);
                    lastHours = hours;
                    lastDay = today;
                    if (line != null) line.setVisibility(View.VISIBLE);
                    chart.set(hours, grow);
                }
                sayIt(say, first, compare);
            });
        }, "home-hours").start();
        page.hero(h, color, called);
    }

    private static void sayIt(TextView say, String first, boolean compare) {
        say.setText(compare && yesterday > 0 && day().equals(yesterdayOf) ? first + " Yesterday it was " + Ui.span(yesterday) + "." : first);
    }

    /** "Mostly YouTube." */
    private static String mostly(Activity a, JSONObject rep, int used) {
        JSONArray apps = rep == null ? null : rep.optJSONArray("apps");
        JSONObject x = apps == null ? null : apps.optJSONObject(0), y = apps == null ? null : apps.optJSONObject(1);
        if (used <= 0 || x == null) return "Nothing yet today.";
        String one = label(a, x), two = y == null ? null : label(a, y);
        if (two == null || x.optInt("m") >= 0.4 * used) return "Mostly " + one + ".";
        return "Mostly " + one + " and " + two + ".";
    }

    private static String label(Context c, JSONObject app) {
        String l = MyAppsActivity.labelOf(c.getPackageManager(), app.optString("p"));
        return l == null ? app.optString("l") : l;
    }

    /** The hours of school and bedtime today, behind the bars. */
    static void bands(JSONObject cfg, int dow, Hours chart) {
        for (String[] k : new String[][]{{"schoolTime", "School"}, {"bedtime", "Bedtime"}}) {
            JSONObject w = cfg == null ? null : cfg.optJSONObject(k[0]);
            int from = w == null ? -1 : SchedulesActivity.minutesOf(w.optString("from")), to = w == null ? -1 : SchedulesActivity.minutesOf(w.optString("to"));
            if (from < 0 || to < 0 || from == to) continue;
            int[] days = SchedulesActivity.intDays(w.optJSONArray("days"));
            boolean today = days.length == 0, before = days.length == 0;
            for (int d : days) {
                today |= d == dow;
                before |= d == (dow + 6) % 7;
            }
            if (from < to) {
                if (today) chart.band(from, to, k[1]);
            } else {
                if (before) chart.band(0, to, k[1]); // last night's end is this morning
                if (today) chart.band(from, 1440, k[1]);
            }
        }
    }

    /** "10h 26m": big figures, units half as high. */
    private static CharSequence figure(int m) {
        SpannableStringBuilder s = new SpannableStringBuilder();
        if (m >= 60) {
            part(s, String.valueOf(m / 60), "h");
            if (m % 60 > 0) {
                int i = s.length();
                s.append(" ");
                s.setSpan(new RelativeSizeSpan(0.6f), i, s.length(), 0);
                part(s, String.valueOf(m % 60), "m");
            }
        } else part(s, String.valueOf(m), " min");
        return s;
    }

    private static void part(SpannableStringBuilder s, String number, String unit) {
        s.append(number);
        int i = s.length();
        s.append(unit);
        s.setSpan(new RelativeSizeSpan(0.5f), i, s.length(), 0);
    }

    /** Smaller when the figures would not fit on one line (a phone with very large text). */
    private static void fit(TextView v, int width, float from, float to) {
        for (float sp = from; sp >= to && android.text.Layout.getDesiredWidth(v.getText(), v.getPaint()) > width; sp -= 4) v.setTextSize(sp);
        v.setSingleLine(true);
    }

    /* ---------------- under it ---------------- */

    /** The most used apps of today, up to this many; nothing when nothing was used. */
    static void mostUsed(Activity a, Page page, int max) {
        JSONObject rep = report(a);
        JSONArray apps = rep == null ? null : rep.optJSONArray("apps");
        PackageManager pm = a.getPackageManager();
        int n = 0;
        for (int i = 0; apps != null && i < apps.length() && n < max; i++) {
            JSONObject o = apps.optJSONObject(i);
            if (o == null || o.optInt("m") <= 0) continue;
            View.OnClickListener open = v -> Page.open(a, SchedulesActivity.open(a));
            final String pkg = o.optString("p");
            if (n++ == 0) page.put(Ui.section(a, "Most used", "See all", open), 14);
            page.put(Ui.item(a, Ui.appIcon(a, MyAppsActivity.iconOf(pm, o.optString("p")), false), label(a, o), null, Ui.end(a, Ui.span(o.optInt("m"))), v -> Page.open(a, AppUseActivity.open(a, pkg).putExtra("home", true))), 0);
        }
    }

    /**
     * "Your schedule": the hours and limits the parent set, each with what it means right now. The phone first (paused apps, bedtime, school), then the apps
     * with set hours and the ones with a limit. Five at most; "See all" has every one.
     */
    static void comingUp(Activity a, Page page) {
        JSONObject policy = policy(a), cfg = policy.optJSONObject("screenTime"), used = SchedulesActivity.usedByApp(a);
        Calendar cal = Calendar.getInstance();
        int dow = cal.get(Calendar.DAY_OF_WEEK) - 1, mins = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE);
        PackageManager pm = a.getPackageManager();
        View.OnClickListener open = v -> Page.open(a, SchedulesActivity.rules(a));
        List<View> rows = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        JSONObject paused = ClosedTime.pauses(a);
        for (Iterator<String> it = paused.keys(); it.hasNext(); ) {
            String pkg = it.next();
            if (MyAppsActivity.labelOf(pm, pkg) != null && seen.add(pkg)) rows.add(appRow(a, pkg, true, "Paused", Ui.time(a, paused.optJSONObject(pkg).optLong("until"))));
        }
        for (String[] k : new String[][]{{"schoolTime", "School time"}, {"bedtime", "Bedtime"}}) {
            JSONObject w = cfg == null ? null : cfg.optJSONObject(k[0]);
            int from = w == null ? -1 : SchedulesActivity.minutesOf(w.optString("from")), to = w == null ? -1 : SchedulesActivity.minutesOf(w.optString("to"));
            if (from < 0 || to < 0 || from == to) continue;
            int[] days = SchedulesActivity.intDays(w.optJSONArray("days"));
            boolean today = days.length == 0;
            for (int d : days) today |= d == dow;
            boolean now = ScreenTimeRules.inWindow(days, from, to, dow, mins);
            String on = SchedulesActivity.daysText(w.optJSONArray("days"));
            rows.add(Ui.item(a, Ui.badge(a, "bedtime".equals(k[0]) ? R.drawable.ic_moon : R.drawable.ic_school, k[1]), k[1], Ui.clock(a, w.optString("from")) + " to " + Ui.clock(a, w.optString("to")) + ("every day".equals(on) ? "" : ", " + on),
                    now ? Ui.end(a, "now") : today && from > mins ? Ui.end(a, "in " + Ui.span(from - mins)) : null, open));
        }
        for (String key : new String[]{"appsUntil", "appsUntilLocal"}) {
            try {
                JSONObject u = new JSONObject(Agent.prefs(a).getString(key, "{}"));
                for (Iterator<String> it = u.keys(); it.hasNext(); ) {
                    String pkg = it.next();
                    if (u.optLong(pkg) > System.currentTimeMillis() && MyAppsActivity.labelOf(pm, pkg) != null && seen.add(pkg)) rows.add(appRow(a, pkg, false, "Open until " + Ui.time(a, u.optLong(pkg)), null));
                }
            } catch (Exception ignored) {
            }
        }
        JSONObject hours = policy.optJSONObject("schedules");
        for (Iterator<String> it = hours == null ? new ArrayList<String>().iterator() : hours.keys(); it.hasNext(); ) {
            String pkg = it.next();
            JSONObject w = hours.optJSONObject(pkg);
            if (w == null || MyAppsActivity.labelOf(pm, pkg) == null || !seen.add(pkg)) continue;
            boolean in = PolicyApplier.withinSchedule(w);
            String on = SchedulesActivity.daysText(w.optJSONArray("days"));
            rows.add(appRow(a, pkg, !in, Ui.clock(a, w.optString("from")) + " to " + Ui.clock(a, w.optString("to")) + ("every day".equals(on) ? "" : ", " + on), in ? "open" : "closed"));
        }
        // Limits: the one that runs out first on top.
        List<String[]> lim = new ArrayList<>();
        Set<String> names = new HashSet<>();
        for (String key : new String[]{"appLimits", "appDayLimits"}) {
            JSONObject o = cfg == null ? null : cfg.optJSONObject(key);
            for (Iterator<String> it = o == null ? new ArrayList<String>().iterator() : o.keys(); it.hasNext(); ) names.add(it.next());
        }
        for (String pkg : names) {
            int l = SchedulesActivity.limitToday(cfg, pkg, dow);
            if (l > 0 && MyAppsActivity.labelOf(pm, pkg) != null && !seen.contains(pkg)) lim.add(new String[]{pkg, String.valueOf(l), String.valueOf(Math.max(0, l - used.optInt(pkg)))});
        }
        lim.sort((x, y) -> Integer.compare(Integer.parseInt(x[2]), Integer.parseInt(y[2])));
        for (String[] x : lim) rows.add(appRow(a, x[0], "0".equals(x[2]), Ui.span(Integer.parseInt(x[1])) + " a day", "0".equals(x[2]) ? "used up" : Ui.span(Integer.parseInt(x[2])) + " left"));
        if (rows.isEmpty()) return;
        page.put(Ui.section(a, "Your schedule", "See all", open), 14);
        for (int i = 0; i < rows.size() && i < 5; i++) page.put(rows.get(i), 0);
    }

    private static View appRow(Activity a, String pkg, boolean locked, String sub, String end) {
        PackageManager pm = a.getPackageManager();
        return Ui.item(a, Ui.appIcon(a, MyAppsActivity.iconOf(pm, pkg), locked), MyAppsActivity.labelOf(pm, pkg), sub, end == null ? null : Ui.end(a, end), v -> Page.open(a, AppUseActivity.open(a, pkg).putExtra("home", true)));
    }

    /** The things asked for most, one press each. */
    static void ask(MainActivity a, Page page, boolean online) {
        List<View> tiles = new ArrayList<>();
        if (online) {
            // Only what there is to ask for: no "More time" where nothing limits it, no "An app" where none is closed.
            if (TimeRules.any(a)) tiles.add(Ui.tile(a, "More time", R.drawable.ic_schedule_tile, null, v -> openAsk(a, "time")));
            if (AskRules.someApp(a)) tiles.add(Ui.tile(a, "An app", R.drawable.ic_apps_tile, null, v -> openAsk(a, "app")));
            if (AskRules.sites(a)) tiles.add(Ui.tile(a, "A website", R.drawable.ic_browser_tile, null, v -> openAsk(a, "site")));
            tiles.add(Ui.tile(a, "Message", R.drawable.ic_message_tile, null, v -> openAsk(a, "write")));
        }
        if (UserActivity.menuOn(a, "codes") && (UnlockCode.isSet(a) || UnlockCode.siteCodesPossible(a)))
            tiles.add(Ui.tile(a, "I have a code", R.drawable.ic_key, null, v -> openAsk(a, "code")));
        if (tiles.isEmpty()) return;
        page.put(Ui.section(a, online ? "Ask your parent" : "Open something"), 14);
        page.put(Ui.tiles(a, tiles), 6);
    }

    /** What was asked in the last day, with the answer when there is one. */
    static void requests(Activity a, Page page, Runnable changed) {
        JSONArray asked = AskLog.list(a);
        int shown = 0;
        for (int i = 0; i < asked.length() && shown < 3; i++) {
            JSONObject o = asked.optJSONObject(i);
            if (o == null) continue;
            if (shown++ == 0) page.put(Ui.section(a, "Your requests"), 18);
            page.put(askLine(a, o, changed), 0);
        }
    }

    /** "Chrome", when it was asked, and "Allowed" or "No"; one that still waits can be taken back. changed: draws the page again. */
    static View askLine(Activity a, JSONObject o, Runnable changed) {
        Theme t = Ui.th(a);
        final String what = o.optString("w"), key = o.optString("k"), when = AskLog.when(o.optLong("at"));
        int s = o.optInt("s");
        if (s != AskLog.WAITING) return Ui.item(a, null, what, s == AskLog.YES && !o.optString("f").isEmpty() ? Character.toUpperCase(o.optString("f").charAt(0)) + o.optString("f").substring(1) : when, s == AskLog.YES ? Ui.state(a, "Allowed", R.drawable.ic_check, t.good) : Ui.state(a, "No", R.drawable.ic_close, t.error), null);
        android.widget.TextView no = key.isEmpty() ? null : Ui.small(a, "Cancel", false, v -> {
            Requests.cancel(a, key, what);
            changed.run();
        });
        if (no != null) no.setContentDescription("Cancel the request for " + what);
        return Ui.item(a, null, what, "Waiting, asked " + when, no, null);
    }

    static void openAsk(Activity a, String what) {
        a.startActivity(new Intent(a, UserActivity.class).putExtra(UserActivity.EXTRA_DO, what));
        a.overridePendingTransition(R.anim.tab_in, R.anim.stay);
    }
}
