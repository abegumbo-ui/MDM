package com.familymdm.agent;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * One app: how long it was used, in which hours and from when to when, today and on the days before, and the time rules it has. Opened by
 * pressing an app on Home or on the Screen time page. It only shows; when its time is limited, or it is closed, there is one button to ask.
 */
public class AppUseActivity extends Screen implements Ui.SubPage {
    /** Today, yesterday and the days before, to choose from. */
    static View days(Context c, int chosen, java.util.function.IntConsumer pick) {
        List<TextView> chips = new ArrayList<>();
        SimpleDateFormat week = new SimpleDateFormat("EEE", Locale.getDefault());
        for (int i = 0; i < DAYS; i++) {
            final int day = i;
            chips.add(Ui.chip(c, i == 0 ? "Today" : i == 1 ? "Yesterday" : week.format(AppTimes.start(i).getTime()), i == chosen, v -> pick.accept(day)));
        }
        View line = Ui.chipLine(c, chips);
        // The chosen day stays in sight when the page is drawn again.
        if (chosen > 1) line.addOnLayoutChangeListener(new View.OnLayoutChangeListener() {
            @Override
            public void onLayoutChange(View v, int l, int t, int r, int b, int ol, int ot, int or, int ob) {
                v.removeOnLayoutChangeListener(this);
                TextView on = chips.get(chosen);
                v.scrollTo(Math.max(0, on.getLeft() - ((r - l) - on.getWidth()) / 2), 0);
            }
        });
        return line;
    }

    /** "today", "yesterday", "Monday, Dec 21". */
    static String dayName(int day) {
        return day == 0 ? "today" : day == 1 ? "yesterday" : new SimpleDateFormat("EEEE, MMM d", Locale.getDefault()).format(AppTimes.start(day).getTime());
    }

    static Intent open(Context c, String pkg) {
        return new Intent(c, AppUseActivity.class).putExtra("pkg", pkg);
    }

    static final int DAYS = 7;
    private int back;
    private String pkg;
    /** What was looked up, so that going between days does not count again. Today is counted anew each time the page opens. */
    private final Map<Integer, AppTimes.Day> known = new HashMap<>();

    @Override
    protected void onCreate(android.os.Bundle saved) {
        super.onCreate(saved);
        back = Math.max(0, Math.min(DAYS - 1, saved != null ? saved.getInt("back") : getIntent().getIntExtra("back", 0)));
    }

    @Override
    protected void onSaveInstanceState(android.os.Bundle out) {
        super.onSaveInstanceState(out);
        out.putInt("back", back);
    }

    @Override
    protected void onResume() {
        super.onResume();
        pkg = getIntent().getStringExtra("pkg");
        if (pkg == null) {
            finish();
            return;
        }
        build();
        load(back);
    }

    @Override
    public void finish() {
        super.finish();
        Page.closing(this);
    }

    private void load(final int day) {
        if (day > 0 && known.containsKey(day)) return;
        final Context app = getApplicationContext();
        new Thread(() -> {
            AppTimes.Day d = AppTimes.day(app, pkg, day);
            runOnUiThread(() -> {
                known.put(day, d);
                if (day == back && !isFinishing()) build();
            });
        }, "app-times").start();
    }

    private void pick(int day) {
        back = day;
        build();
        load(day);
    }

