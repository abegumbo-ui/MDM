package com.familymdm.web;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;

import org.mozilla.geckoview.GeckoResult;
import org.mozilla.geckoview.GeckoRuntime;
import org.mozilla.geckoview.GeckoRuntimeSettings;
import org.mozilla.geckoview.GeckoSession;
import org.mozilla.geckoview.WebNotification;
import org.mozilla.geckoview.WebNotificationDelegate;

import java.util.HashMap;
import java.util.Map;

/** The one engine of this app, with websites' notifications connected. Started by the screen, or by a notification that comes in while nothing is open. */
final class Engine {
    private Engine() {}

    static final String TAP = "notification";
    private static GeckoRuntime runtime;
    /** What is up there now, so that a tap reaches the website. Only on the screen's thread. */
    private static final Map<String, WebNotification> showing = new HashMap<>();
    static volatile Runnable onShown;

    /** On the screen's thread. */
    static GeckoRuntime get(Context any) {
        if (runtime != null) return runtime;
        Context c = any.getApplicationContext();
        // LockGuard looks into pages with a certificate of its own, which it puts on the phone: the engine must take the phone's certificates too.
        runtime = GeckoRuntime.create(c, new GeckoRuntimeSettings.Builder().enterpriseRootsEnabled(true).build());
        runtime.getWebPushController().setDelegate(new Push(c));
        runtime.setServiceWorkerDelegate(url -> { // a tapped notification opens its page
            MainActivity m = MainActivity.live;
            if (m != null) return GeckoResult.fromValue(m.forNotification(url));
            c.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url), c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            return GeckoResult.fromValue((GeckoSession) null);
        });
        runtime.setWebNotificationDelegate(new WebNotificationDelegate() {
            @Override
            public void onShowNotification(WebNotification n) {
                show(c, n);
            }

            @Override
            public void onCloseNotification(WebNotification n) {
                showing.remove(key(n));
                c.getSystemService(NotificationManager.class).cancel(key(n), 1);
            }
        });
        return runtime;
    }

    private static String key(WebNotification n) {
        return n.source + "|" + n.tag;
    }

    private static void show(Context c, WebNotification n) {
        NotificationManager m = c.getSystemService(NotificationManager.class);
        m.createNotificationChannel(new NotificationChannel("sites", "Websites", NotificationManager.IMPORTANCE_HIGH));
        String key = key(n), host = n.source == null ? null : Uri.parse(n.source).getHost();
        Intent tap = new Intent(c, MainActivity.class).setAction(TAP).setData(Uri.fromParts("notification", key, null)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                .putExtra("key", key).putExtra("site", n.source);
        Notification.Builder b = new Notification.Builder(c, "sites").setSmallIcon(R.drawable.ic_bell).setContentTitle(n.title).setContentText(n.text)
                .setStyle(new Notification.BigTextStyle().bigText(n.text)).setSubText(host).setAutoCancel(true)
                .setContentIntent(PendingIntent.getActivity(c, 0, tap, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        showing.put(key, n);
        m.notify(key, 1, b.build());
        n.show();
        Runnable done = onShown;
        if (done != null) done.run();
    }

    /** True when the website itself takes the tap; false when the app was closed since, and only its page can be opened. */
    static boolean tapped(String key) {
        WebNotification n = showing.remove(key);
        if (n == null) return false;
        n.click();
        return true;
    }

    static boolean mayNotify(Context c) {
        return Build.VERSION.SDK_INT < 33 || c.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) == android.content.pm.PackageManager.PERMISSION_GRANTED;
    }
}
