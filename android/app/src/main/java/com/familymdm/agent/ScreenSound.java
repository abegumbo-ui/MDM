package com.familymdm.agent;

import android.app.admin.DevicePolicyManager;
import android.content.BroadcastReceiver;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.AudioManager;
import android.provider.Settings;

import org.json.JSONObject;

/**
 * Screen and sound (dashboard: Device -> Screen and sound):
 *  - Black and white screen, always or at set hours (at night a grey phone is much less tempting). Android's own
 *    colour correction (monochrome), switched by the agent; only what the agent switched on is switched off again.
 *  - The loudest the media may go (protects hearing): turned back down at once whenever it goes higher.
 *  - A ringer that cannot be silenced, so a parent can always get through: put back to ringing at once.
 *  - A message on the lock screen ("If found, call ...").
 * All of it stands down while "Turn off all restrictions" runs (EmergencyUnlock).
 */
final class ScreenSound {
    private ScreenSound() {}

    private static final String DALTONIZER_ON = "accessibility_display_daltonizer_enabled";
    private static final String DALTONIZER = "accessibility_display_daltonizer";
    private static final int MONOCHROME = 0;
    private static BroadcastReceiver watcher;

    static void apply(Context c, JSONObject policy, DevicePolicyManager dpm, android.content.ComponentName admin) {
        JSONObject g = policy.optJSONObject("grayscale");
        Agent.prefs(c).edit()
                .putString("grayscale", g == null ? "{}" : g.toString())
                .putInt("maxVolume", policy.optInt("maxVolume", 0))
                .putBoolean("neverSilent", policy.optBoolean("neverSilent", false))
                .apply();
        String msg = policy.optString("lockScreenMessage", "");
        if (!msg.equals(Agent.prefs(c).getString("lockScreenMessageSet", ""))) {
            try {
                dpm.setDeviceOwnerLockScreenInfo(admin, msg.isEmpty() ? null : msg);
                Agent.prefs(c).edit().putString("lockScreenMessageSet", msg).apply();
                if (!msg.isEmpty()) Agent.addEvent(c, "restriction", "Lock screen message set: \"" + msg + "\"");
            } catch (Exception e) {
                Agent.addEvent(c, "error", "Could not set the lock screen message: " + e.getMessage());
            }
        }
        enforce(c);
        watch(c);
    }

    /** Puts everything as it should be right now (called after each policy, at every check-in, and when sound changes). */
    static void enforce(Context c) {
        boolean off = EmergencyUnlock.isActive(c);
        grayscale(c, !off && grayscaleWanted(c));
        if (!off) {
            volume(c);
            ringer(c);
        }
    }

    private static boolean grayscaleWanted(Context c) {
        if (LockedPhone.gray(c)) return true; // bedtime
        try {
            JSONObject g = new JSONObject(Agent.prefs(c).getString("grayscale", "{}"));
            String mode = g.optString("mode", "off");
            if ("always".equals(mode)) return true;
            if ("hours".equals(mode)) return Protection.insideHours(g);
        } catch (Exception ignored) {
        }
        return false;
    }

    private static void grayscale(Context c, boolean want) {
        try {
            ContentResolver cr = c.getContentResolver();
            boolean ours = Agent.prefs(c).getBoolean("grayByUs", false);
            boolean on = Settings.Secure.getInt(cr, DALTONIZER_ON, 0) == 1 && Settings.Secure.getInt(cr, DALTONIZER, -1) == MONOCHROME;
            if (want && !on) {
                Settings.Secure.putInt(cr, DALTONIZER, MONOCHROME);
                Settings.Secure.putInt(cr, DALTONIZER_ON, 1);
                Agent.prefs(c).edit().putBoolean("grayByUs", true).apply();
            } else if (!want && on && ours) {
                Settings.Secure.putInt(cr, DALTONIZER_ON, 0); // only what the agent turned on
                Agent.prefs(c).edit().putBoolean("grayByUs", false).apply();
            } else if (!want && !on && ours) {
                Agent.prefs(c).edit().putBoolean("grayByUs", false).apply();
            }
        } catch (Exception e) {
            android.util.Log.w("ScreenSound", "black and white: " + e);
        }
    }

    private static void volume(Context c) {
        int max = Agent.prefs(c).getInt("maxVolume", 0);
        if (max <= 0) return;
        try {
            AudioManager am = c.getSystemService(AudioManager.class);
            int top = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
            int cap = Math.max(1, Math.round(top * max / 100f));
            if (am.getStreamVolume(AudioManager.STREAM_MUSIC) > cap) am.setStreamVolume(AudioManager.STREAM_MUSIC, cap, 0);
        } catch (Exception ignored) {
        }
    }

    private static void ringer(Context c) {
        if (!Agent.prefs(c).getBoolean("neverSilent", false)) return;
        try {
            AudioManager am = c.getSystemService(AudioManager.class);
            if (am.getRingerMode() != AudioManager.RINGER_MODE_NORMAL) {
                try {
                    am.setRingerMode(AudioManager.RINGER_MODE_NORMAL);
                } catch (SecurityException dnd) {
                    // Do Not Disturb is on: that needs Do Not Disturb access, which the device owner gives itself, then again.
                    PermissionGrant.allowDndAccess(c);
                    am.setRingerMode(AudioManager.RINGER_MODE_NORMAL);
                }
            }
            int top = am.getStreamMaxVolume(AudioManager.STREAM_RING), least = Math.max(1, top / 3);
            if (am.getStreamVolume(AudioManager.STREAM_RING) < least) am.setStreamVolume(AudioManager.STREAM_RING, least, 0);
        } catch (Exception e) {
            android.util.Log.w("ScreenSound", "ringer: " + e);
        }
    }

    /** The moment the volume or the ringer changes, it is checked again (once, from the running agent). */
    private static synchronized void watch(Context c) {
        if (watcher != null) return;
        final Context app = c.getApplicationContext();
        watcher = new BroadcastReceiver() {
            @Override
            public void onReceive(Context ctx, Intent intent) {
                if (EmergencyUnlock.isActive(app)) return;
                volume(app);
                ringer(app);
            }
        };
        IntentFilter f = new IntentFilter("android.media.VOLUME_CHANGED_ACTION");
        f.addAction(AudioManager.RINGER_MODE_CHANGED_ACTION);
        try {
            if (android.os.Build.VERSION.SDK_INT >= 33) app.registerReceiver(watcher, f, Context.RECEIVER_NOT_EXPORTED);
            else app.registerReceiver(watcher, f);
        } catch (Exception e) {
            watcher = null;
        }
    }
}
