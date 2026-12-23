package com.familymdm.agent;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * The app updates waiting, running and finished, for the whole app (screens come and go, the
 * queue keeps going). Runs two at a time, so "Update all" on 60 apps neither freezes the phone
 * nor floods Google Play, and shows its progress in a notification as well as on the screens.
 */
final class UpdateQueue {
    private UpdateQueue() {}

    enum State { WAITING, DOWNLOADING, INSTALLING, DONE, FAILED }

    static final class Item {
        final String pkg;
        final String label;
        volatile State state = State.WAITING;
        volatile long done, total;
        volatile String error;
        volatile boolean cancelled;
        volatile String installError;

        Item(String pkg, String label) {
            this.pkg = pkg;
            this.label = label;
        }

        /** 0..1 while downloading, -1 when there is nothing to measure. */
        float fraction() {
            if (state == State.INSTALLING || state == State.DONE) return 1f;
            if (state != State.DOWNLOADING || total <= 0) return -1f;
            return Math.min(1f, done / (float) total);
        }

        /** The line under the app's name. */
        String line() {
            switch (state) {
                case WAITING: return "Waiting its turn…";
                case DOWNLOADING:
                    if (total <= 0) return "Downloading…";
                    return "Downloading · " + mb(done) + " of " + mb(total);
                case INSTALLING: return "Installing…";
                case DONE: return "Updated ✓";
                default: return "Didn't update: " + error + " · tap to try again";
            }
        }

        /** The short text on the right side of the row. */
        String side() {
            switch (state) {
                case DOWNLOADING: return total > 0 ? Math.round(fraction() * 100) + "%" : "";
                case INSTALLING: return "100%";
                case DONE: return "✓";
                case FAILED: return "!";
                default: return "";
            }
        }
    }

    private static final int AT_ONCE = 2;
    private static final int NOTE_ID = 7301;
    private static final String CHANNEL = "app-updates";

    private static final Map<String, Item> items = new LinkedHashMap<>();
    private static final List<Runnable> listeners = new ArrayList<>();
    private static final Handler main = new Handler(Looper.getMainLooper());
    private static ExecutorService pool;
    private static Context app;
    private static boolean notifyPosted;
    private static long lastNotify;

    // ----- adding -----

    static synchronized void add(Context c, String pkg, String label) {
        app = c.getApplicationContext();
        Item old = items.get(pkg);
        if (old != null && (old.state == State.WAITING || old.state == State.DOWNLOADING || old.state == State.INSTALLING)) return;
        if (!busy()) items.clear(); // a new round: the notification counts from 1 again
        Item it = new Item(pkg, label);
        items.remove(pkg);
        items.put(pkg, it);
        if (pool == null) pool = Executors.newFixedThreadPool(AT_ONCE);
        pool.execute(() -> run(it));
        changed(true);
    }

    static synchronized Item get(String pkg) {
        return items.get(pkg);
    }

    /** True while anything is waiting or running. */
    static synchronized boolean busy() {
        for (Item i : items.values()) if (i.state != State.DONE && i.state != State.FAILED) return true;
        return false;
    }

    static synchronized int left() {
        int n = 0;
        for (Item i : items.values()) if (i.state != State.DONE && i.state != State.FAILED) n++;
        return n;
    }

    /** Everything in this round: waiting, running, done and failed. */
    static synchronized List<Item> all() {
        return new ArrayList<>(items.values());
    }

    /** Running right now (for the "Installing now" rows). */
    static synchronized List<Item> active() {
        List<Item> out = new ArrayList<>();
        for (Item i : items.values()) if (i.state == State.DOWNLOADING || i.state == State.INSTALLING) out.add(i);
        return out;
    }

    /** The X on a row: drops it if it is waiting, stops its download if it is downloading. */
    static synchronized void cancel(String pkg) {
        Item i = items.get(pkg);
        if (i == null) return;
        if (i.state == State.WAITING) items.remove(pkg);
        else if (i.state == State.DOWNLOADING) i.cancelled = true;
        changed(true);
    }

    /** "Cancel all": everything waiting or downloading (an install Android has already started finishes). */
    static synchronized void cancelAll() {
        for (Item i : new ArrayList<>(items.values())) cancel(i.pkg);
    }

    /** Called on the main thread after every change (at most a few times a second). */
    static synchronized void listen(Runnable r) {
        if (!listeners.contains(r)) listeners.add(r);
    }

    static synchronized void unlisten(Runnable r) {
        listeners.remove(r);
    }

    // ----- running one -----

