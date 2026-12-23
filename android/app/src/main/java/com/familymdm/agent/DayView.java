package com.familymdm.agent;

import android.app.Activity;
import android.content.Intent;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.familymdm.agent.sitepolicy.ScreenTimeRules;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;

/** Home's main part: today's screen time with the hours and the most used apps, what comes next today, and what was asked. */
final class DayView {
    private DayView() {}

    /** The hours last counted, shown at once the next time Home opens while they are counted again. */
    private static int[] lastHours;
    private static String lastHoursDay;

    private static String today() {
        return new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(new java.util.Date());
    }

    static void fill(Activity a, LinearLayout into) {
        into.removeAllViews();
        Theme t = Ui.th(a);
        JSONObject cfg = null;
        try {
            cfg = new JSONObject(Agent.prefs(a).getString("policy", "{}")).optJSONObject("screenTime");
        } catch (Exception ignored) {
        }
        Calendar cal = Calendar.getInstance();
        int dow = cal.get(Calendar.DAY_OF_WEEK) - 1, mins = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE);
        JSONObject rep = ScreenTime.report(a);
        int used = rep == null ? 0 : rep.optInt("total", 0), daily = SchedulesActivity.dailyLimitToday(cfg, dow), left = Math.max(0, daily - used);

        // ---- screen time: the figure, the hours, the apps ----
        LinearLayout card = Ui.card(a, into);
        card.setPadding(0, Ui.dp(a, 18), 0, Ui.dp(a, 6));
        card.setClipToOutline(true);
        LinearLayout top = new LinearLayout(a);
        top.setOrientation(LinearLayout.VERTICAL);
        top.setPadding(Ui.dp(a, 20), 0, Ui.dp(a, 20), 0);
        card.addView(top);
        TextView what = Ui.sectionLabel(a, daily > 0 && left > 0 ? "Screen time left today" : "Screen time today");
        what.setPadding(0, 0, 0, 0);
        top.addView(what);
        TextView big = new TextView(a);
        big.setText(figure(daily > 0 ? left : used, daily > 0 && left == 0 ? t.error : t.text, t.muted));
        big.setTypeface(Ui.MEDIUM);
        big.setIncludeFontPadding(false);
        Ui.add(top, big, 6);
        if (daily > 0) {
            Ui.add(top, Ui.body(a, left == 0 ? "Used up. It starts again tomorrow." : Requests.words(used) + " used of " + Requests.words(daily), true), 6);
            Ui.add(top, bar(a, used, daily, 8), 14);
        }
        final LinearLayout chart = new LinearLayout(a);
        chart.setOrientation(LinearLayout.VERTICAL);
        Ui.add(top, chart, 0);
        final int hour = cal.get(Calendar.HOUR_OF_DAY);
        final String day = today();
        if (lastHours != null && day.equals(lastHoursDay)) showHours(a, chart, lastHours, hour);
        new Thread(() -> {
            int[] h = ScreenTime.hours(a.getApplicationContext());
            if (h == null) return;
            a.runOnUiThread(() -> {
                lastHours = h;
                lastHoursDay = day;
                showHours(a, chart, h, hour);
            });
        }).start();
        JSONArray apps = rep == null ? null : rep.optJSONArray("apps");
        int most = 0;
        for (int i = 0; apps != null && i < apps.length(); i++) if (apps.optJSONObject(i) != null) most = Math.max(most, apps.optJSONObject(i).optInt("m"));
        android.content.pm.PackageManager pm = a.getPackageManager();
        LinearLayout list = new LinearLayout(a);
        list.setOrientation(LinearLayout.VERTICAL);
        for (int i = 0; apps != null && i < apps.length() && list.getChildCount() < 4; i++) {
            JSONObject o = apps.optJSONObject(i);
            if (o == null || o.optInt("m") <= 0) continue;
            String label = MyAppsActivity.labelOf(pm, o.optString("p"));
            if (label == null) label = o.optString("l");
            list.addView(appRow(a, pm, o.optString("p"), label, o.optInt("m"), most));
        }
        if (list.getChildCount() > 0) {
            Ui.add(card, list, 10);
            card.setOnClickListener(v -> a.startActivity(SchedulesActivity.open(a)));
        } else card.setPadding(0, Ui.dp(a, 18), 0, Ui.dp(a, 20));

        // ---- ask for something ----
        actions(a, into);

