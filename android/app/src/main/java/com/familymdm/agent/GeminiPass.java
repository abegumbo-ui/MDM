package com.familymdm.agent;

import android.content.Context;
import android.os.SystemClock;
import android.util.Log;

import java.util.Set;

/**
 * Gemini while the Google app is locked. The Gemini app is only a front door: a fifth of a second after it opens, it hands over to a screen
 * inside the Google app, and a frozen app opens no screens (Android says "Action not allowed", seen on the A16). The parent locked Google, not
 * Gemini, so Google is awake for as long as Gemini is on the screen, and frozen again once Gemini is left.
 *
 * While it is awake Google's own screens (search, the news page) are still closed the moment they open: the accessibility service tells them
 * from Gemini's by name (Protection.embeddedOwner). It is that service that calls this class, so without it nothing is ever woken. And it is kept in
 * memory only: if LockGuard stops in between, Google is frozen again at its next start.
 */
final class GeminiPass {
    private GeminiPass() {}

    private static final long LEFT_MS = 60_000; // another app over it: the camera, a photo picker, a link. After this long it counts as left

    private static volatile long since, seen;
    private static volatile boolean awake;

    /** Is Google awake for Gemini, or about to be? */
    static boolean on() {
        return since != 0;
    }

    static boolean awake() {
        return since != 0 && awake;
    }

    /** How long Google has been awake for Gemini this time, in ms. */
    static long age() {
        long s = since;
        return s == 0 ? 0 : SystemClock.elapsedRealtime() - s;
    }

    /** Gemini may be used, and only Google's lock is in its way. */
    static boolean needed(Context c) {
        if (on()) return false;
        Set<String> frozen = Agent.getSet(c, "heldSuspend");
        if (!frozen.contains(Protection.GOOGLE) || frozen.contains(Protection.GEMINI)) return false;
        if (Protection.crashes(c, Protection.GEMINI) || Agent.getSet(c, "hidden").contains(Protection.GEMINI) || Agent.getSet(c, "overLimit").contains(Protection.GEMINI)
                || EmergencyUnlock.isActive(c)) return false;
        return c.getPackageManager().getLaunchIntentForPackage(Protection.GEMINI) != null;
    }

    /** From this moment on Google counts as awake for Gemini; wake() does it. */
    static void begin() {
        awake = false;
        since = seen = SystemClock.elapsedRealtime();
    }

    /** Wakes the Google app. Not on the main thread: Android takes a moment. */
    static void wake(Context c) {
        try {
            Agent.dpm(c).setPackagesSuspended(Agent.admin(c), new String[] {Protection.GOOGLE}, false);
            Set<String> frozen = Agent.getSet(c, "heldSuspend");
            if (frozen.remove(Protection.GOOGLE)) Agent.putSet(c, "heldSuspend", frozen); // with it comes its internet (Protection.offWhileFrozen)
            awake = true;
        } catch (Exception e) {
            Log.w("MdmAgent", "Google could not be woken for Gemini: " + e);
            since = 0;
        }
    }

    /** Gemini is on the screen right now. */
    static void seen() {
        if (on()) seen = SystemClock.elapsedRealtime();
    }

    static boolean left() {
        return on() && SystemClock.elapsedRealtime() - seen > LEFT_MS;
    }

    /** Freezes Google again. Not on the main thread. */
    static void sleep(Context c) {
        if (!on()) return;
        since = 0;
        awake = false;
        Protection.holdSuspended(c);
    }
}
