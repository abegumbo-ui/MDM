package com.familymdm.agent;

import android.app.Activity;
import android.app.AlertDialog;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Earn screen time: the administrator lists chores on the dashboard (chores: [{id, name, minutes}]). On the phone the child
 * says which one they did; it goes to the dashboard as a request, and the administrator gives the minutes with one tap.
 * The minutes are never taken from the phone: the dashboard looks them up in its own list.
 */
final class Chores {
    private Chores() {}

    static JSONArray list(android.content.Context c) {
        try {
            JSONArray a = new JSONObject(Agent.prefs(c).getString("policy", "{}")).optJSONArray("chores");
            return a == null ? new JSONArray() : a;
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    static boolean any(android.content.Context c) {
        return list(c).length() > 0;
    }

    /**
     * "I did a chore": pick one, and it is sent. withPlainAsk adds "Just ask for more time" first (on the lock screen, where
     * that was the only button before).
     */
    static void ask(Activity a, boolean withPlainAsk) {
        JSONArray l = list(a);
        int extra = withPlainAsk ? 1 : 0;
        String[] items = new String[l.length() + extra];
        if (withPlainAsk) items[0] = "Just ask for more time";
        for (int i = 0; i < l.length(); i++) {
            JSONObject ch = l.optJSONObject(i);
            items[i + extra] = ch == null ? "" : ch.optString("name") + " (+" + SiteTime.words(ch.optInt("minutes")) + ")";
        }
        new AlertDialog.Builder(a)
                .setTitle(withPlainAsk ? "More time" : "Which chore did you do?")
                .setItems(items, (d, which) -> {
                    if (withPlainAsk && which == 0) {
                        Agent.addAppRequest(a, "time", null, null);
                        Toast.makeText(a, "Sent. The phone opens if the administrator gives more time.", Toast.LENGTH_LONG).show();
                    } else {
                        JSONObject ch = l.optJSONObject(which - extra);
                        if (ch == null) return;
                        Agent.addAppRequest(a, "chore", ch.optString("id"), ch.optString("name"));
                        Toast.makeText(a, "Sent: " + ch.optString("name") + ". You get the time when it is approved.", Toast.LENGTH_LONG).show();
                    }
                    AgentService.requestSync();
                })
                .setNegativeButton("Cancel", null)
                .show();
    }
}
