package com.familymdm.agent;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.SystemClock;
import android.provider.Settings;

/**
 * "Too many wrong tries: locked for 15 minutes", timed by a clock nobody can set. It used to compare with the phone's date and time, so moving
 * the clock forward ended the wait. Now the time since the phone started is used; only after a restart (when that count begins again) is the
 * date looked at, and only while Android sets it by itself. Otherwise the wait starts over.
 */
final class WrongTries {
    private WrongTries() {}

    private static final long LONGEST_MS = 15 * 60_000L;

    private static int boot(Context c) {
        return Settings.Global.getInt(c.getContentResolver(), Settings.Global.BOOT_COUNT, 0);
    }

    static void lock(Context c, String key, long ms) {
        Agent.prefs(c).edit().putLong(key, System.currentTimeMillis() + ms).putLong(key + "Up", SystemClock.elapsedRealtime() + ms).putInt(key + "Boot", boot(c)).apply();
    }

    /** How long is left (ms), 0 when code entry is open. */
    static long left(Context c, String key) {
        SharedPreferences p = Agent.prefs(c);
        long until = p.getLong(key, 0);
        if (until == 0) return 0;
        long left;
        if (p.contains(key + "Up") && p.getInt(key + "Boot", -1) == boot(c)) {
            left = p.getLong(key + "Up", 0) - SystemClock.elapsedRealtime();
        } else {
            left = until - System.currentTimeMillis();
            boolean autoTime = Settings.Global.getInt(c.getContentResolver(), Settings.Global.AUTO_TIME, 0) == 1;
            if (!autoTime || left > LONGEST_MS) {
                lock(c, key, LONGEST_MS);
                return LONGEST_MS;
            }
        }
        if (left <= 0) {
            p.edit().putLong(key, 0).apply();
            return 0;
        }
        return left;
    }
}
