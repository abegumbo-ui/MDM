package com.familymdm.agent;

import android.content.Context;
import android.graphics.Color;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * How LockGuard looks on this phone, as chosen on the phone (Home, the three dots, Customize) or by the parent on the dashboard (policy appLook,
 * which can also be locked). Only the choices: Theme works every color out from them. The dashboard's normalizeAppLook() knows the same names.
 */
final class Look {
    static final String[] BASES = {"auto", "light", "tint", "dark", "black"};
    static final String[] CHARTS = {"bars", "clock", "none"};
    static final String[] LETTERS = {"app", "phone", "serif", "typewriter", "hand"};
    static final String[] PARTS = {"most", "next", "ask", "asked"};

    /** The ready-made one it started from, or "own". */
    String id = "carbon";
    /** The page behind everything: "light", "tint" (a little of the color), "dark", "black", or "auto" (light by day, dark when the phone is dark). */
    String base = "black";
    /** The strong color. */
    int color = 0xFFF5A524;
    /** The top of Home and the full-screen pages: "full" in the strong color, or "quiet" with only the bars in it. */
    String top = "quiet";
    /** The hours of the day at the top of Home: "bars", a "clock", or "none" (only the figure). */
    String chart = "bars";
    /** "one" color for the icons, or "colored". */
    String icons = "one";
    /** "soft", "round" or "square". */
    String corners = "soft";
    /** The size of the words, in percent. */
    int text = 100;
    /** The letters: "app" (LockGuard's own), "phone" (the phone's), "serif", "typewriter" or "hand" (handwriting). */
    String letters = "app";
    /** What Home is called instead of LockGuard, and an emoji instead of the shield. */
    String name = "", sign = "";
    /** What Home shows under the top, in this order. */
    List<String> home = new ArrayList<>(Arrays.asList(PARTS));

    /** Ready-made ones to start from. */
    static final String[][] READY = {
            // id, name, page, color, top, icons
            {"carbon", "Carbon", "black", "#F5A524", "quiet", "one"}, // the usual one: the colors of the logo
            {"forest", "Forest", "auto", "#0A6847", "full", "one"},
            {"ocean", "Ocean", "auto", "#1A4796", "full", "one"},
            {"sunny", "Sunny", "light", "#FFC233", "full", "colored"},
            {"berry", "Berry", "auto", "#A8174F", "full", "one"},
            {"sky", "Sky", "tint", "#9CD2FF", "full", "colored"},
            {"grape", "Grape", "dark", "#5B37BF", "full", "one"},
            {"coral", "Coral", "tint", "#FF7F61", "full", "one"},
            {"ink", "Ink", "light", "#17181B", "full", "one"},
            {"lime", "Lime", "black", "#C6F24E", "full", "one"},
            {"paper", "Paper", "light", "#1F4FD8", "quiet", "one"},
            {"brick", "Brick", "dark", "#B3401F", "full", "one"},
    };

    /** Colors to pick from; any other one can be made. */
    static final String[] COLORS = {"#0A6847", "#0F766E", "#0C7C9C", "#1A4796", "#2563EB", "#5B37BF", "#8A2BA8", "#A8174F",
            "#C2263A", "#B3401F", "#FF7F61", "#F5A524", "#FFC233", "#C6F24E", "#7FDDB4", "#9CD2FF", "#17181B", "#5B6472"};

    static Look ready(String id) {
        Look l = new Look();
        for (String[] r : READY) if (r[0].equals(id)) {
            l.id = r[0];
            l.base = r[2];
            l.color = Color.parseColor(r[3]);
            l.top = r[4];
            l.icons = r[5];
        }
        return l;
    }

    /** Takes over the colors of a ready-made one, and keeps everything else that was chosen. */
    void take(String id) {
        Look r = ready(id);
        this.id = r.id;
        base = r.base;
        color = r.color;
        top = r.top;
        icons = r.icons;
    }

    private static String one(JSONObject o, String key, String fallback, String... allowed) {
        String v = o.optString(key, fallback);
        return Arrays.asList(allowed).contains(v) ? v : fallback;
    }

    static Look from(JSONObject o) {
        Look l = new Look();
        if (o == null) return l;
        l.id = o.optString("id", "own");
        l.base = one(o, "base", l.base, BASES);
        try {
            l.color = Color.parseColor(o.optString("color")) | 0xFF000000;
        } catch (Exception ignored) {
        }
        l.top = one(o, "top", l.top, "full", "quiet");
        l.chart = one(o, "chart", "bars", CHARTS);
        l.icons = one(o, "icons", "one", "one", "colored");
        l.corners = one(o, "corners", "soft", "soft", "round", "square");
        l.text = Math.max(85, Math.min(130, o.optInt("text", 100)));
        l.letters = one(o, "letters", "app", LETTERS);
        l.name = o.optString("name", "").trim();
        l.sign = o.optString("sign", "").trim();
        JSONArray h = o.optJSONArray("home");
        if (h != null) {
            l.home = new ArrayList<>();
            for (int i = 0; i < h.length(); i++) if (Arrays.asList(PARTS).contains(h.optString(i)) && !l.home.contains(h.optString(i))) l.home.add(h.optString(i));
        }
        return l;
    }

    JSONObject json() {
        JSONObject o = new JSONObject();
        try {
            o.put("id", id).put("base", base).put("color", hex(color)).put("top", top).put("chart", chart).put("icons", icons).put("corners", corners).put("text", text)
                    .put("letters", letters).put("name", name).put("sign", sign).put("home", new JSONArray(home));
        } catch (Exception ignored) {
        }
        return o;
    }

    static String hex(int color) {
        return String.format("#%06X", color & 0xFFFFFF);
    }

    /* ---------------- which one counts ---------------- */

    private static JSONObject parents(Context c) {
        JSONObject p = DayView.policy(c).optJSONObject("appLook");
        return p == null || !p.optBoolean("on", true) ? null : p;
    }

    /** The parent chose the look and does not want it changed here. */
    static boolean locked(Context c) {
        JSONObject p = parents(c);
        return p != null && p.optBoolean("lock", false);
    }

    /** The look that counts now: the one chosen last, on the phone or on the dashboard, or the parent's when it is locked. */
    static Look get(Context c) {
        android.content.SharedPreferences s = Agent.prefs(c);
        JSONObject p = parents(c);
        String own = s.getString("uiLook", null), theirs = p == null ? "" : p.toString();
        boolean mine = own != null && (p == null || (!p.optBoolean("lock", false) && theirs.equals(s.getString("uiLookOver", ""))));
        try {
            return mine ? from(new JSONObject(own)) : from(p);
        } catch (Exception e) {
            return new Look();
        }
    }

    /** Chosen on the phone: it counts until the parent changes the look on the dashboard. */
    static void keep(Context c, Look l) {
        JSONObject p = parents(c);
        Agent.prefs(c).edit().putString("uiLook", l.json().toString()).putString("uiLookOver", p == null ? "" : p.toString()).apply();
        SitePages.look(c);
    }
}
