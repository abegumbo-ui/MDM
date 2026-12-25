package com.familymdm.agent;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;

/**
 * An app that was just put on the phone and is closed, or one the parent closed: a notification says so, and a tap opens its block page, where it can be
 * asked for. Otherwise its icon is simply gone, and nobody knows why. Many at once (a plan was chosen) are one notification. The parent can switch these
 * off (blockNotes).
 */
final class ClosedNote {
    private ClosedNote() {}

    private static final String CHANNEL = "closed_apps";
    private static final int MANY = 5999;

    private static int id(String pkg) {
        return 50_000 + (pkg.hashCode() & 0xffff);
    }

    static void closed(Context c, Collection<String> pkgs) {
        try {
            JSONObject policy = new JSONObject(Agent.prefs(c).getString("policy", "{}"));
            if (pkgs.isEmpty() || !policy.optBoolean("blockNotes", true) || EmergencyUnlock.isActive(c)) return;
            List<String[]> say = new ArrayList<>();
            long now = System.currentTimeMillis();
            JSONObject told = new JSONObject(Agent.prefs(c).getString("closedTold", "{}"));
            for (String pkg : pkgs) {
                String label = MyAppsActivity.labelOf(c.getPackageManager(), pkg);
                if (label == null || StoreAccess.PKG.equals(pkg) || now - told.optLong(pkg) < 10 * 60_000L) continue;
                told.put(pkg, now);
                say.add(new String[] {pkg, label});
            }
            if (say.isEmpty()) return;
            JSONObject keep = new JSONObject();
            for (java.util.Iterator<String> it = told.keys(); it.hasNext(); ) {
                String k = it.next();
                if (now - told.optLong(k) < 10 * 60_000L) keep.put(k, told.optLong(k));
            }
            Agent.prefs(c).edit().putString("closedTold", keep.toString()).apply();
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            NoBadge.install(nm, CHANNEL, "Blocked apps", NotificationManager.IMPORTANCE_DEFAULT);
            if (say.size() > 3) {
                show(c, nm, MANY, say.size() + " apps are blocked", "Tap to see them.", AppListActivity.open(c, AppListActivity.LOCKED));
                return;
            }
            for (String[] a : say) {
                Intent page = new Intent(c, AppBlockedActivity.class).putExtra("pkg", a[0]).setData(android.net.Uri.parse("blocked:" + a[0]));
                show(c, nm, id(a[0]), a[1] + " is blocked", AskRules.app(c, a[0]) ? "Tap here to ask for it." : "It can't be used on this phone.", page);
            }
        } catch (Exception ignored) {
        }
    }

    static void opened(Context c, String pkg) {
        try {
            c.getSystemService(NotificationManager.class).cancel(id(pkg));
        } catch (Exception ignored) {
        }
    }

    static void show(Context c, NotificationManager nm, int id, String title, String text, Intent page) {
        Notification.Builder b = new Notification.Builder(c, CHANNEL).setContentTitle(title).setContentText(text).setSmallIcon(R.drawable.ic_shield).setAutoCancel(true);
        if (page != null) b.setContentIntent(PendingIntent.getActivity(c, id, page.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        nm.notify(id, b.build());
    }

    /** A line of its own, without a page behind it. */
    static void say(Context c, int id, String title, String text) {
        try {
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            NoBadge.install(nm, CHANNEL, "Blocked apps", NotificationManager.IMPORTANCE_DEFAULT);
            show(c, nm, id, title, text, null);
        } catch (Exception ignored) {
        }
    }
}