    private void build() {
        PackageManager pm = getPackageManager();
        Theme t = Ui.th(this);
        String l = MyAppsActivity.labelOf(pm, pkg);
        final String label = l == null ? pkg : l;
        Page page = new Page(this).back().title(label);
        AppTimes.Day d = known.get(back);
        JSONObject policy = DayView.policy(this), cfg = policy.optJSONObject("screenTime"), used = SchedulesActivity.usedByApp(this);
        int dow = Calendar.getInstance().get(Calendar.DAY_OF_WEEK) - 1, counted = used.optInt(pkg, 0);
        // Today's figure is never smaller than the one Home shows.
        int minutes = Math.max(back == 0 ? counted : 0, d == null ? 0 : d.minutes);
        final boolean closed = Protection.crashes(this, pkg) || Agent.getSet(this, "hidden").contains(pkg) || Agent.getSet(this, "heldSuspend").contains(pkg);

        LinearLayout top = new LinearLayout(this);
        top.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout.LayoutParams il = new LinearLayout.LayoutParams(Ui.dp(this, 52), Ui.dp(this, 52));
        il.rightMargin = Ui.dp(this, 16);
        top.addView(Ui.appIcon(this, MyAppsActivity.iconOf(pm, pkg), closed), il);
        LinearLayout words = new LinearLayout(this);
        words.setOrientation(LinearLayout.VERTICAL);
        words.addView(Ui.text(this, d == null && minutes == 0 ? "…" : Ui.span(minutes), 28, true, t.text));
        words.addView(Ui.text(this, dayName(back), 15, false, t.muted));
        top.addView(words, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        page.put(top, 4);

        page.put(days(this, back, this::pick), 18);

        HourChart chart = new HourChart(this, back == 0 ? Calendar.getInstance().get(Calendar.HOUR_OF_DAY) : 24, t.text, t.data);
        chart.set(d == null ? new int[24] : d.hours, false);
        page.put(chart, 18);
        if (d != null) when(page, d);

        // ---- its limits ----
        List<View> rules = new ArrayList<>();
        int limit = SchedulesActivity.limitToday(cfg, pkg, dow);
        if (limit > 0) rules.add(SchedulesActivity.limitRow(this, Ui.badge(this, R.drawable.ic_schedule_tile, "limit"), "Time each day", counted, limit, null, null));
        JSONObject g = TimeRules.group(cfg, pkg);
        if (g != null) {
            int lim = g.optInt("minutes", 0), v = ScreenTime.dayValue(g.optJSONArray("days"), dow), sum = 0;
            if (v >= 0) lim = v;
            JSONArray apps = g.optJSONArray("apps");
            for (int i = 0; apps != null && i < apps.length(); i++) sum += used.optInt(apps.optString(i), 0);
            if (lim > 0) rules.add(SchedulesActivity.limitRow(this, Ui.badge(this, R.drawable.ic_apps_tile, "apps"), "Shared: " + g.optString("name", "Group"), sum, lim, null, null));
        }
        JSONObject hours = policy.optJSONObject("schedules"), w = hours == null ? null : hours.optJSONObject(pkg);
        if (w != null && SchedulesActivity.minutesOf(w.optString("from")) >= 0 && SchedulesActivity.minutesOf(w.optString("to")) >= 0)
            rules.add(Ui.item(this, Ui.badge(this, R.drawable.ic_schedule_tile, "time"), Ui.clock(this, w.optString("from")) + " to " + Ui.clock(this, w.optString("to")),
                    "Opens " + SchedulesActivity.daysText(w.optJSONArray("days")), null, null));
        if (!rules.isEmpty()) {
            page.put(Ui.section(this, "Limits"), 22);
            for (View r : rules) page.put(r, 0);
        }

        // ---- asking, when there is something to ask for ----
        boolean online = !Agent.standalone(this) && Agent.prefs(this).getString("token", null) != null;
        if (online && closed && UserActivity.menuOn(this, "app"))
            page.put(Ui.button(this, MyAppsActivity.asked(this, pkg) ? "Asked" : "Ask to open it", Ui.TONAL,
                    v -> AskBox.popup(this, close -> AskBox.app(this, pkg, label, true, null, close), this::build)), 24);
        else if (online && !closed && TimeRules.app(this, pkg))
            page.put(Ui.button(this, AskLog.waitingFor(this, "time") != null ? "Asked" : "Ask for more time", Ui.TONAL,
                    v -> AskBox.popup(this, close -> AskBox.time(this, close), this::build)), 24);
        page.nav(getIntent().getBooleanExtra("home", false) ? Ui.NAV_HOME : Ui.NAV_APPS).show();
    }

    /** From when to when, the latest first. */
    private void when(Page page, AppTimes.Day d) {
        int shown = 0;
        long most = 0;
        for (long[] x : d.times) most = Math.max(most, x[2]);
        long least = most >= 30_000L ? 30_000L : 0; // a glance of a few seconds only when there was nothing more
        for (int i = d.times.size() - 1; i >= 0 && shown < 60; i--) {
            long[] x = d.times.get(i);
            if (x[2] < least) continue;
            if (shown++ == 0) page.put(Ui.section(this, "When"), 18);
            boolean now = back == 0 && i == d.times.size() - 1 && System.currentTimeMillis() - x[1] < 60_000L;
            String from = Ui.time(this, x[0]), to = now ? "now" : Ui.time(this, x[1]);
            page.put(Ui.item(this, null, from.equals(to) ? from : from + " to " + to, null, Ui.end(this, x[2] < 60_000L ? "under 1 min" : Ui.span((int) Math.round(x[2] / 60_000d))), null), 0);
        }
        if (shown == 0) page.put(Ui.note(this, d.unknown ? "The phone keeps no record of that day any more." : back == 0 ? "Not used yet today." : "Not used that day."), 14);
    }
}