        // ---- the rest of today: bedtime, school, what runs low ----
        DayBar bar = new DayBar(a, mins);
        java.util.List<String[]> next = new java.util.ArrayList<>();
        for (String[] k : new String[][] {{"schoolTime", "School time"}, {"bedtime", "Bedtime"}}) {
            JSONObject w = cfg == null ? null : cfg.optJSONObject(k[0]);
            int from = w == null ? -1 : SchedulesActivity.minutesOf(w.optString("from")), to = w == null ? -1 : SchedulesActivity.minutesOf(w.optString("to"));
            if (from < 0 || to < 0 || from == to) continue;
            int[] days = SchedulesActivity.intDays(w.optJSONArray("days"));
            boolean today = days.length == 0, yesterday = days.length == 0;
            for (int d : days) {
                today |= d == dow;
                yesterday |= d == (dow + 6) % 7;
            }
            int color = "bedtime".equals(k[0]) ? t.accent : HourChart.mix(t.accent, t.surfaceHigh, 0.45f);
            if (from < to) {
                if (today) bar.add(from, to, color);
            } else {
                if (yesterday) bar.add(0, to, color); // last night's end is this morning
                if (today) bar.add(from, 1440, color);
            }
            if (ScreenTimeRules.inWindow(days, from, to, dow, mins)) next.add(0, new String[] {k[1], "Now, until " + AppBlockedActivity.clock12(w.optString("to"))});
            else if (today && from > mins) next.add(new String[] {k[1], AppBlockedActivity.clock12(w.optString("from")) + ", in " + Requests.words(from - mins)});
        }
        for (String[] s : SchedulesActivity.today(a)) {
            if (s[0].contains("screen time left") || s[0].startsWith("Screen time is used") || s[0].startsWith("Bedtime") || s[0].startsWith("School time") || s[0].contains("waiting")) continue;
            next.add(new String[] {s[0], s[1]});
        }
        if (!bar.empty() || !next.isEmpty()) {
            Ui.add(into, Ui.sectionLabel(a, "Coming up"), 28);
            if (!bar.empty()) {
                Ui.Row r = Ui.row(a, null);
                r.setPadding(Ui.dp(a, 20), Ui.dp(a, 18), Ui.dp(a, 20), Ui.dp(a, 12));
                r.addView(bar, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
                Ui.add(into, r, 10);
            }
            for (String[] n : next) Ui.add(into, line(a, n[0], n[1], t.text, v -> a.startActivity(SchedulesActivity.open(a))), 10);
        }

        // ---- what was asked ----
        JSONArray asked = AskLog.list(a);
        int shown = 0;
        for (int i = 0; i < asked.length() && shown < 3; i++) {
            JSONObject o = asked.optJSONObject(i);
            if (o == null) continue;
            boolean fresh = System.currentTimeMillis() - o.optLong("at") < 12 * 3600_000L;
            if (!AskLog.waiting(o) && !(fresh && o.optInt("s") != AskLog.WAITING)) continue;
            if (shown++ == 0) Ui.add(into, Ui.sectionLabel(a, "Your requests"), 28);
            Ui.add(into, askLine(a, o), 10);
        }
    }

