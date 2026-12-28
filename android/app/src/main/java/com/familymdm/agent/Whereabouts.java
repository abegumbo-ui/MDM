package com.familymdm.agent;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Location history: when the dashboard asks for it ("every 15/30/60 minutes"), the phone notes
 * where it is that often and sends the places with its next check-in. The dashboard keeps the
 * history and sends "arrived at / left" alerts for places you saved. Off unless switched on.
 *
 * Also the SOS button: notes "asked for help" right away, then adds where the phone is.
 */
final class Whereabouts {
    private Whereabouts() {}

    private static final String PENDING = "locPending";
    private static final int MAX_PENDING = 30;
    private static volatile boolean busy;

    static void apply(Context c, JSONObject policy) {
        Agent.prefs(c).edit().putInt("locationEvery", Math.max(0, policy.optInt("locationEvery", 0))).apply();
    }

    /** Called about once a minute (from ScreenTime's tick). */
    static void check(Context c) {
        if (busy) return;
        int every = Agent.prefs(c).getInt("locationEvery", 0);
        long now = System.currentTimeMillis();
        if (every > 0) {
            long last = Agent.prefs(c).getLong("locLast", 0);
            if (now - last >= every * 60000L || last > now) {
                Agent.prefs(c).edit().putLong("locLast", now).apply();
                fixAsync(c.getApplicationContext(), null);
                return;
            }
        }
        // A Focus time tied to a place ("School time, only at school") needs to know where the phone is: every 5 minutes. That
        // position stays on the phone (it is not added to the location history unless the history is switched on).
        if (needsPlace(c)) {
            long last = Agent.prefs(c).getLong("placeFixAt", 0);
            if (now - last >= 5 * 60000L || last > now) {
                Agent.prefs(c).edit().putLong("placeFixAt", now).apply();
                fixAsync(c.getApplicationContext(), "place");
            }
        }
    }

    // ---------- where the phone is, for rules by place ----------

    /** The saved places the Focus times refer to ({name, lat, lon, r}), sent by the dashboard as focusPlaces. */
    static void applyPlaces(Context c, JSONObject policy) {
        JSONArray p = policy.optJSONArray("focusPlaces");
        Agent.prefs(c).edit().putString("focusPlaces", p == null ? "[]" : p.toString()).apply();
    }

    private static boolean needsPlace(Context c) {
        try {
            return new JSONArray(Agent.prefs(c).getString("focusPlaces", "[]")).length() > 0;
        } catch (Exception e) {
            return false;
        }
    }

    /**
     * Is the phone at this saved place now? Judged from its last position (at most 20 minutes old), with the position's own
     * accuracy added to the place's size. False when it does not know.
     */
    static boolean atPlace(Context c, String name) {
        try {
            JSONObject fix = new JSONObject(Agent.prefs(c).getString("lastFix", "{}"));
            if (!fix.has("lat") || System.currentTimeMillis() - fix.optLong("at", 0) > 20 * 60000L) return false;
            JSONArray places = new JSONArray(Agent.prefs(c).getString("focusPlaces", "[]"));
            for (int i = 0; i < places.length(); i++) {
                JSONObject p = places.optJSONObject(i);
                if (p == null || !name.equals(p.optString("name"))) continue;
                double d = meters(fix.optDouble("lat"), fix.optDouble("lon"), p.optDouble("lat"), p.optDouble("lon"));
                return d <= p.optDouble("r", 200) + Math.min(fix.optDouble("accuracy", 0), 200);
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    static double meters(double lat1, double lon1, double lat2, double lon2) {
        double r = Math.PI / 180, a = Math.pow(Math.sin((lat2 - lat1) * r / 2), 2)
                + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.pow(Math.sin((lon2 - lon1) * r / 2), 2);
        return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(a)));
    }

    /** SOS: tell the dashboard now, then where the phone is once it has a fix. */
    static void sos(Context c) {
        final Context app = c.getApplicationContext();
        Agent.addEvent(app, "sos", "Asked for help from the phone");
        AgentService.requestSync();
        fixAsync(app, HelpTexts.ask(app) ? "sostext" : "sos");
    }

    /** "Check in": tells the parent where the phone is (not an emergency). */
    static void checkIn(Context c) {
        final Context app = c.getApplicationContext();
        new Thread(() -> {
            try {
                JSONObject fix = new JSONObject(Actions.locate(app));
                fix.put("why", "checkin");
                add(app, fix);
                Agent.addEvent(app, "checkin", "Checked in: https://maps.google.com/?q=" + fix.optDouble("lat") + "," + fix.optDouble("lon"));
            } catch (Exception e) {
                Agent.addEvent(app, "checkin", "Checked in (the phone could not find its location)");
            }
            AgentService.requestSync();
        }, "mdm-checkin").start();
    }

    private static void fixAsync(final Context c, final String reason) {
        final boolean texts = "sostext".equals(reason); // the people who are texted get the place too
        final String why = texts ? "sos" : reason;
        busy = true;
        new Thread(() -> {
            try {
                JSONObject fix = new JSONObject(Actions.locate(c));
                // Kept with the position's own time: an old "last known" position must not count as where the phone is now.
                JSONObject keep = new JSONObject(fix.toString());
                if (!keep.has("at")) keep.put("at", System.currentTimeMillis());
                Agent.prefs(c).edit().putString("lastFix", keep.toString()).apply();
                if ("place".equals(why)) {
                    QuietMode.recheck(); // a Focus time at a place may start or end now
                    return; // only for the rules on the phone: not added to the history
                }
                if (texts) HelpTexts.where(c, "https://maps.google.com/?q=" + fix.optDouble("lat") + "," + fix.optDouble("lon"));
                if (why != null) fix.put("why", why);
                add(c, fix);
                if ("sos".equals(why)) {
                    Agent.addEvent(c, "sos", "Help request location: https://maps.google.com/?q="
                            + fix.optDouble("lat") + "," + fix.optDouble("lon"));
                }
                AgentService.requestSync();
            } catch (Exception e) {
                if (texts) HelpTexts.where(c, null);
                if ("sos".equals(why)) Agent.addEvent(c, "sos", "Help request: the phone could not find its location (" + e.getMessage() + ")");
            } finally {
                busy = false;
            }
        }, "mdm-whereabouts").start();
    }

    private static synchronized void add(Context c, JSONObject fix) throws Exception {
        JSONArray list = new JSONArray(Agent.prefs(c).getString(PENDING, "[]"));
        list.put(fix);
        JSONArray out = new JSONArray();
        for (int i = Math.max(0, list.length() - MAX_PENDING); i < list.length(); i++) out.put(list.get(i));
        Agent.prefs(c).edit().putString(PENDING, out.toString()).apply();
    }

    static synchronized JSONArray peek(Context c) {
        try {
            return new JSONArray(Agent.prefs(c).getString(PENDING, "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    static synchronized void drop(Context c, int count) {
        try {
            JSONArray list = peek(c), out = new JSONArray();
            for (int i = count; i < list.length(); i++) out.put(list.get(i));
            Agent.prefs(c).edit().putString(PENDING, out.toString()).apply();
        } catch (Exception ignored) {
        }
    }
}
