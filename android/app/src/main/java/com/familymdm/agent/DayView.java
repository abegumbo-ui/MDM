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

/** Home's main part: how much time is left today in big figures, the day as a bar, what comes next, and what was asked. */
final class DayView {
    private DayView() {}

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

        // The one figure that matters.
        TextView big = new TextView(a);
        big.setText(daily > 0 ? time(left) : time(used));
        big.setTextSize(52);
        big.setTypeface(android.graphics.Typeface.create("sans-serif-light", android.graphics.Typeface.NORMAL));
        big.setTextColor(daily > 0 && left == 0 ? t.error : t.text);
        big.setIncludeFontPadding(false);
        big.setLetterSpacing(-0.02f);
        Ui.add(into, big, 0);
        TextView under = Ui.body(a, daily > 0 ? (left == 0 ? "Your screen time is used up. It starts again tomorrow." : "left today, of " + Requests.words(daily)) : "on the phone today", true);
        under.setTextSize(16);
        Ui.add(into, under, 6);
        if (daily > 0) Ui.add(into, bar(a, used, daily, 6), 16);

        // The day: bedtime and school.
        DayBar day = new DayBar(a, mins);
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
            int color = "bedtime".equals(k[0]) ? t.accent : mix(t.accent, t.surfaceHigh);
            if (from < to) {
                if (today) day.add(from, to, color);
            } else {
                if (yesterday) day.add(0, to, color); // last night's end is this morning
                if (today) day.add(from, 1440, color);
            }
            if (ScreenTimeRules.inWindow(days, from, to, dow, mins)) next.add(0, new String[] {k[1] + " now", "until " + AppBlockedActivity.clock12(w.optString("to"))});
            else if (today && from > mins) next.add(new String[] {k[1], "at " + AppBlockedActivity.clock12(w.optString("from")) + ", in " + Requests.words(from - mins)});
        }
        if (!day.empty()) Ui.add(into, day, 36);
        for (String[] n : next) Ui.add(into, line(a, n[0], n[1], t.text, v -> a.startActivity(SchedulesActivity.open(a))), 10);

        // What runs low, what is open for a while, what was asked: the short list there already was, without the phone's own time and windows.
        boolean first = true;
        for (String[] s : SchedulesActivity.today(a)) {
            if (s[0].contains("screen time left") || s[0].startsWith("Screen time is used") || s[0].startsWith("Bedtime") || s[0].startsWith("School time") || s[0].contains("waiting")) continue;
            Ui.add(into, line(a, s[0], s[1].substring(0, 1).toLowerCase(java.util.Locale.ROOT) + s[1].substring(1), t.text, v -> a.startActivity(MyAppsActivity.open(a))), first ? 18 : 10);
            first = false;
        }
        JSONArray asked = AskLog.list(a);
        int shown = 0;
        for (int i = 0; i < asked.length() && shown < 3; i++) {
            JSONObject o = asked.optJSONObject(i);
            if (o == null) continue;
            boolean fresh = System.currentTimeMillis() - o.optLong("at") < 12 * 3600_000L;
            if (!AskLog.waiting(o) && !(fresh && o.optInt("s") != AskLog.WAITING)) continue;
            if (shown++ == 0) Ui.add(into, Ui.sectionLabel(a, "You asked for"), 32);
            Ui.add(into, askLine(a, o), 10);
        }
    }

    /** "Chrome    Waiting" / "Allowed" / "No". */
    static View askLine(Activity a, JSONObject o) {
        Theme t = Ui.th(a);
        int s = o.optInt("s");
        String state = s == AskLog.YES ? "Allowed" : s == AskLog.NO ? "No" : AskLog.waiting(o) ? "Waiting" : "No answer";
        return line(a, o.optString("w"), state + " · " + AskLog.when(o.optLong("at")), s == AskLog.YES ? t.good : s == AskLog.NO ? t.error : t.muted, null);
    }

    /** One line: what on the left, its state on the right. */
    static View line(Activity a, String what, String state, int stateColor, View.OnClickListener l) {
        LinearLayout r = new LinearLayout(a);
        r.setGravity(Gravity.CENTER_VERTICAL);
        r.setMinimumHeight(Ui.dp(a, 32));
        TextView w = Ui.body(a, what, false);
        w.setTextSize(16);
        w.setSingleLine(true);
        w.setEllipsize(android.text.TextUtils.TruncateAt.END);
        r.addView(w, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        TextView s = Ui.body(a, state, true);
        s.setTextSize(15);
        s.setTextColor(stateColor == Ui.th(a).text ? Ui.th(a).muted : stateColor);
        s.setPadding(Ui.dp(a, 12), 0, 0, 0);
        r.addView(s);
        if (l != null) r.setOnClickListener(l);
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

    /** "1 h 20 min", "45 min". */
    private static String time(int m) {
        return m >= 60 ? m / 60 + " h" + (m % 60 > 0 ? " " + m % 60 + " min" : "") : m + " min";
    }

    private static int mix(int x, int y) {
        int r = 0xFF;
        for (int s = 16; s >= 0; s -= 8) r = (r << 8) | ((((x >> s) & 255) + ((y >> s) & 255)) / 2);
        return r;
    }

    /** Opens Ask. */
    static void openAsk(Activity a) {
        a.startActivity(new Intent(a, UserActivity.class));
        a.overridePendingTransition(0, 0);
    }
}
