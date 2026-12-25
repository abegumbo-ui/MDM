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
 * Nothing else in LockGuard needs this, so it is the parent's choice (clearSystemNotes, off at first). While it is off, this service is switched off as a
 * whole: LockGuard is not even in Android's list of apps that may see notifications.
 */
public class QuietSystem extends NotificationListenerService {
    /** Android's own numbers for the two (SystemMessage.NOTE_PACKAGE_STATE and NOTE_SSL_CERT_INFO). */
    private static final int APP_CHANGED = 21, CERTIFICATE = 33;

    static boolean wanted(Context c) {
        return Agent.prefs(c).getBoolean("clearSystemNotes", false);
    }

    /** With every policy; costs nothing when nothing changed. */
    static void apply(final Context c, boolean want) {
        try {
            if (want != wanted(c)) Agent.prefs(c).edit().putBoolean("clearSystemNotes", want).apply();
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
        if (n == null || !"android".equals(n.getPackageName()) || n.getTag() == null) return;
        Notification what = n.getNotification();
        boolean ours = n.getId() == CERTIFICATE && "DevicePolicyManager".equals(n.getTag())
                || n.getId() == APP_CHANGED && what != null && what.getChannelId() != null && what.getChannelId().contains("DEVICE_ADMIN");
        if (ours) cancelNotification(n.getKey());
    }
}
