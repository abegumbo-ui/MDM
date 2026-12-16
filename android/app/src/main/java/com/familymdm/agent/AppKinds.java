package com.familymdm.agent;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * What kind of app each installed app is, as Google Play files it ("COMMUNICATION", "SOCIAL", "GAME_ACTION"...).
 * Looked up by the phone itself (our own Play client, no account), a few dozen apps per request, at most twice a day,
 * and kept, so Abe on the dashboard can act on "block all his messaging apps" or "which of his apps are games".
 * Apps Play doesn't have are remembered as unknown ("") so they aren't asked about again and again.
 */
final class AppKinds {
    private AppKinds() {}

    private static final String PREFS = "appKinds";
    private static volatile boolean running;

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** Play's category id for this app, "" when unknown, null when not looked up yet. */
    static String get(Context c, String pkg) {
        return prefs(c).getString("k:" + pkg, null);
    }

    /** Looks up the apps not known yet, in the background (never on the caller's thread). */
    static void refreshSoon(Context c, List<String> pkgs) {
        if (running) return;
        long last = prefs(c).getLong("at", 0);
        List<String> need = new ArrayList<>();
        for (String p : pkgs) if (get(c, p) == null && !p.equals(c.getPackageName())) need.add(p);
        if (need.isEmpty()) return;
        if (last != 0 && System.currentTimeMillis() - last < 10 * 60_000L) return; // new apps: looked up within about 10 minutes
        running = true;
        final Context app = c.getApplicationContext();
        new Thread(() -> {
            try {
                for (int i = 0; i < need.size() && i < 300; i += 40) {
                    List<String> part = need.subList(i, Math.min(need.size(), i + 40));
                    Map<String, PlayAnon.StoreApp> got = PlayUpdates.storeDetails(app, new ArrayList<>(part));
                    SharedPreferences.Editor e = prefs(app).edit();
                    for (String p : part) {
                        PlayAnon.StoreApp a = got.get(p);
                        e.putString("k:" + p, a == null || a.categoryId == null ? "" : a.categoryId);
                    }
                    e.putLong("at", System.currentTimeMillis()).apply();
                }
            } catch (Throwable ignored) {
                prefs(app).edit().putLong("at", System.currentTimeMillis()).apply();
            } finally {
                running = false;
            }
        }, "app-kinds").start();
    }

    /** Adds "k" (Play's kind) to each reported app that has one. */
    static void addTo(Context c, Map<String, JSONObject> apps) {
        List<String> all = new ArrayList<>();
        for (Map.Entry<String, JSONObject> e : apps.entrySet()) {
            String k = get(c, e.getKey());
            if (k == null) all.add(e.getKey());
            else if (!k.isEmpty()) {
                try {
                    e.getValue().put("k", k);
                } catch (Exception ignored) {
                }
            }
        }
        if (!all.isEmpty()) refreshSoon(c, all);
    }
}