    private static void run(Item it) {
        synchronized (UpdateQueue.class) {
            if (items.get(it.pkg) != it) return; // dropped by "Stop" while waiting
        }
        Context c = app;
        long before = installedVersion(c, it.pkg);
        it.state = State.DOWNLOADING;
        DashInstalls.step(c, it);
        changed(true);
        try {
            String msg = PlayUpdates.update(c, it.pkg, new PlayUpdates.Progress() {
                @Override
                public void downloaded(long done, long total) throws java.io.IOException {
                    if (it.cancelled) throw new java.io.IOException("cancelled");
                    it.done = done;
                    it.total = total;
                    DashInstalls.step(c, it);
                    changed(false);
                }

                @Override
                public void installing() {
                    it.state = State.INSTALLING;
                    DashInstalls.step(c, it);
                    changed(true);
                }
            });
            if (it.state == State.INSTALLING) {
                // Wait for Android to finish (up to 3 minutes) so only two installs run at a time.
                long until = System.currentTimeMillis() + 3 * 60_000L;
                while (System.currentTimeMillis() < until && installedVersion(c, it.pkg) == before && it.installError == null) Thread.sleep(500);
                if (it.installError != null) throw new Exception(it.installError);
                if (installedVersion(c, it.pkg) == before) throw new Exception("Android didn't finish installing it");
            }
            it.state = State.DONE;
            DashInstalls.step(c, it);
            AppUpdatePolicy.done(c, it.pkg);
            Agent.addEvent(c, "local", msg);
        } catch (Exception e) {
            if (it.cancelled) {
                it.error = "stopped on the phone";
                it.state = State.FAILED;
                DashInstalls.step(c, it);
                synchronized (UpdateQueue.class) {
                    if (items.get(it.pkg) == it) items.remove(it.pkg);
                }
                changed(true);
                return;
            }
            it.error = PlayUpdates.message(e);
            it.state = State.FAILED;
            DashInstalls.step(c, it);
            Agent.addEvent(c, "error", "Couldn't update " + it.label + ": " + it.error);
        }
        changed(true);
    }

    /** Android turned an install down (from InstallReceiver): the waiting update ends at once with the reason in plain words. */
    static void installFailed(Context c, String pkg, String androidMessage) {
        Item it = get(pkg);
        boolean otherKey = androidMessage.contains("UPDATE_INCOMPATIBLE") || androidMessage.contains("signatures do not match");
        if (otherKey) {
            // This copy wasn't installed from Google Play (a modded or other-store version): Google's update can never go
            // over it. Remembered, so it isn't offered again until that app changes.
            long v = installedVersion(c, pkg);
            Agent.prefs(c).edit().putLong("updOtherKey." + pkg, v).apply();
        }
        if (it == null) return;
        String label = it.label;
        it.installError = otherKey
                ? "This " + label + " wasn't installed from Google Play (it's signed by someone else), so Google's update can't go over it."
                : androidMessage.contains("INSUFFICIENT_STORAGE") ? "Not enough free space on the phone."
                : "Android didn't install it" + (androidMessage.isEmpty() ? "" : ": " + androidMessage);
    }

    /** Apps Google's update can't install over (see installFailed), as long as the same version is still installed. */
    static boolean otherKey(Context c, String pkg) {
        long v = Agent.prefs(c).getLong("updOtherKey." + pkg, Long.MIN_VALUE);
        return v != Long.MIN_VALUE && v == installedVersion(c, pkg);
    }

    private static long installedVersion(Context c, String pkg) {
        try {
            android.content.pm.PackageInfo p = c.getPackageManager().getPackageInfo(pkg, PackageManager.MATCH_UNINSTALLED_PACKAGES); // also when held (hidden)
            return Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode;
        } catch (PackageManager.NameNotFoundException e) {
            return -1;
        }
    }

    // ----- telling the screens and the notification -----

    private static void changed(boolean important) {
        long now = System.currentTimeMillis();
        synchronized (UpdateQueue.class) {
            if (!important && now - lastNotify < 400) return;
            lastNotify = now;
        }
        main.post(() -> {
            List<Runnable> copy;
            synchronized (UpdateQueue.class) {
                copy = new ArrayList<>(listeners);
            }
            for (Runnable r : copy) {
                try {
                    r.run();
                } catch (Exception ignored) {
                }
            }
            showNotification();
        });
    }

    private static void showNotification() {
        Context c = app;
        if (c == null) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        int total, finished = 0, failed = 0;
        Item current = null;
        synchronized (UpdateQueue.class) {
            total = items.size();
            for (Item i : items.values()) {
                if (i.state == State.DONE) finished++;
                else if (i.state == State.FAILED) failed++;
                else if (current == null && i.state != State.WAITING) current = i;
            }
        }
        if (total == 0) {
            if (notifyPosted) nm.cancel(NOTE_ID);
            notifyPosted = false;
            return;
        }
        NoBadge.install(nm, CHANNEL, "App updates", NotificationManager.IMPORTANCE_LOW);
        Intent open = new Intent(c, UpdatesActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, NOTE_ID, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = new Notification.Builder(c, CHANNEL)
                .setSmallIcon(R.drawable.ic_shield)
                .setContentIntent(pi)
                .setOnlyAlertOnce(true);
        int ended = finished + failed;
        if (ended < total) {
            String sub = current == null ? "Starting…"
                    : current.label + (current.state == State.INSTALLING ? " · installing" : current.total > 0 ? " · " + current.side() : "");
            b.setContentTitle("Updating apps: " + (ended + 1) + " of " + total)
                    .setContentText(sub)
                    .setOngoing(true)
                    .setProgress(total, ended, false);
        } else {
            b.setContentTitle(failed == 0 ? (total == 1 ? "App updated" : total + " apps updated")
                            : finished + " updated, " + failed + " didn't")
                    .setContentText(failed == 0 ? "Everything you asked for is up to date." : "Open Updates to see why and try again.")
                    .setOngoing(false)
                    .setAutoCancel(true);
        }
        try {
            nm.notify(NOTE_ID, b.build());
            notifyPosted = true;
        } catch (Exception ignored) {
            // notifications switched off: the screens still show everything
        }
    }

    private static String mb(long bytes) {
        double m = bytes / (1024.0 * 1024.0);
        return m >= 10 ? Math.round(m) + " MB" : String.format(java.util.Locale.US, "%.1f MB", m);
    }
}
