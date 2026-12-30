package com.familymdm.agent;

import android.app.Activity;
import android.content.Context;
import android.graphics.Color;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;

/**
 * An app that is closed for a time and opens again by itself: paused by the parent for some minutes, outside its hours, out of time for today, or
 * school time. Why, since when and until when, in words and as a countdown for its page (AppBlockedActivity).
 */
final class ClosedTime {
    /** The color of the page of an app that opens again by itself. */
    static final int BLACK = 0xFF0C0C0E;

    final String title, text;
    final long from, until;

    private ClosedTime(String title, String text, long from, long until) {
        this.title = title;
        this.text = text;
        this.from = from;
        this.until = until;
    }

    /* ---------------- paused by the parent ---------------- */

    /** {package: {until, from}} of the pauses that are still going. */
    static JSONObject pauses(Context c) {
        JSONObject out = new JSONObject();
        try {
            JSONObject all = DayView.policy(c).optJSONObject("appPauses");
            long now = System.currentTimeMillis();
            for (java.util.Iterator<String> it = all == null ? new java.util.ArrayList<String>().iterator() : all.keys(); it.hasNext(); ) {
                String p = it.next();
                if (all.optJSONObject(p) != null && all.optJSONObject(p).optLong("until") > now) out.put(p, all.optJSONObject(p));
            }
        } catch (Exception ignored) {
        }
        return out;
    }

    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static final Object END = new Object();

    /** Opens the paused apps again the moment the first pause is over (not at the next look around, which can be half a minute later). */
    static void wakeAtEnd(Context context) {
        final Context c = context.getApplicationContext();
        MAIN.removeCallbacksAndMessages(END);
        long first = Long.MAX_VALUE;
        JSONObject all = pauses(c);
        for (java.util.Iterator<String> it = all.keys(); it.hasNext(); ) first = Math.min(first, all.optJSONObject(it.next()).optLong("until"));
        if (first == Long.MAX_VALUE) return;
        MAIN.postAtTime(() -> new Thread(() -> PolicyApplier.applyStored(c), "pause-over").start(), END,
                SystemClock.uptimeMillis() + Math.max(200, first - System.currentTimeMillis() + 300));
    }

    /* ---------------- why ---------------- */

    /** Why this app is closed for now, or null when it is not closed by the clock. */
    static ClosedTime of(Context c, String pkg, String label) {
        if (pkg == null || !Protection.scheduleLocked(c, pkg)) return null;
        try {
            long now = System.currentTimeMillis();
            JSONObject policy = DayView.policy(c), pause = pauses(c).optJSONObject(pkg);
            if (pause != null) {
                long from = pause.optLong("from"), until = pause.optLong("until");
                int m = (int) Math.max(1, Math.round((until - from) / 60000.0));
                return new ClosedTime("Time for a break", "You have been on " + label + " for a while. Take a breather: " + Requests.words(m) + " without it. It opens again by itself.", from, until);
            }
            JSONObject schedules = policy.optJSONObject("schedules"), w = schedules == null ? null : schedules.optJSONObject(pkg);
            if (w != null && !PolicyApplier.withinSchedule(w)) {
                long opens = edge(w, true, now), closed = edge(w, false, now);
                String days = SchedulesActivity.daysText(w.optJSONArray("days"));
                if (AskRules.byGroup(c, pkg)) {
                    long ask = AskRules.askEnd(c, pkg);
                    return new ClosedTime("Your time is up for the day", "You can use " + label + " again at " + Ui.clock(c, w.optString("from")) + "."
                            + (ask > 0 && AskRules.app(c, pkg) ? " You can ask for more time until " + Ui.time(c, ask) + "." : ""), closed, opens);
                }
                return new ClosedTime(label + " is closed now", "It can be used from " + Ui.clock(c, w.optString("from")) + " to " + Ui.clock(c, w.optString("to"))
                        + ("every day".equals(days) ? " every day." : ", " + days + "."), closed, opens);
            }
            Calendar cal = Calendar.getInstance();
            int dow = cal.get(Calendar.DAY_OF_WEEK) - 1;
            cal.set(Calendar.HOUR_OF_DAY, 0);
            cal.set(Calendar.MINUTE, 0);
            cal.set(Calendar.SECOND, 0);
            cal.set(Calendar.MILLISECOND, 0);
            long midnight = cal.getTimeInMillis();
            JSONObject st = policy.optJSONObject("screenTime");
            int limit = SchedulesActivity.limitToday(st, pkg, dow);
            boolean usedUp = limit > 0 && SchedulesActivity.usedByApp(c).optInt(pkg, 0) >= limit;
            JSONObject school = ScreenTime.at(st, "schoolTime", dow, Calendar.getInstance().get(Calendar.HOUR_OF_DAY) * 60 + Calendar.getInstance().get(Calendar.MINUTE));
            if (!usedUp && school != null && Agent.prefs(c).getBoolean("schoolNow", false)) {
                long from = midnight + SchedulesActivity.minutesOf(school.optString("from")) * 60_000L, until = midnight + SchedulesActivity.minutesOf(school.optString("to")) * 60_000L;
                if (until <= now) until += 86400_000L;
                return new ClosedTime("It's school time", label + " opens again after school.", from, until);
            }
            cal.add(Calendar.DAY_OF_MONTH, 1);
            return new ClosedTime("That's it for today", limit > 0 ? "You used your " + Requests.words(limit) + " of " + label + ". Tomorrow you get new time." : "Today's time for " + label + " is used up. Tomorrow you get new time.",
                    0, cal.getTimeInMillis());
        } catch (Exception e) {
            return null;
        }
    }

