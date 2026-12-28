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

    /** Looked up before the phone also noted whether it is an AI: once more. */
    private static boolean unknown(Context c, String pkg) {
        return !prefs(c).contains("ai2:" + pkg);
    }

    /** A new app: looked up right away, so that a closed kind closes it within seconds. */
    static void justCame(Context c, String pkg) {
        final Context app = c.getApplicationContext();
        new Thread(() -> {
            for (int t = 0; t < 3; t++) {
                try {
                    look(app, java.util.Collections.singletonList(pkg));
                    AgentService.requestSync();
                    return;
                } catch (Throwable e) {
                    android.os.SystemClock.sleep(5000);
                }
            }
        }, "app-kind").start();
    }

    private static void look(Context app, List<String> part) throws java.io.IOException {
        Map<String, PlayAnon.StoreApp> got = PlayUpdates.storeDetails(app, new ArrayList<>(part));
        SharedPreferences.Editor e = prefs(app).edit();
        for (String p : part) {
            PlayAnon.StoreApp a = got.get(p);
            e.putString("k:" + p, a == null || a.categoryId == null ? "" : a.categoryId);
            e.putBoolean("ai2:" + p, a != null && AppTells.ai(a.name, a.description));
        }
        e.apply();
    }

    /** Looks up the apps not known yet, in the background (never on the caller's thread). */
    static void refreshSoon(Context c, List<String> pkgs) {
        if (running) return;
        long last = prefs(c).getLong("at", 0);
        List<String> need = new ArrayList<>();
        for (String p : pkgs) if (unknown(c, p) && !p.equals(c.getPackageName())) need.add(p);
        if (need.isEmpty()) return;
        if (last != 0 && System.currentTimeMillis() - last < 10 * 60_000L) return; // new apps: looked up within about 10 minutes
        running = true;
        final Context app = c.getApplicationContext();
        new Thread(() -> {
            try {
                for (int i = 0; i < need.size() && i < 300; i += 40) {
                    List<String> part = need.subList(i, Math.min(need.size(), i + 40));
                    look(app, part);
                    prefs(app).edit().putLong("at", System.currentTimeMillis()).apply();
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
            if (unknown(c, e.getKey())) all.add(e.getKey());
            if (k != null && !k.isEmpty()) {
                try {
                    e.getValue().put("k", k);
                    if (prefs(c).getBoolean("ai2:" + e.getKey(), prefs(c).getBoolean("a:" + e.getKey(), false))) e.getValue().put("a", 1);
                } catch (Exception ignored) {
                }
            }
        }
        if (!all.isEmpty()) refreshSoon(c, all);
    }
}
