package com.familymdm.agent;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * The dashboard's install queue: apps the parent sent from a Google Play link ("installApp"), and how each one is doing on
 * the phone (sent, downloading NN%, installing, installed, waiting for the parent's OK, or failed and why). The phone keeps the
 * list ("dashInstalls" in prefs, newest 15, 3 days) and sends it with every check-in as info.installQueue; it checks in a few
 * seconds after each change so the dashboard can show it live.
 */
final class DashInstalls {
    private DashInstalls() {}

    private static final String KEY = "dashInstalls";
    private static final int KEEP = 15;
    private static final long KEEP_MS = 3 * 86400_000L;
    private static long lastSync;

    /** The phone took the command: the app is about to be downloaded. */
    static synchronized void track(Context c, String cmdId, String pkg, String label, boolean approved) {
        JSONObject e = new JSONObject();
        try {
            e.put("id", cmdId == null ? "" : cmdId);
            e.put("pkg", pkg);
            e.put("label", label);
            e.put("approved", approved);
            e.put("state", "sent");
            e.put("at", System.currentTimeMillis());
        } catch (Exception ignored) {
        }
        save(c, put(load(c), e));
        sync(true);
    }

    /** From UpdateQueue: a step for an app in the list (others are ignored). */
    static synchronized void step(Context c, UpdateQueue.Item it) {
        if (c == null || it == null) return;
        JSONArray all = load(c);
        JSONObject e = find(all, it.pkg);
        if (e == null) return;
        String state;
        int pct = -1;
        switch (it.state) {
            case DOWNLOADING:
                state = "downloading";
                if (it.total > 0) pct = (int) Math.min(99, it.done * 100 / it.total);
                break;
            case INSTALLING: state = "installing"; break;
            case DONE: state = "installed"; break;
            case FAILED: state = "failed"; break;
            default: state = "sent";
        }
        // Progress is sent in steps of 10% so a big download doesn't mean a check-in every second.
        int step = pct < 0 ? -1 : pct / 10 * 10;
        if (state.equals(e.optString("state")) && step == e.optInt("pct", -1)) return;
        try {
            e.put("state", state);
            if (step >= 0) e.put("pct", step); else e.remove("pct");
            if (it.total > 0) e.put("size", it.total);
            if ("failed".equals(state)) e.put("error", it.error == null ? "it didn't install" : it.error); else e.remove("error");
            e.put("updated", System.currentTimeMillis());
        } catch (Exception ignored) {
        }
        save(c, all);
        sync(!"downloading".equals(state));
        // Android tells LockGuard about a new app a moment after it is installed, and only then is it held: report again
        // a few seconds later, so the dashboard shows "waiting for your OK" instead of "installed".
        if ("installed".equals(state)) new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(AgentService::requestSync, 4000);
    }

    /** What goes to the dashboard; an installed app still hidden is "waiting" (held for the parent's OK). */
    static synchronized JSONArray report(Context c) {
        JSONArray all = load(c);
        java.util.Set<String> hidden = Agent.getSet(c, "hidden");
        JSONArray out = new JSONArray();
        for (int i = 0; i < all.length(); i++) {
            JSONObject e = all.optJSONObject(i);
            if (e == null) continue;
            try {
                JSONObject r = new JSONObject(e.toString());
                if ("installed".equals(e.optString("state")) && hidden.contains(e.optString("pkg"))) r.put("state", "waiting");
                out.put(r);
            } catch (Exception ignored) {
            }
        }
        return out;
    }

    private static void sync(boolean now) {
        long t = System.currentTimeMillis();
        if (!now && t - lastSync < 5000) return;
        lastSync = t;
        AgentService.requestSync();
    }

    private static JSONObject find(JSONArray all, String pkg) {
        for (int i = all.length() - 1; i >= 0; i--) {
            JSONObject e = all.optJSONObject(i);
            if (e != null && pkg.equals(e.optString("pkg"))) return e;
        }
        return null;
    }

    private static JSONArray put(JSONArray all, JSONObject e) {
        JSONArray out = new JSONArray();
        long cut = System.currentTimeMillis() - KEEP_MS;
        for (int i = 0; i < all.length(); i++) {
            JSONObject o = all.optJSONObject(i);
            if (o == null || o.optLong("at") < cut || o.optString("pkg").equals(e.optString("pkg"))) continue;
            out.put(o);
        }
        out.put(e);
        JSONArray keep = new JSONArray();
        for (int i = Math.max(0, out.length() - KEEP); i < out.length(); i++) keep.put(out.opt(i));
        return keep;
    }

    private static JSONArray load(Context c) {
        try {
            return new JSONArray(Agent.prefs(c).getString(KEY, "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    private static void save(Context c, JSONArray all) {
        SharedPreferences.Editor ed = Agent.prefs(c).edit();
        ed.putString(KEY, all.toString()).apply();
    }
}
