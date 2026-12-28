package com.familymdm.agent;

import android.Manifest;
import android.app.PendingIntent;
import android.app.admin.DevicePolicyManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.os.Build;
import android.telephony.SmsManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;

/**
 * "I need help" also texts the people the parent chose (dashboard: Phone menu, "When they ask for help"), from the phone's own
 * number, so it gets there without internet too. Only these texts are ever sent, only to that list, only after the button is pressed.
 */
final class HelpTexts {
    private HelpTexts() {}

    private static final String SENT = "com.familymdm.agent.HELP_TEXT_SENT";
    private static long lastAt;

    static void apply(Context c, JSONObject policy) {
        JSONArray who = policy.optJSONArray("helpTexts");
        Agent.prefs(c).edit().putString("helpTexts", who == null ? "[]" : who.toString()).apply();
        if (who == null || who.length() == 0 || c.checkSelfPermission(Manifest.permission.SEND_SMS) == PackageManager.PERMISSION_GRANTED) return;
        try {
            Agent.dpm(c).setPermissionGrantState(Agent.admin(c), c.getPackageName(), Manifest.permission.SEND_SMS, DevicePolicyManager.PERMISSION_GRANT_STATE_GRANTED);
        } catch (Exception ignored) {
        }
    }

    private static JSONArray list(Context c) {
        try {
            return new JSONArray(Agent.prefs(c).getString("helpTexts", "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    /** "Mom and Grandpa", or null when nobody is on the list. */
    static String names(Context c) {
        JSONArray l = list(c);
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < l.length(); i++) b.append(i == 0 ? "" : i == l.length() - 1 ? " and " : ", ").append(name(l.optJSONObject(i)));
        return b.length() == 0 ? null : b.toString();
    }

    private static String name(JSONObject p) {
        return p == null ? "" : p.optString("name").isEmpty() ? p.optString("number") : p.optString("name");
    }

    /** The first text, at once. False when it was pressed again within a minute (then nothing is texted a second time). */
    static synchronized boolean ask(Context c) {
        long now = System.currentTimeMillis();
        if (list(c).length() == 0 || (now - lastAt < 60_000L && now >= lastAt)) return false;
        lastAt = now;
        send(c, "I need help. I pressed the help button on my phone.", true);
        return true;
    }

    /** The second one, once the phone knows where it is (null = it could not find out). */
    static void where(Context c, String link) {
        send(c, link == null ? "My phone could not find where I am." : "I am here: " + link, false);
    }

    private static void send(Context c, String text, boolean tell) {
        JSONArray l = list(c);
        for (int i = 0; i < l.length(); i++) {
            JSONObject p = l.optJSONObject(i);
            if (p == null) continue;
            final String who = name(p);
            try {
                SmsManager sms = Build.VERSION.SDK_INT >= 31 ? c.getSystemService(SmsManager.class) : SmsManager.getDefault();
                if (sms == null) throw new Exception("this phone cannot send texts");
                PendingIntent done = tell ? result(c, who, i) : null;
                ArrayList<String> parts = sms.divideMessage(text);
                ArrayList<PendingIntent> sent = new ArrayList<>();
                for (int k = 0; k < parts.size(); k++) sent.add(k == 0 ? done : null);
                sms.sendMultipartTextMessage(p.optString("number"), null, parts, sent, null);
            } catch (Exception e) {
                if (tell) Agent.addEvent(c, "sos", "Help text to " + who + " could not be sent: " + e.getMessage());
            }
        }
    }

    /** Hears whether the text left the phone, and writes it down for the parent. */
    private static PendingIntent result(Context c, final String who, int i) {
        final Context app = c.getApplicationContext();
        String action = SENT + "." + i + "." + System.currentTimeMillis();
        BroadcastReceiver r = new BroadcastReceiver() {
            @Override
            public void onReceive(Context x, Intent in) {
                boolean ok = getResultCode() == android.app.Activity.RESULT_OK;
                Agent.addEvent(app, "sos", ok ? "Help text sent to " + who : "Help text to " + who + " did not go out (no signal or no phone service)");
                AgentService.requestSync();
                try {
                    app.unregisterReceiver(this);
                } catch (Exception ignored) {
                }
            }
        };
        if (Build.VERSION.SDK_INT >= 33) app.registerReceiver(r, new IntentFilter(action), Context.RECEIVER_NOT_EXPORTED);
        else app.registerReceiver(r, new IntentFilter(action));
        return PendingIntent.getBroadcast(app, 7300 + i, new Intent(action).setPackage(app.getPackageName()), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }
}
