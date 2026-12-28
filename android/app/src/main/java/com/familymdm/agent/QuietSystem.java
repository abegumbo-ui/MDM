package com.familymdm.agent;

import android.app.Notification;
import android.app.NotificationManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

/**
 * Android itself puts up "installed by your admin" for every app and every update LockGuard installs, and after every restart that a certificate authority is
 * installed (Inspection). There is nothing to do about them and no way to switch them off, so they are cleared away as they come. Only those two: what any
 * other app has to say is passed over, not looked at and not kept.
 *
 * The second use, off unless the parent chooses it (noteImages): a notification with a picture in it that may show nudity is taken away. The picture is looked
 * at on the phone (NudityCheck) and never kept or sent; the words of a notification are not read.
 *
 * Nothing else in LockGuard needs this, so both are the parent's choice (clearSystemNotes, noteImages; off at first). While both are off, this service is switched off as a
 * whole: LockGuard is not even in Android's list of apps that may see notifications.
 */
public class QuietSystem extends NotificationListenerService {
    /** Android's own numbers for the two (SystemMessage.NOTE_PACKAGE_STATE and NOTE_SSL_CERT_INFO). */
    private static final int APP_CHANGED = 21, CERTIFICATE = 33;

    static boolean wanted(Context c) {
        return Agent.prefs(c).getBoolean("clearSystemNotes", false) || images(c);
    }

    private static boolean images(Context c) {
        return Agent.prefs(c).getBoolean("noteImages", false);
    }

    /** With every policy; costs nothing when nothing changed. */
    static void apply(final Context c, boolean clear, boolean images) {
        try {
            boolean want = clear || images;
            if (clear != Agent.prefs(c).getBoolean("clearSystemNotes", false) || images != images(c)) {
                if (images && !images(c)) Monitor.tellChild(c, "Pictures in notifications are checked", "A notification with a picture that may show nudity is taken away, and your parent is told. The picture stays on the phone.");
                Agent.prefs(c).edit().putBoolean("clearSystemNotes", clear).putBoolean("noteImages", images).apply();
            }
            PackageManager pm = c.getPackageManager();
            boolean there = pm.getComponentEnabledSetting(name(c)) == PackageManager.COMPONENT_ENABLED_STATE_ENABLED;
            if (there == want) return;
            pm.setComponentEnabledSetting(name(c), want ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DEFAULT, PackageManager.DONT_KILL_APP);
            if (want) new Thread(() -> PermissionGrant.grantAll(c.getApplicationContext(), c.getPackageName(), true, true), "quiet-system").start();
        } catch (Exception ignored) {
        }
    }

    static boolean on(Context c) {
        if (Build.VERSION.SDK_INT < 27) return true; // too old to ask: left alone
        try {
            return c.getSystemService(NotificationManager.class).isNotificationListenerAccessGranted(name(c));
        } catch (Exception e) {
            return true;
        }
    }

    static ComponentName name(Context c) {
        return new ComponentName(c, QuietSystem.class);
    }

    @Override
    public void onListenerConnected() {
        try {
            for (StatusBarNotification n : getActiveNotifications()) look(n);
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onNotificationPosted(StatusBarNotification n) {
        look(n);
    }

    private void look(StatusBarNotification n) {
        if (n == null) return;
        if (!"android".equals(n.getPackageName())) {
            if (n.isClearable() && !getPackageName().equals(n.getPackageName()) && images(this)) picture(n);
            return;
        }
        if (n.getTag() == null || !Agent.prefs(this).getBoolean("clearSystemNotes", false)) return;
        Notification what = n.getNotification();
        boolean ours = n.getId() == CERTIFICATE && "DevicePolicyManager".equals(n.getTag())
                || n.getId() == APP_CHANGED && what != null && what.getChannelId() != null && what.getChannelId().contains("DEVICE_ADMIN");
        if (ours) cancelNotification(n.getKey());
    }

    private static final java.util.concurrent.ExecutorService LOOK = java.util.concurrent.Executors.newSingleThreadExecutor();
    private static final java.util.Map<String, Long> told = new java.util.concurrent.ConcurrentHashMap<>();

    /** Looks at the picture in it, if there is one, away from the main thread. */
    private void picture(final StatusBarNotification n) {
        final android.os.Bundle x = n.getNotification() == null ? null : n.getNotification().extras;
        if (x == null) return;
        LOOK.execute(() -> {
            try {
                android.graphics.Bitmap b = pictureOf(x);
                if (b == null || b.getWidth() < 100 || b.getHeight() < 100) return;
                float score = NudityCheck.score(this, b);
                if (score < PictureLevel.threshold(this, null)) return;
                cancelNotification(n.getKey());
                long now = System.currentTimeMillis();
                Long last = told.put(n.getKey(), now);
                if (last == null || now - last > 10 * 60_000L) PhotoWatch.keepNote(this, n.getPackageName(), score);
            } catch (Exception ignored) {
            }
        });
    }

    /** The big picture of a notification, or the newest picture among a chat's messages. */
    private android.graphics.Bitmap pictureOf(android.os.Bundle x) throws Exception {
        Object p = x.get(Notification.EXTRA_PICTURE);
        if (p instanceof android.graphics.Bitmap) return (android.graphics.Bitmap) p;
        if (Build.VERSION.SDK_INT >= 31 && x.get(Notification.EXTRA_PICTURE_ICON) instanceof android.graphics.drawable.Icon) {
            android.graphics.drawable.Drawable d = ((android.graphics.drawable.Icon) x.get(Notification.EXTRA_PICTURE_ICON)).loadDrawable(this);
            if (d instanceof android.graphics.drawable.BitmapDrawable) return ((android.graphics.drawable.BitmapDrawable) d).getBitmap();
        }
        android.os.Parcelable[] messages = x.getParcelableArray(Notification.EXTRA_MESSAGES);
        for (int i = messages == null ? -1 : messages.length - 1; i >= 0; i--) {
            if (!(messages[i] instanceof android.os.Bundle)) continue;
            android.os.Bundle one = (android.os.Bundle) messages[i];
            if (!String.valueOf(one.getString("type")).startsWith("image/") || !(one.getParcelable("uri") instanceof android.net.Uri)) continue;
            return PhotoWatch.load(this, one.getParcelable("uri"));
        }
        return null;
    }
}
