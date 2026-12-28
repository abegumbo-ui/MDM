package com.familymdm.agent;

import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.os.Build;
import android.os.SystemClock;
import android.util.Log;

/**
 * Time limits, bedtimes and open hours all go by the phone's clock. While "Block changing date and time" is on, this keeps "set the time by
 * itself" switched on, and tells the dashboard when the clock jumps. Called twice a minute from ScreenTime.
 */
final class ClockGuard {
    private ClockGuard() {}

    private static final long JUMP_MS = 3 * 60_000L;
    private static long lastWall, lastUp;

    static void check(Context c) {
        try {
            long wall = System.currentTimeMillis(), up = SystemClock.elapsedRealtime();
            long jump = lastUp == 0 ? 0 : (wall - lastWall) - (up - lastUp);
            lastWall = wall;
            lastUp = up;
            if (Math.abs(jump) > JUMP_MS)
                Agent.addEvent(c, "security", "The phone's clock jumped " + (jump > 0 ? "forward " : "back ") + Math.abs(jump) / 60_000 + " minutes");
            // Bedtime and "today" go by the time zone too.
            String zone = java.util.TimeZone.getDefault().getID(), had = Agent.prefs(c).getString("timeZone", "");
            if (!zone.equals(had)) {
                Agent.prefs(c).edit().putString("timeZone", zone).apply();
                if (!had.isEmpty() && android.provider.Settings.Global.getInt(c.getContentResolver(), android.provider.Settings.Global.AUTO_TIME_ZONE, 0) == 0)
                    Agent.addEvent(c, "security", "The time zone was changed by hand: " + had + " to " + zone);
            }
            if (EmergencyUnlock.isActive(c) || !Agent.getSet(c, "restrictions").contains("no_config_date_time")) return;
            DevicePolicyManager dpm = Agent.dpm(c);
            ComponentName admin = Agent.admin(c);
            if (Build.VERSION.SDK_INT >= 30) {
                if (!dpm.getAutoTimeEnabled(admin)) {
                    dpm.setAutoTimeEnabled(admin, true);
                    Agent.addEvent(c, "security", "Automatic date and time was off: switched back on");
                }
                if (!dpm.getAutoTimeZoneEnabled(admin)) dpm.setAutoTimeZoneEnabled(admin, true);
            } else if (!dpm.getAutoTimeRequired()) {
                dpm.setAutoTimeRequired(admin, true);
            }
        } catch (Exception e) {
            Log.w("ClockGuard", "check failed: " + e);
        }
    }
}
