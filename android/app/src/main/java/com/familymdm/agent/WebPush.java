package com.familymdm.agent;

import android.content.Context;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

/** Notifications of websites in LockGuard Browser: their messages wait on the Raspberry Pi and are fetched over the line LockGuard already keeps to it. */
final class WebPush {
    private WebPush() {}

    private static final Uri BROWSER = Uri.parse("content://com.familymdm.web.push");
    private static final String SITES = "webPushSites"; // address id -> website

    private static JSONObject send(Context c, JSONObject body) throws Exception {
        String server = Agent.prefs(c).getString("server", null), token = Agent.prefs(c).getString("token", null);
        if (server == null || token == null) throw new IllegalStateException("Not connected to a dashboard");
        return Api.post(server + "/agent/webpush", body, token);
    }

    private static JSONObject sites(Context c) {
        try {
            return new JSONObject(Agent.prefs(c).getString(SITES, "{}"));
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    static Bundle start(Context c, String scope, String key) {
        Bundle b = new Bundle();
        try {
            JSONObject r = send(c, new JSONObject().put("op", "new").put("key", key));
            if (!r.has("endpoint")) throw new IllegalStateException(r.optBoolean("unsupported") ? "Needs the Raspberry Pi" : r.optString("error", "No address"));
            synchronized (WebPush.class) {
                Agent.prefs(c).edit().putString(SITES, sites(c).put(r.getString("id"), scope).toString()).commit();
            }
            b.putString("id", r.getString("id"));
            b.putString("endpoint", r.getString("endpoint"));
        } catch (Exception e) {
            b.putString("error", String.valueOf(e.getMessage()));
        }
        return b;
    }

    static void end(Context c, String id) {
        synchronized (WebPush.class) {
            JSONObject all = sites(c);
            all.remove(id);
            Agent.prefs(c).edit().putString(SITES, all.toString()).commit();
        }
        try {
            send(c, new JSONObject().put("op", "end").put("id", id));
        } catch (Exception ignored) {
        }
    }

    private static boolean busy, again;

    /** After a wake-up and with every check-in; nothing at all when no website may notify. */
    static void take(Context any) {
        final Context c = any.getApplicationContext();
        if (sites(c).length() == 0) return;
        synchronized (WebPush.class) {
            again = true;
            if (busy) return;
            busy = true;
        }
        new Thread(() -> {
            while (true) {
                synchronized (WebPush.class) {
                    if (!again) {
                        busy = false;
                        return;
                    }
                    again = false;
                }
                try {
                    fetch(c);
                } catch (Exception e) {
                    Log.w("WebPush", "not fetched: " + e); // they stay on the Pi until the next time
                }
            }
        }, "web-push").start();
    }

    private static void fetch(Context c) throws Exception {
        JSONArray have = new JSONArray();
        while (true) {
            JSONArray list = send(c, new JSONObject().put("op", "take").put("have", have)).optJSONArray("messages");
            if (list == null || list.length() == 0) return;
            JSONObject all = sites(c);
            have = new JSONArray();
            for (int i = 0; i < list.length(); i++) {
                JSONObject m = list.getJSONObject(i);
                String scope = all.optString(m.getString("to"), "");
                have.put(m.getString("id"));
                // A website that is closed on this phone does not get to say anything either.
                if (scope.isEmpty() || !com.familymdm.browser.Guard.check(c, scope, null).allow) continue;
                Bundle in = new Bundle();
                in.putByteArray("data", Base64.decode(m.getString("data"), Base64.DEFAULT));
                try {
                    c.getContentResolver().call(BROWSER, "push", m.getString("to"), in);
                } catch (RuntimeException e) {
                    Log.w("WebPush", "the browser did not take it: " + e);
                }
            }
        }
    }
}
