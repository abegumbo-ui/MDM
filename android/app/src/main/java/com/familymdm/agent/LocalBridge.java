package com.familymdm.agent;

import android.content.Context;
import android.os.Build;
import android.webkit.JavascriptInterface;

import org.json.JSONArray;
import org.json.JSONObject;

import java.security.SecureRandom;
import java.util.Iterator;

/**
 * What the built-in server (web/server.js) reaches in the app, as window.LockGuardLocal: its storage (LocalStore), its own
 * signing secret, this phone's record in it, the settings to start from, and "apply this now". Only ever added to the
 * app's own pages from lockguard.local (WebAssets), never to a page from the internet.
 */
final class LocalBridge {
    interface Events {
        void ready();

        void failed(String why);

        void reply(String id, String json);
    }

    private final Context c;
    private final Events events;

    LocalBridge(Context c, Events events) {
        this.c = c.getApplicationContext();
        this.events = events;
    }

    @JavascriptInterface
    public String kvGet(String key) {
        return LocalStore.get(c, key);
    }

    @JavascriptInterface
    public void kvPut(String key, String record) {
        LocalStore.put(c, key, record);
    }

    @JavascriptInterface
    public void kvDelete(String key) {
        LocalStore.delete(c, key);
    }

    @JavascriptInterface
    public String kvList(String prefix) {
        return LocalStore.list(c, prefix);
    }

    /** The built-in server's own key for signing its sign-ins (made once, never leaves the phone). */
    @JavascriptInterface
    public String secret() {
        String s = Agent.prefs(c).getString("localSecret", null);
        if (s == null) {
            byte[] b = new byte[24];
            new SecureRandom().nextBytes(b);
            StringBuilder sb = new StringBuilder();
            for (byte x : b) sb.append(String.format("%02x", x));
            s = sb.toString();
            Agent.prefs(c).edit().putString("localSecret", s).apply();
        }
        return s;
    }

    @JavascriptInterface
    public String setup() {
        return Agent.prefs(c).getString("localSetup", "");
    }

    @JavascriptInterface
    public void saveSetup(String json) {
        Agent.prefs(c).edit().putString("localSetup", json).apply();
    }

    /** What this phone's record starts with the first time: its model, and the settings it already had. */
    @JavascriptInterface
    public String seed() {
        try {
            JSONObject o = new JSONObject();
            o.put("info", new JSONObject().put("manufacturer", Build.MANUFACTURER).put("model", Build.MODEL).put("deviceOwner", true));
            JSONObject cfg = null;
            if (Agent.standalone(c)) {
                cfg = LocalConfig.load(c);
                JSONArray known = cfg.optJSONArray("known");
                cfg.remove("known");
                if (known != null) o.put("known", known);
            } else {
                String dash = Agent.prefs(c).getString("dashConfig", null);
                if (dash != null) cfg = new JSONObject(dash);
            }
            if (cfg != null) o.put("config", cfg);
            return o.toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    /**
     * A phone that has a dashboard: the settings the dashboard last sent, to start the screen from -- unless changes made
     * here offline are still waiting to go up (then the screen keeps those). "" for a phone with no dashboard.
     */
    @JavascriptInterface
    public String serverConfig() {
        if (Agent.standalone(c)) return "";
        if (Agent.prefs(c).contains("configPatchValues")) return "";
        return Agent.prefs(c).getString("dashConfig", "");
    }

    /**
     * The screen changed something. A phone with no dashboard checks in with the built-in server at once. A phone that
     * has one (and is offline): the difference from the dashboard's settings is kept to send up at the next check-in, and
     * the built-in server applies it on the phone now.
     */
    @JavascriptInterface
    public void syncNow(String configJson) {
        if (Agent.standalone(c)) {
            AgentService.requestSync();
            return;
        }
        try {
            if (configJson != null && !configJson.isEmpty()) {
                JSONObject local = new JSONObject(configJson);
                JSONObject dash = new JSONObject(Agent.prefs(c).getString("dashConfig", "{}"));
                JSONObject patch = new JSONObject();
                for (Iterator<String> it = local.keys(); it.hasNext(); ) {
                    String k = it.next();
                    Object v = local.get(k);
                    if (!dash.has(k) || !String.valueOf(dash.get(k)).equals(String.valueOf(v))) patch.put(k, v);
                }
                for (Iterator<String> it = dash.keys(); it.hasNext(); ) {
                    String k = it.next();
                    if (!local.has(k)) patch.put(k, JSONObject.NULL);
                }
                if (patch.length() > 0) PhoneRules.queueFullPatch(c, patch);
            }
        } catch (Exception e) {
            android.util.Log.w("LocalBridge", "offline change not kept: " + e);
        }
        AgentService.requestLocalApply();
    }

    /** The name this phone has on the dashboard ("" when it has none), so the screen shows the same name offline. */
    @JavascriptInterface
    public String serverName() {
        return Agent.standalone(c) ? "" : Agent.prefs(c).getString("dashName", "");
    }

    @JavascriptInterface
    public void ready() {
        if (events != null) events.ready();
    }

    @JavascriptInterface
    public void failed(String why) {
        android.util.Log.w("LocalBridge", "built-in server: " + why);
        if (events != null) events.failed(why);
    }

    @JavascriptInterface
    public void reply(String id, String json) {
        if (events != null) events.reply(id, json);
    }
}
