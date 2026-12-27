package com.familymdm.agent;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationManager;
import android.content.Context;
import android.widget.LinearLayout;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.Iterator;

/**
 * Asking for a site or an app for a set time, the parent's answer on the phone, and apps allowed for a while.
 *
 *  - pickTime: "For how long?" (Always, 15 minutes ... Rest of today) before a request is sent; the dashboard shows it and offers
 *    "Allow for 1 hour (what they asked)".
 *  - showAnswers: the dashboard keeps its answers (requestAnswers in the check-in reply); each new one becomes a notification,
 *    "Approved: reddit.com" or "Not approved: ...".
 *  - appsUntil: an app the parent allowed for a while (policy appsUntil, package -> end time) is hidden again on time by the
 *    phone itself (checked every 30 seconds by FilterGuard), without waiting for the next check-in, and a check-in is asked for.
 */
final class Requests {
    private Requests() {}

    interface Picked {
        void minutes(int m);
    }

    private static final String[] LABELS = {"Always", "15 minutes", "30 minutes", "1 hour", "2 hours", "Rest of today"};
    private static final int[] MINUTES = {0, 15, 30, 60, 120, -1};

    /** Minutes until midnight, at least 1. */
    static int restOfToday() {
        Calendar now = Calendar.getInstance();
        int left = 24 * 60 - (now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE));
        return Math.max(1, left);
    }

    /** "For how long?" then picked.minutes(0 = always, or the minutes). Cancel sends nothing. */
    private static final String[] CHIP_LABELS = {"Always", "15 min", "30 min", "1 hour", "2 hours", "Today"};

    /**
     * "For how long?" as a row of chips inside the same sheet (instead of a second pop-up). chosen[0] holds the minutes
     * picked (0 = always, -1 = rest of today); use minutesOf(chosen[0]) when sending.
     */
    static android.view.View timeChips(Activity a, int[] chosen) {
        LinearLayout box = new LinearLayout(a);
        box.setOrientation(LinearLayout.VERTICAL);
        box.addView(Ui.sectionLabel(a, "For how long?"));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lp.topMargin = Ui.dp(a, 10);
        box.addView(chips(a, CHIP_LABELS, MINUTES, chosen), lp);
        return box;
    }

    /** Lengths of time to choose from, as chips; chosen[0] holds the minutes picked. */
    static android.view.View minuteChips(Activity a, int[] minutes, int[] chosen) {
        String[] labels = new String[minutes.length];
        for (int i = 0; i < labels.length; i++) labels[i] = Ui.span(minutes[i]);
        return chips(a, labels, minutes, chosen);
    }

    /** One of these, as chips; chosen[0] holds its value. */
    static android.view.View chips(Activity a, String[] labels, int[] values, int[] chosen) {
        java.util.List<android.widget.TextView> all = new java.util.ArrayList<>();
        for (int i = 0; i < labels.length; i++) {
            final int m = values[i];
            all.add(Ui.chip(a, labels[i], m == chosen[0], v -> {
                chosen[0] = m;
                for (int k = 0; k < all.size(); k++) Ui.paintChip(all.get(k), values[k] == m);
            }));
        }
        return Ui.wrapRow(a, all);
    }

    /** A chip's value as minutes to send: rest of today becomes the minutes left until midnight. */
    static int minutesOf(int chip) {
        return chip < 0 ? restOfToday() : chip;
    }

    /** The "For how long?" sheet on screen now: a second one never opens over it (quick double taps stacked them, one request each). */
    private static java.lang.ref.WeakReference<Sheet> picking;

    static void pickTime(Activity a, String what, Picked picked) {
        Sheet open = picking == null ? null : picking.get();
        if (open != null && open.isShowing()) return;
        final boolean[] done = {false};
        Sheet s = Ui.alertDialog(a)
                .setTitle("For how long?")
                .setItems(LABELS, (d, which) -> {
                    if (done[0]) return; // one answer per sheet
                    done[0] = true;
                    picked.minutes(MINUTES[which] < 0 ? restOfToday() : MINUTES[which]);
                })
                .setNegativeButton("Cancel", null)
                .create();
        picking = new java.lang.ref.WeakReference<>(s);
        s.show();
    }

    private static final String[] LABELS_TIMED = {"15 minutes", "30 minutes", "1 hour", "2 hours", "Rest of today"};
    private static final int[] MINUTES_TIMED = {15, 30, 60, 120, -1};

    /** The same choice without "Always" (the parent's "Allow for a while" on the Administrator screen). */
    static void pickTimeNoAlways(Activity a, Picked picked) {
        Ui.alertDialog(a)
                .setTitle("Allow for how long?")
                .setItems(LABELS_TIMED, (d, which) -> picked.minutes(MINUTES_TIMED[which] < 0 ? restOfToday() : MINUTES_TIMED[which]))
                .setNegativeButton("Cancel", null)
                .show();
    }

    /** The parent allowed an app on the phone (master code) for a while: when the time is up, the phone's own override goes back to Block. */
    static void allowLocallyFor(Context c, String pkg, int minutes) {
        try {
            android.content.SharedPreferences p = Agent.prefs(c);
            JSONObject u = new JSONObject(p.getString("appsUntilLocal", "{}"));
            u.put(pkg, System.currentTimeMillis() + minutes * 60_000L);
            p.edit().putString("appsUntilLocal", u.toString()).apply();
            Agent.addEvent(c, "local", "Master code on phone: allowed " + pkg + " for " + words(minutes));
        } catch (Exception ignored) {
        }
    }

    /** Allowed or blocked for good on the phone: no timer left on it. */
    static void clearLocal(Context c, String pkg) {
        try {
            android.content.SharedPreferences p = Agent.prefs(c);
            JSONObject u = new JSONObject(p.getString("appsUntilLocal", "{}"));
            if (u.remove(pkg) != null) p.edit().putString("appsUntilLocal", u.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    /** "1 hour", "2 h 30 min", "45 minutes". */
    static String words(int m) {
        if (m <= 0) return "";
        int h = m / 60, r = m % 60;
        if (h == 0) return r + (r == 1 ? " minute" : " minutes");
        String hs = h == 1 ? "1 hour" : h + " hours";
        return r == 0 ? hs : h + " h " + r + " min";
    }

    /* ---------------- taken back ---------------- */

    /** The child does not need it any more: gone here at once, and on the dashboard with the next check-in. key: see Agent.requestKey. */
    static void cancel(Context c, String key, String what) {
        AskLog.remove(c, key);
        Agent.cancelRequest(c, key);
        String pkg = key.startsWith("app:") ? key.substring(4) : "store".equals(key) ? StoreAccess.PKG : null;
        if (pkg != null) Agent.prefs(c).edit().remove("askedApp." + pkg).remove("askedEnd." + pkg).apply();
        if (key.startsWith("install:")) HeldInstalls.drop(c, key.substring(8)); // the app file that waited with it
        Agent.addEvent(c, "request", "Took back the request: " + what);
        AgentService.requestSync();
        Say.it(c, "Taken back. Your parent does not see it any more.", true);
    }

    /* ---------------- the parent's answers ---------------- */

    /** After a check-in: a notification for each answer not shown yet. */
    static void showAnswers(Context c, JSONObject reply) {
        JSONArray arr = reply == null ? null : reply.optJSONArray("requestAnswers");
        if (arr == null) return;
        android.content.SharedPreferences p = Agent.prefs(c);
        if (arr.length() == 0) {
            // No answers yet: whichever comes from now on is news. (The very first answer on a new phone was taken for an old one and never shown.)
            if (p.getLong("requestAnswersSeen", 0) == 0) p.edit().putLong("requestAnswersSeen", 1).apply();
            return;
        }
        long seen = p.getLong("requestAnswersSeen", 0);
        if (seen == 0) {
            // First time with this version: answers from before are old news, not shown.
            long max = 0;
            for (int i = 0; i < arr.length(); i++) max = Math.max(max, arr.optJSONObject(i) == null ? 0 : arr.optJSONObject(i).optLong("at"));
            p.edit().putLong("requestAnswersSeen", Math.max(1, max)).apply();
            return;
        }
        long newest = seen;
        boolean anyNew = false;
        for (int i = 0; i < arr.length(); i++) {
            if (arr.optJSONObject(i) != null && arr.optJSONObject(i).optLong("at") > seen) anyNew = true;
        }
        if (anyNew) {
            // The parent answered: apps asked for may be asked for again.
            android.content.SharedPreferences.Editor ed = p.edit();
            for (String k : p.getAll().keySet()) if (k.startsWith("askedApp.") || k.startsWith("askedEnd.")) ed.remove(k);
            ed.apply();
        }
        for (int i = 0; i < arr.length(); i++) {
            JSONObject a = arr.optJSONObject(i);
            if (a == null || a.optLong("at") <= seen) continue;
            newest = Math.max(newest, a.optLong("at"));
            boolean ok = a.optBoolean("ok");
            String what = a.optString("what", "");
            String span = ok ? span(c, a) : "";
            notify(c, (int) (a.optLong("at") % 100000), !ok ? "Request not approved" : a.optLong("until") > 0 || a.optInt("minutes") > 0 ? "Approved " + span : "Request approved",
                    !ok ? "Your parent said no to " + what + "." : "more screen time".equals(what) && a.optInt("minutes") > 0 ? "You have " + words(a.optInt("minutes")) + " more."
                            : what + " is allowed " + (span.isEmpty() ? "now" : span) + ". It may take a minute to open.");
            AskLog.answered(c, what, ok, span);
            Agent.addEvent(c, "request", (ok ? "Approved: " : "Not approved: ") + what + (span.isEmpty() ? "" : " (" + span + ")"));
        }
        if (newest != seen) p.edit().putLong("requestAnswersSeen", newest).apply();
    }

    /** For how long it was approved: "for 1 hour, until 8:08 PM", "for 15 minutes", "from now on"; empty when the dashboard did not say. */
    private static String span(Context c, JSONObject a) {
        long until = a.optLong("until"), from = a.optLong("at");
        if (until > from) {
            boolean today = android.text.format.DateUtils.isToday(until);
            String end = (today ? "" : new java.text.SimpleDateFormat(until - from < 6 * 86400_000L ? "EEEE " : "MMM d, ", java.util.Locale.getDefault()).format(new java.util.Date(until)))
                    + android.text.format.DateFormat.getTimeFormat(c).format(new java.util.Date(until));
            int m = (int) Math.round((until - from) / 60000.0);
            if (m >= 60 && m % 60 >= 58) m += 60 - m % 60; // the answer comes a moment after the time began
            if (m > 60 && m % 60 <= 2) m -= m % 60;
            return (m > 0 && m < 48 * 60 ? "for " + words(m) + ", " : "") + "until " + end;
        }
        int m = a.optInt("minutes");
        return m > 0 ? "for " + words(m) : a.optBoolean("always") ? "from now on" : "";
    }

    private static void notify(Context c, int id, String title, String text) {
        try {
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            NoBadge.install(nm, "answers", "Answers to your requests", NotificationManager.IMPORTANCE_DEFAULT);
            nm.notify(7000 + id, new Notification.Builder(c, "answers")
                    .setContentTitle(title)
                    .setContentText(text)
                    .setStyle(new Notification.BigTextStyle().bigText(text))
                    .setSmallIcon(R.drawable.ic_shield)
                    .setAutoCancel(true)
                    .build());
        } catch (Exception ignored) {
        }
    }

    /* ---------------- apps allowed for a while ---------------- */

    /** Allowed on the phone for a while (Administrator screen or the user code): at the end it is hidden again and the phone's own allow is dropped. */
    private static void checkLocal(Context c) {
        try {
            android.content.SharedPreferences p = Agent.prefs(c);
            JSONObject u = new JSONObject(p.getString("appsUntilLocal", "{}"));
            if (u.length() == 0) return;
            long now = System.currentTimeMillis();
            java.util.List<String> done = new java.util.ArrayList<>();
            for (Iterator<String> it = u.keys(); it.hasNext(); ) {
                String pkg = it.next();
                if (u.optLong(pkg) <= now) done.add(pkg);
            }
            if (done.isEmpty()) return;
            for (String pkg : done) {
                u.remove(pkg);
                // Hidden again now, and the phone's own "allow" is taken away, so the dashboard's rule for the app counts again.
                try {
                    if (!keptInPlace(c, pkg)) {
                        Agent.dpm(c).setApplicationHidden(Agent.admin(c), pkg, true);
                        java.util.Set<String> hidden = Agent.getSet(c, "hidden");
                        hidden.add(pkg);
                        Agent.putSet(c, "hidden", hidden);
                    }
                } catch (Exception ignored) {
                }
                Agent.setOverride(c, pkg, null);
                Agent.addEvent(c, "hide", "Time is up, blocked again: " + pkg);
            }
            p.edit().putString("appsUntilLocal", u.toString()).apply();
            AgentService.requestSync();
        } catch (Exception ignored) {
        }
    }

    /** Says that the time an app was allowed for is over: it closed without a word, and looked like a fault. */
    private static void over(Context c, String pkg) {
        String label = MyAppsActivity.labelOf(c.getPackageManager(), pkg);
        if (label == null) try {
            label = String.valueOf(c.getPackageManager().getApplicationLabel(c.getPackageManager().getApplicationInfo(pkg, android.content.pm.PackageManager.MATCH_UNINSTALLED_PACKAGES)));
        } catch (Exception e) {
            label = "An app";
        }
        notify(c, 90_000 + Math.abs(pkg.hashCode() % 9000), label + " is closed again", "It was allowed for a while, and that time is over. You can ask for it again.");
    }

    /** "Blocked apps keep their place": closed again by freezing it, so that its icon stays where it is. False when it has to be hidden. */
    private static boolean keptInPlace(Context c, String pkg) {
        JSONObject policy = DayView.policy(c);
        JSONArray back = policy.optJSONArray("appsBack"); // it was locked with our page before it was allowed for a while
        boolean page = false;
        for (int i = 0; back != null && i < back.length(); i++) page |= pkg.equals(back.optString(i));
        if (!page && !policy.optBoolean("keepPlace", false) || StoreAccess.PKG.equals(pkg)) return false;
        String all = Agent.prefs(c).getString("crashApps", "");
        if (!java.util.Arrays.asList(all.split(",")).contains(pkg)) Agent.prefs(c).edit().putString("crashApps", all.isEmpty() ? pkg : all + "," + pkg).apply();
        Protection.holdSuspended(c);
        java.util.Set<String> one = new java.util.HashSet<>();
        one.add(pkg);
        BlockAccessibilityService.shutIfOpen(one);
        return Agent.getSet(c, "heldSuspend").contains(pkg);
    }

    /** From the policy: which apps are allowed only until a set time. */
    static void keepAppsUntil(Context c, JSONObject policy) {
        JSONObject u = policy.optJSONObject("appsUntil");
        Agent.prefs(c).edit().putString("appsUntil", u == null ? "{}" : u.toString()).apply();
    }

    /** Every 30 seconds: an app whose time is up is hidden again now, and the dashboard is asked for the new policy. */
    static void checkAppsUntil(Context c) {
        checkLocal(c);
        HeldInstalls.expire(c);
        try {
            android.content.SharedPreferences p = Agent.prefs(c);
            JSONObject u = new JSONObject(p.getString("appsUntil", "{}"));
            if (u.length() == 0) return;
            long now = System.currentTimeMillis();
            boolean changed = false;
            android.app.admin.DevicePolicyManager dpm = Agent.dpm(c);
            boolean owner = dpm.isDeviceOwnerApp(c.getPackageName());
            for (Iterator<String> it = u.keys(); it.hasNext(); ) {
                String pkg = it.next();
                if (u.optLong(pkg) > now) continue;
                it.remove();
                changed = true;
                if (owner) {
                    try {
                        if (!keptInPlace(c, pkg)) dpm.setApplicationHidden(Agent.admin(c), pkg, true);
                    } catch (Exception ignored) {
                    }
                }
                Agent.addEvent(c, "hide", "Time is up, blocked again: " + pkg);
                over(c, pkg);
            }
            if (changed) {
                p.edit().putString("appsUntil", u.toString()).apply();
                AgentService.requestSync();
            }
        } catch (Exception ignored) {
        }
    }
}