    /** The four things asked for most, as round buttons. */
    private static void actions(Activity a, LinearLayout into) {
        if (Agent.standalone(a) || Agent.prefs(a).getString("token", null) == null) return;
        LinearLayout row = new LinearLayout(a);
        java.util.List<View> all = new java.util.ArrayList<>();
        if (UserActivity.menuOn(a, "app")) all.add(Ui.roundAction(a, "App", R.drawable.ic_apps_tile, v -> openAsk(a, "app")));
        if (UserActivity.menuOn(a, "site")) all.add(Ui.roundAction(a, "Website", R.drawable.ic_browser_tile, v -> openAsk(a, "site")));
        all.add(Ui.roundAction(a, "More time", R.drawable.ic_schedule_tile, v -> openAsk(a, "time")));
        all.add(Ui.roundAction(a, "Message", R.drawable.ic_message_tile, v -> openAsk(a, null)));
        for (View v : all) row.addView(v, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        Ui.add(into, Ui.sectionLabel(a, "Ask your parent"), 28);
        Ui.add(into, row, 14);
    }

    private static void showHours(Activity a, LinearLayout chart, int[] hours, int nowHour) {
        chart.removeAllViews();
        int sum = 0;
        for (int m : hours) sum += m;
        if (sum > 0) Ui.add(chart, new HourChart(a, hours, nowHour), 20);
    }

    /** An app of today: its icon, name, how long, and a thin bar against the most used one. */
    private static View appRow(Activity a, android.content.pm.PackageManager pm, String pkg, String label, int minutes, int most) {
        Theme t = Ui.th(a);
        LinearLayout r = new LinearLayout(a);
        r.setGravity(Gravity.CENTER_VERTICAL);
        r.setPadding(Ui.dp(a, 20), Ui.dp(a, 9), Ui.dp(a, 20), Ui.dp(a, 9));
        android.widget.ImageView icon = new android.widget.ImageView(a);
        android.graphics.drawable.Drawable d = MyAppsActivity.iconOf(pm, pkg);
        if (d != null) icon.setImageDrawable(d);
        r.addView(icon, new LinearLayout.LayoutParams(Ui.dp(a, 36), Ui.dp(a, 36)));
        LinearLayout w = new LinearLayout(a);
        w.setOrientation(LinearLayout.VERTICAL);
        LinearLayout head = new LinearLayout(a);
        TextView name = Ui.body(a, label, false);
        name.setTextSize(15);
        name.setSingleLine(true);
        name.setEllipsize(android.text.TextUtils.TruncateAt.END);
        head.addView(name, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        TextView time = Ui.body(a, time(minutes), true);
        time.setPadding(Ui.dp(a, 10), 0, 0, 0);
        head.addView(time);
        w.addView(head);
        LinearLayout track = new LinearLayout(a);
        View fill = new View(a);
        fill.setBackground(Ui.shape(HourChart.mix(t.accent, t.surface, t.light ? 0.45f : 0.6f), Ui.dp(a, 4), 0, 0));
        float f = Math.max(0.02f, (float) minutes / Math.max(1, most));
        track.addView(fill, new LinearLayout.LayoutParams(0, Ui.dp(a, 4), f));
        track.addView(new View(a), new LinearLayout.LayoutParams(0, Ui.dp(a, 4), 1f - f));
        Ui.add(w, track, 6);
        LinearLayout.LayoutParams wl = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        wl.leftMargin = Ui.dp(a, 14);
        r.addView(w, wl);
        return r;
    }

    /** "10h 26m": big figures, small units. */
    private static CharSequence figure(int m, int ink, int soft) {
        android.text.SpannableStringBuilder s = new android.text.SpannableStringBuilder();
        String[][] parts = m >= 60 ? (m % 60 == 0 ? new String[][] {{"" + m / 60, m / 60 == 1 ? " hour" : " hours"}} : new String[][] {{"" + m / 60, "h  "}, {"" + m % 60, "m"}}) : new String[][] {{"" + m, " min"}};
        for (String[] p : parts) {
            int i = s.length();
            s.append(p[0]);
            s.setSpan(new android.text.style.AbsoluteSizeSpan(46, true), i, s.length(), 0);
            s.setSpan(new android.text.style.ForegroundColorSpan(ink), i, s.length(), 0);
            int j = s.length();
            s.append(p[1]);
            s.setSpan(new android.text.style.AbsoluteSizeSpan(22, true), j, s.length(), 0);
            s.setSpan(new android.text.style.ForegroundColorSpan(soft), j, s.length(), 0);
        }
        return s;
    }

    /** "Chrome" with "Waiting", "Allowed" or "No" beside it and when it was asked under it. */
    static View askLine(Activity a, JSONObject o) {
        Theme t = Ui.th(a);
        int s = o.optInt("s");
        Ui.Row r = Ui.row(a, null);
        LinearLayout w = Ui.words(a, o.optString("w"), AskLog.when(o.optLong("at")));
        TextView name = (TextView) w.getChildAt(0);
        name.setMaxLines(2);
        name.setEllipsize(android.text.TextUtils.TruncateAt.END);
        r.addView(w, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        TextView b = s == AskLog.YES ? Ui.badge(a, "Allowed", t.goodContainer, t.good) : s == AskLog.NO ? Ui.badge(a, "Not allowed", t.dangerContainer, t.error)
                : AskLog.waiting(o) ? Ui.badge(a, "Waiting", t.warnContainer, t.warn) : Ui.badge(a, "No answer", t.surfaceHigh, t.muted);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.leftMargin = Ui.dp(a, 12);
        r.addView(b, lp);
        return r;
    }

    /** One row: what, and its state under it. */
    static View line(Activity a, String what, String state, int stateColor, View.OnClickListener l) {
        Ui.Row r = Ui.row(a, l);
        r.addView(Ui.words(a, what, state), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        if (l != null) r.addView(Ui.chevron(a));
        return r;
    }

    static View bar(Activity a, int used, int limit, int high) {
        Theme t = Ui.th(a);
        float f = limit <= 0 ? 0f : Math.min(1f, (float) used / limit);
        LinearLayout track = new LinearLayout(a);
        track.setBackground(Ui.shape(t.surfaceHigh, Ui.dp(a, high), 0, 0));
        View fill = new View(a);
        fill.setBackground(Ui.shape(used >= limit ? t.error : t.accent, Ui.dp(a, high), 0, 0));
        track.addView(fill, new LinearLayout.LayoutParams(0, Ui.dp(a, high), f));
        track.addView(new View(a), new LinearLayout.LayoutParams(0, Ui.dp(a, high), 1f - f));
        return track;
    }

    /** "1h 20m", "45 min". */
    private static String time(int m) {
        return m >= 60 ? m / 60 + "h" + (m % 60 > 0 ? " " + m % 60 + "m" : "") : m + " min";
    }

    /** Opens Ask. */
    static void openAsk(Activity a, String what) {
        a.startActivity(new Intent(a, UserActivity.class).putExtra(UserActivity.EXTRA_DO, what));
        a.overridePendingTransition(0, 0);
    }
}
