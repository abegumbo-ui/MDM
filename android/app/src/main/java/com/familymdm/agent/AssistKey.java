package com.familymdm.agent;

import android.app.SearchManager;
import android.content.ComponentName;
import android.content.ContentResolver;
import android.content.Context;
import android.os.Bundle;
import android.os.SystemClock;
import android.provider.Settings;

/**
 * The assistant button (the side key held down, a swipe from the corner) belongs to the Google app. With Google locked, Android answers it with its own
 * "Action not allowed" (seen on the A16). So while Google is locked the button is LockGuard's: AssistActivity opens Gemini when that is allowed, and
 * our page otherwise. What was there before comes back when Google opens again. An assistant the person chose themselves, or none, is left alone.
 *
 * Gemini's small pop-up over the app that is open answers to the button alone: no app can open it. So with Google awake for Gemini the button is lent back to
 * it for a moment and pressed once more (lend, press).
 */
final class AssistKey {
    private AssistKey() {}

    private static final String KEY = "assistant", VOICE = "voice_interaction_service", WAS = "assistantWas";
    private static final String GOOGLES = Protection.GOOGLE + "/com.google.android.voiceinteraction.GsaVoiceInteractionService";

    /** Android's own words for how the assistant was asked for: a held side button, a swipe from the corner... */
    static final String HOW = "invocation_type";
    static final int HELD = 6; // the side button held down
    static final long LENT_MS = 1500;
    private static volatile long lentAt;

    static void set(Context c, boolean googleLocked) {
        if (googleLocked && lentAt != 0 && SystemClock.elapsedRealtime() - lentAt < LENT_MS) return; // the press is on its way to Google; who lent it looks again after
        try {
            ContentResolver r = c.getContentResolver();
            String now = Settings.Secure.getString(r, KEY);
            boolean ours = now != null && now.startsWith(c.getPackageName() + "/");
            if (googleLocked) {
                if (ours || (now != null && !now.startsWith(Protection.GOOGLE + "/"))) return;
                Agent.prefs(c).edit().putString(WAS, now == null ? "" : now).apply();
                Settings.Secure.putString(r, KEY, new ComponentName(c, AssistActivity.class).flattenToString());
            } else if (ours) {
                String was = Agent.prefs(c).getString(WAS, "");
                // Empty: Android had dropped the setting while Google was away, which left the button dead for good. Google's own is what a new phone has.
                if (was.isEmpty() && c.getPackageManager().resolveService(new android.content.Intent().setComponent(ComponentName.unflattenFromString(GOOGLES)), 0) != null) {
                    was = GOOGLES;
                    String voice = Settings.Secure.getString(r, VOICE);
                    if (voice == null || voice.isEmpty()) Settings.Secure.putString(r, VOICE, GOOGLES);
                }
                Settings.Secure.putString(r, KEY, was.isEmpty() ? null : was);
            }
        } catch (SecurityException noRight) {
            // A phone where LockGuard does not have the right to change such settings: the button stays Android's.
        } catch (Exception ignored) {
        }
    }

    /** The button is Google's for a moment. False when a press would not bring up Google's own pop-up: another assistant was chosen, or none. */
    static boolean lend(Context c) {
        lentAt = SystemClock.elapsedRealtime();
        set(c, false);
        try {
            ContentResolver r = c.getContentResolver();
            ComponentName now = ComponentName.unflattenFromString(String.valueOf(Settings.Secure.getString(r, KEY)));
            if (now != null && Protection.GOOGLE.equals(now.getPackageName())
                    && now.equals(ComponentName.unflattenFromString(String.valueOf(Settings.Secure.getString(r, VOICE))))) return true;
        } catch (Exception ignored) {
        }
        lentAt = 0;
        return false;
    }

    /** Exactly what the button itself does. Android has this call, but not on its public list: where it is missing or refused, false. */
    static boolean press(Context c, int how) {
        if (android.util.Log.isLoggable("LGASSIST", android.util.Log.VERBOSE)) return false; // over a cable, to try the second way (AssistAskActivity)
        try {
            Bundle b = new Bundle();
            b.putInt(HOW, how);
            SearchManager.class.getMethod("launchAssist", Bundle.class).invoke(c.getSystemService(Context.SEARCH_SERVICE), b);
            return true;
        } catch (Throwable notHere) {
            return false;
        }
    }
}
