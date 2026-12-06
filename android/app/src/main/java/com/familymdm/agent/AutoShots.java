package com.familymdm.agent;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.widget.Toast;

/**
 * Pictures of the screen without asking each time (dashboard: Safety -> Screenshots).
 * - Automatic: one picture at a random moment about every N minutes (half to one and a half times N, so it
 *   cannot be timed), only while the screen is on and the phone talks to the Raspberry Pi (Cloudflare's free
 *   plan has no room for it). The child is told each time, like every screenshot.
 * - Live: a picture every 1.5 seconds for up to 5 minutes, shown on the dashboard as they come (Raspberry Pi only;
 *   only the newest one is kept). The child is told once when it starts.
 * A screen that may show nudity is never sent (Monitor.screenshotTo).
 */
final class AutoShots {
    private AutoShots() {}

    private static volatile Thread loop;
    private static volatile long liveUntil;
    private static long lastProblemAt;

    static void start(Context c) {
        if (loop != null) return;
        final Context app = c.getApplicationContext();
        Thread t = new Thread(() -> run(app), "auto-shots");
        t.setDaemon(true);
        loop = t;
        t.start();
    }

    /** "Watch live" from the dashboard. */
    static String live(Context c, int seconds) {
        if (android.os.Build.VERSION.SDK_INT < 30) return "This phone's Android is too old for screenshots (needs Android 11 or later).";
        if (BlockAccessibilityService.instance == null) return "Turn on LockGuard in the phone's Settings -> Accessibility first (needed once).";
        liveUntil = System.currentTimeMillis() + Math.min(300, Math.max(10, seconds)) * 1000L;
        start(c);
        final Context app = c.getApplicationContext();
        new Handler(Looper.getMainLooper()).post(() -> Toast.makeText(app, "Your parent is looking at this screen for a little while.", Toast.LENGTH_LONG).show());
        return "Live view started";
    }

    private static void run(Context c) {
        long nextAuto = 0;
        while (true) {
            try {
                long now = System.currentTimeMillis();
                if (now < liveUntil) {
                    // As fast as Android lets an app take pictures (Monitor.grab waits out its limit): no pause of our own.
                    try {
                        Monitor.screenshotTo(c, "/agent/live", null);
                    } catch (Exception e) {
                        liveUntil = 0; // the server said no (not the Raspberry Pi) or the phone is offline: stop
                    }
                    long spent = System.currentTimeMillis() - now;
                    if (spent < 300) Thread.sleep(300 - spent);
                    continue;
                }
                int every = Agent.prefs(c).getInt("autoShotEvery", 0);
                if (every <= 0) {
                    nextAuto = 0;
                    Thread.sleep(30_000);
                    continue;
                }
                if (nextAuto == 0) nextAuto = now + randomGap(every);
                if (now >= nextAuto) {
                    nextAuto = now + randomGap(every);
                    if (screenOn(c) && !EmergencyUnlock.isActive(c) && !Api.onBackup) {
                        String r = Monitor.screenshotTo(c, "/agent/screenshot", "An automatic screenshot of this screen was sent to your parent.");
                        if (!r.startsWith("Screenshot sent") && now - lastProblemAt > 3600_000L) {
                            lastProblemAt = now;
                            Agent.addEvent(c, "error", "Automatic screenshot: " + r);
                        }
                    }
                }
                Thread.sleep(Math.max(1000, Math.min(30_000, nextAuto - System.currentTimeMillis())));
            } catch (InterruptedException e) {
                loop = null;
                return;
            } catch (Exception e) {
                try {
                    Thread.sleep(30_000);
                } catch (InterruptedException ie) {
                    loop = null;
                    return;
                }
            }
        }
    }

    private static long randomGap(int everyMinutes) {
        long ms = everyMinutes * 60_000L;
        return ms / 2 + (long) (Math.random() * ms);
    }

    private static boolean screenOn(Context c) {
        try {
            return c.getSystemService(PowerManager.class).isInteractive();
        } catch (Exception e) {
            return false;
        }
    }
}
