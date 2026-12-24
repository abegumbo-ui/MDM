package com.familymdm.agent;

import android.content.ComponentName;
import android.content.ContentResolver;
import android.content.Context;
import android.provider.Settings;

/**
 * The assistant button (the side key held down, a swipe from the corner) belongs to the Google app. With Google locked, Android answers it with its own
 * "Action not allowed" (seen on the A16). So while Google is locked the button is LockGuard's: AssistActivity opens Gemini when that is allowed, and
 * our page otherwise. What was there before comes back when Google opens again. An assistant the person chose themselves, or none, is left alone.
 */
final class AssistKey {
    private AssistKey() {}

    private static final String KEY = "assistant", VOICE = "voice_interaction_service", WAS = "assistantWas";
    private static final String GOOGLES = Protection.GOOGLE + "/com.google.android.voiceinteraction.GsaVoiceInteractionService";

    static void set(Context c, boolean googleLocked) {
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
}
