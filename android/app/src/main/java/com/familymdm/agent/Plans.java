package com.familymdm.agent;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.Locale;

/**
 * Things the parent planned ahead, usually by typing to the dashboard's assistant: "open the Play Store every
 * Thursday at 2 PM for an hour", "lock the phone tomorrow at 9 PM". The policy carries the list ("plans"); the
 * phone keeps it and runs each one itself on time, so it works with no internet at that moment.
 *
 * A plan: {id, on, days:[0-6, Sunday=0] or date:"YYYY-MM-DD" (once), at:"HH:MM", type, seconds, minutes, pkg, label}.
 * Types: openStore, closeStore, addTime, lock, unlock, allowApp. A plan runs once per day it is due, at most
 * 15 minutes late (the phone was off or asleep); a timed one that starts late ends at the planned time anyway.
 */
final class Plans {
    private Plans() {}

    private static final long LATE_MS = 15 * 60_000L;

    /** From the policy: keep the list, so it runs on time even offline. */
    static void keep(Context c, JSONObject policy) {
        JSONArray a = policy.optJSONArray("plans");
        // When a scheduled setting (applied in the rules themselves) next starts or ends: the phone asks again right then.
        Agent.prefs(c).edit().putString("plans", a == null ? "[]" : a.toString()).putLong("plansResyncAt", policy.optLong("resyncAt", 0)).apply();
    }

    /** Every 30 seconds (FilterGuard): runs what is due now. */
    static void check(Context c) {
        try {
            SharedPreferences p = Agent.prefs(c);
            long resync = p.getLong("plansResyncAt", 0);
            if (resync > 0 && System.currentTimeMillis() >= resync) {
                p.edit().putLong("plansResyncAt", 0).apply();
                AgentService.requestSync();
            }
            JSONArray list = new JSONArray(p.getString("plans", "[]"));
            if (list.length() == 0) return;
            JSONObject done = new JSONObject(p.getString("plansDone", "{}"));
            long now = System.currentTimeMillis();
            boolean changed = false;
            for (int i = 0; i < list.length(); i++) {
                JSONObject plan = list.optJSONObject(i);
                if (plan == null || !plan.optBoolean("on", true) || "setting".equals(plan.optString("type"))) continue;
                long due = dueToday(plan, now);
                if (due <= 0 || now < due || now - due > LATE_MS) continue;
                String key = plan.optString("id") + "@" + due;
                if (done.has(key)) continue;
                done.put(key, now);
                changed = true;
                String msg;
                try {
                    msg = run(c, plan, now - due);
                } catch (Exception e) {
                    msg = "couldn't run: " + e.getMessage();
                }
                Agent.addEvent(c, "plan", "Planned: " + plan.optString("label", plan.optString("type")) + " (" + msg + ")");
            }
            if (changed) {
                // Keep only the last few days of "already ran" marks.
                for (java.util.Iterator<String> it = done.keys(); it.hasNext(); ) {
                    if (now - done.optLong(it.next()) > 3 * 86_400_000L) it.remove();
                }
                p.edit().putString("plansDone", done.toString()).apply();
                AgentService.requestSync();
            }
        } catch (Exception ignored) {
        }
    }

    /**
     * The latest time this plan was due today at or before now (local time), or 0. With "every" (minutes) it repeats
     * from "at" until "until" (HH:MM, default end of day); "from"/"to" (YYYY-MM-DD) limit it to those dates.
     */
    static long dueToday(JSONObject plan, long now) {
        long first = firstToday(plan, now);
        if (first <= 0) return 0;
        int every = plan.optInt("every", 0);
        if (every <= 0) return first;
        if (now < first) return first;
        long end = first;
        String until = plan.optString("until", "23:59");
        if (until.matches("\\d{1,2}:\\d{2}")) {
            Calendar e = Calendar.getInstance();
            e.setTimeInMillis(first);
            String[] u = until.split(":");
            e.set(Calendar.HOUR_OF_DAY, Integer.parseInt(u[0]));
            e.set(Calendar.MINUTE, Integer.parseInt(u[1]));
            end = e.getTimeInMillis();
        }
        long step = every * 60_000L;
        long k = (now - first) / step;
        long due = first + k * step;
        return due <= end ? due : 0;
    }

    private static long firstToday(JSONObject plan, long now) {
        String at = plan.optString("at", "");
        if (!at.matches("\\d{1,2}:\\d{2}")) return 0;
        String[] hm = at.split(":");
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(now);
        String date = plan.optString("date", "");
        String today = String.format(Locale.US, "%04d-%02d-%02d", cal.get(Calendar.YEAR), cal.get(Calendar.MONTH) + 1, cal.get(Calendar.DAY_OF_MONTH));
        String from = plan.optString("from", ""), to = plan.optString("to", "");
        if (!from.isEmpty() && today.compareTo(from) < 0) return 0;
        if (!to.isEmpty() && today.compareTo(to) > 0) return 0;
        if (!date.isEmpty()) {
            if (!date.equals(today)) return 0;
        } else {
            JSONArray days = plan.optJSONArray("days");
            int dow = cal.get(Calendar.DAY_OF_WEEK) - 1; // Sunday = 0
            boolean match = days == null || days.length() == 0;
            for (int i = 0; days != null && i < days.length(); i++) if (days.optInt(i, -1) == dow) match = true;
            if (!match) return 0;
        }
        cal.set(Calendar.HOUR_OF_DAY, Integer.parseInt(hm[0]));
        cal.set(Calendar.MINUTE, Integer.parseInt(hm[1]));
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        return cal.getTimeInMillis();
    }

    private static String run(Context c, JSONObject plan, long lateMs) {
        String type = plan.optString("type");
        long seconds = plan.optLong("seconds", plan.optInt("minutes", 0) * 60L);
        long leftMs = seconds > 0 ? Math.max(60_000L, seconds * 1000L - lateMs) : 0;
        int leftMin = (int) Math.max(1, (leftMs + 59_999) / 60_000);
        switch (type) {
            case "openStore":
                StoreAccess.startMs(c, seconds > 0 ? leftMs : 0, "planned by your parent");
                return seconds > 0 ? "open for " + Requests.words(leftMin) : "open until closed";
            case "closeStore":
                StoreAccess.stop(c, "planned by your parent");
                return "closed";
            case "addTime":
                ScreenTime.grant(c, Math.max(1, plan.optInt("minutes", (int) (seconds / 60))), "planned by your parent");
                return "extra time given";
            case "lock":
                return Actions.lock(c, seconds > 0 ? leftMin : 0, plan.optString("message", ""));
            case "unlock":
                return Actions.unlock(c);
            case "allowApp": {
                String pkg = plan.optString("pkg", "");
                if (pkg.isEmpty()) return "no app";
                PolicyApplier.applyOverride(c, pkg, "allow");
                if (seconds > 0) Requests.allowLocallyFor(c, pkg, leftMin);
                return "allowed" + (seconds > 0 ? " for " + Requests.words(leftMin) : "");
            }
            default:
                return "unknown kind of plan";
        }
    }
}
