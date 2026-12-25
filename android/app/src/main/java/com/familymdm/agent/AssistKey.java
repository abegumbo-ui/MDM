package com.familymdm.agent;

import android.app.SearchManager;
import android.content.ComponentName;
import android.content.ContentResolver;
import android.content.Context;
import android.os.Bundle;
import android.os.SystemClock;
import android.provider.Settings;

/**
 * The assistant button (the side key held down, a swipe from the corner) belongs to one app: Google at first, or another assistant (ChatGPT, Perplexity...) that
 * was picked in the phone's settings. While that app is locked the button is LockGuard's (AssistActivity): with Google locked it opens Gemini when that is
 * allowed, and our page otherwise. What was there before comes back when the app opens again. The parent can also keep the button for Gemini, whatever is
 * picked in the settings, or switch it off (policy assistKey: "gemini", "off").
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

    /** What the parent said about the button: "" (the phone's own assistant), "gemini" or "off". */
    static String rule(Context c) {
        return Agent.prefs(c).getString("assistKey", "");
    }

    private static boolean isOurs(Context c, String name) {
        return name != null && name.startsWith(c.getPackageName() + "/");
    }

    /** The app the button belongs to, whether or not LockGuard holds it now; null for none. */
    static String owner(Context c) {
        try {
            String now = Settings.Secure.getString(c.getContentResolver(), KEY);
            ComponentName n = ComponentName.unflattenFromString(String.valueOf(isOurs(c, now) ? Agent.prefs(c).getString(WAS, "") : now));
            return n == null ? isOurs(c, now) ? Protection.GOOGLE : null : n.getPackageName();
        } catch (Exception e) {
            return null;
        }
    }

    /** Whose is the button now? locked: the apps that are frozen, or are about to be. Called whenever that changes, and when another assistant is picked. */
    static void check(Context c, java.util.Set<String> locked) {
        watch(c);
        String rule = rule(c), app = owner(c);
        if ("gemini".equals(rule) && !Protection.GOOGLE.equals(app)) {
            backToGoogle(c);
            app = Protection.GOOGLE;
        }
        set(c, "off".equals(rule) || app != null && locked.contains(app) || app == null && locked.contains(Protection.GOOGLE) || GeminiPass.on() && Protection.GOOGLE.equals(app));
    }

    /** Only Gemini may have it, and another assistant was picked (or none): Google is the phone's assistant again, as on a new phone. */
    private static void backToGoogle(Context c) {
        try {
            if (c.getPackageManager().resolveService(new android.content.Intent().setComponent(ComponentName.unflattenFromString(GOOGLES)), 0) == null) return;
            ContentResolver r = c.getContentResolver();
            Settings.Secure.putString(r, VOICE, GOOGLES);
            Agent.prefs(c).edit().putString(WAS, GOOGLES).apply();
            if (!isOurs(c, Settings.Secure.getString(r, KEY))) Settings.Secure.putString(r, KEY, GOOGLES);
        } catch (Exception noRight) {
            // the button stays where it is
        }
    }

    private static android.database.ContentObserver watcher;

    /** Another assistant picked in the phone's settings counts at once, not at the next look. */
    private static synchronized void watch(Context c) {
        if (watcher != null) return;
        final Context app = c.getApplicationContext();
        final android.os.Handler h = new android.os.Handler(android.os.Looper.getMainLooper());
        android.database.ContentObserver o = new android.database.ContentObserver(h) {
            @Override
            public void onChange(boolean self) {
                if (isOurs(app, Settings.Secure.getString(app.getContentResolver(), KEY)) || lentAt != 0 && SystemClock.elapsedRealtime() - lentAt < LENT_MS) return;
                h.postDelayed(() -> new Thread(() -> Protection.holdSuspended(app), "assist-key").start(), 400);
            }
        };
        try {
            app.getContentResolver().registerContentObserver(Settings.Secure.getUriFor(KEY), false, o);
            watcher = o;
        } catch (Exception ignored) {
        }
    }

    /** ours: LockGuard answers the button from now on; else it goes back to the app that had it. */
    static void set(Context c, boolean take) {
        if (take && lentAt != 0 && SystemClock.elapsedRealtime() - lentAt < LENT_MS) return; // the press is on its way to Google; who lent it looks again after
        try {
            ContentResolver r = c.getContentResolver();
            String now = Settings.Secure.getString(r, KEY);
            boolean ours = isOurs(c, now);
            if (take) {
                if (ours) return;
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