    /** opens: when these hours begin next. Else when they ended last (0: not in the last week). */
    private static long edge(JSONObject w, boolean opens, long now) {
        int at = SchedulesActivity.minutesOf(w.optString(opens ? "from" : "to")), from = SchedulesActivity.minutesOf(w.optString("from"));
        if (at < 0 || from < 0) return 0;
        boolean overnight = !opens && at <= from; // it ends on the day after the one it belongs to
        JSONArray days = w.optJSONArray("days");
        for (int d = 0; d <= 8; d++) {
            Calendar c = Calendar.getInstance();
            c.add(Calendar.DAY_OF_MONTH, opens ? d : -d);
            c.set(Calendar.HOUR_OF_DAY, at / 60);
            c.set(Calendar.MINUTE, at % 60);
            c.set(Calendar.SECOND, 0);
            c.set(Calendar.MILLISECOND, 0);
            long t = c.getTimeInMillis();
            int day = (c.get(Calendar.DAY_OF_WEEK) - 1 + (overnight ? 6 : 0)) % 7;
            boolean that = false;
            for (int x : SchedulesActivity.intDays(days)) that |= x == day;
            if (that && (opens ? t > now : t <= now)) return t;
        }
        return 0;
    }

    /* ---------------- the countdown ---------------- */

    /** "9:41", large, when it is over, and a line that fills up. Goes on by itself while it is on the screen. */
    View countdown(Context a, Stage s) {
        final LinearLayout box = new LinearLayout(a);
        box.setOrientation(LinearLayout.VERTICAL);
        final TextView left = Ui.text(a, "", 64, true, s.ink);
        left.setFontFeatureSettings("tnum");
        left.setIncludeFontPadding(false);
        // As large as fits on one line: "9:41", but also "1 day 10:14:22".
        left.setMaxLines(1);
        left.setGravity(Gravity.BOTTOM | Gravity.START);
        left.setAutoSizeTextTypeUniformWithConfiguration(24, 64, 1, android.util.TypedValue.COMPLEX_UNIT_SP);
        box.addView(left, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Math.round(android.util.TypedValue.applyDimension(android.util.TypedValue.COMPLEX_UNIT_SP, 74, a.getResources().getDisplayMetrics()))));
        boolean today = android.text.format.DateUtils.isToday(until);
        String when = until - System.currentTimeMillis() > 86400_000L ? new java.text.SimpleDateFormat("EEEE", java.util.Locale.getDefault()).format(new java.util.Date(until)) + " at " : "";
        String end = !today && when.isEmpty() && midnight(until) ? "midnight" : when + Ui.time(a, until);
        TextView word = Ui.text(a, "until it opens, " + (when.isEmpty() ? "at " : "") + end, 15, false, s.soft(0.66f));
        Ui.add(box, word, 6);
        final FrameLayout track = new FrameLayout(a);
        track.setBackground(Ui.shape(s.soft(0.16f), Ui.dp(a, 3), 0, 0));
        final View done = new View(a);
        done.setBackground(Ui.shape(s.ink, Ui.dp(a, 3), 0, 0));
        track.addView(done, new FrameLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, Gravity.START));
        if (from > 0 && from < until) {
            LinearLayout.LayoutParams tl = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(a, 6));
            tl.topMargin = Ui.dp(a, 20);
            box.addView(track, tl);
        }
        final Runnable tick = new Runnable() {
            @Override
            public void run() {
                long now = System.currentTimeMillis(), rest = Math.max(0, until - now);
                left.setText(words(rest));
                left.setContentDescription("Opens in " + spoken(rest));
                int w = track.getWidth();
                if (w > 0) {
                    done.getLayoutParams().width = (int) (w * Math.min(1f, Math.max(0f, (now - from) / (float) (until - from))));
                    done.requestLayout();
                }
                left.removeCallbacks(this);
                if (left.isAttachedToWindow() && rest > 0) left.postDelayed(this, w > 0 ? 1000 - now % 1000 : 60);
            }
        };
        left.addOnAttachStateChangeListener(new View.OnAttachStateChangeListener() {
            @Override
            public void onViewAttachedToWindow(View v) {
                tick.run();
            }

            @Override
            public void onViewDetachedFromWindow(View v) {
                left.removeCallbacks(tick);
            }
        });
        left.setText(words(Math.max(0, until - System.currentTimeMillis())));
        return box;
    }

    private static boolean midnight(long t) {
        Calendar c = Calendar.getInstance();
        c.setTimeInMillis(t);
        return c.get(Calendar.HOUR_OF_DAY) == 0 && c.get(Calendar.MINUTE) == 0;
    }

    /** "9:41", "3:12:08", "1 day 10:14:22". */
    static String words(long ms) {
        long s = (ms + 999) / 1000, h = s / 3600;
        if (h >= 24) return h / 24 + (h < 48 ? " day " : " days ") + String.format(java.util.Locale.US, "%d:%02d:%02d", h % 24, s / 60 % 60, s % 60);
        return h > 0 ? String.format(java.util.Locale.US, "%d:%02d:%02d", h, s / 60 % 60, s % 60) : String.format(java.util.Locale.US, "%d:%02d", s / 60, s % 60);
    }

    private static String spoken(long ms) {
        int m = (int) (ms / 60_000);
        return m < 1 ? "less than a minute" : Requests.words(m);
    }
}
