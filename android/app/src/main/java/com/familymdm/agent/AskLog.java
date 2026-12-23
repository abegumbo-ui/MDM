package com.familymdm.agent;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

/** What was asked from this phone and what the parent answered, for the Ask screen and Home. Newest first, the last 20. */
final class AskLog {
    private AskLog() {}

    static final int WAITING = 0, YES = 1, NO = 2;
    private static final long WAIT_MS = 3 * 24 * 3600_000L; // after three days without an answer it is not shown as waiting any more

    static synchronized void asked(Context c, String what) {
        if (what == null || what.trim().isEmpty()) return;
        try {
            JSONArray old = list(c), out = new JSONArray();
            out.put(new JSONObject().put("w", what.trim()).put("at", System.currentTimeMillis()).put("s", WAITING));
            for (int i = 0; i < old.length() && out.length() < 20; i++) {
                JSONObject o = old.getJSONObject(i);
                if (o.optInt("s") == WAITING && same(o.optString("w"), what)) continue; // asked again
                out.put(o);
            }
            Agent.prefs(c).edit().putString("askLog", out.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    static synchronized void answered(Context c, String what, boolean yes) {
        try {
            JSONArray all = list(c);
            JSONObject hit = null;
            for (int i = 0; i < all.length() && hit == null; i++) if (all.getJSONObject(i).optInt("s") == WAITING && same(all.getJSONObject(i).optString("w"), what)) hit = all.getJSONObject(i);
            if (hit != null) hit.put("s", yes ? YES : NO).put("at", System.currentTimeMillis());
            else {
                JSONArray out = new JSONArray().put(new JSONObject().put("w", what).put("at", System.currentTimeMillis()).put("s", yes ? YES : NO));
                for (int i = 0; i < all.length() && out.length() < 20; i++) out.put(all.get(i));
                all = out;
            }
            Agent.prefs(c).edit().putString("askLog", all.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    static synchronized JSONArray list(Context c) {
        try {
            return new JSONArray(Agent.prefs(c).getString("askLog", "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    static boolean waiting(JSONObject o) {
        return o.optInt("s") == WAITING && System.currentTimeMillis() - o.optLong("at") < WAIT_MS;
    }

    /** "www.nasa.gov/kids" and "nasa.gov", "Chrome" and "Chrome (app)": the same thing. */
    private static boolean same(String a, String b) {
        String x = plain(a), y = plain(b);
        return !x.isEmpty() && !y.isEmpty() && (x.equals(y) || x.contains(y) || y.contains(x));
    }

    private static String plain(String s) {
        return s == null ? "" : s.toLowerCase(java.util.Locale.ROOT).replaceAll("^https?://", "").replaceAll("^(www|m)\\.", "").replaceAll("/+$", "").trim();
    }

    /** "5 minutes ago", "yesterday", "Dec 21". */
    static String when(long at) {
        if (System.currentTimeMillis() - at < 60_000) return "just now";
        return android.text.format.DateUtils.getRelativeTimeSpanString(at, System.currentTimeMillis(), android.text.format.DateUtils.MINUTE_IN_MILLIS,
                android.text.format.DateUtils.FORMAT_ABBREV_RELATIVE).toString();
    }
}
