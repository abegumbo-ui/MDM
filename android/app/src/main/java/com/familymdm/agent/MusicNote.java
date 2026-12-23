package com.familymdm.agent;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;

/** The notification while our YouTube Music plays in the background: the song, Pause or Play, and a tap to come back. */
final class MusicNote {
    private MusicNote() {}

    private static final int ID = 7731;
    private static final String PRESSED = "com.familymdm.agent.MUSIC_BUTTON";
    static boolean shown;
    private static BroadcastReceiver button;

    static void show(YoutubeAddonActivity a, String song, boolean playing) {
        try {
            if (button == null) {
                button = new BroadcastReceiver() {
                    @Override
                    public void onReceive(Context c, Intent i) {
                        a.playPause();
                    }
                };
                if (android.os.Build.VERSION.SDK_INT >= 33) a.getApplicationContext().registerReceiver(button, new IntentFilter(PRESSED), Context.RECEIVER_NOT_EXPORTED);
                else a.getApplicationContext().registerReceiver(button, new IntentFilter(PRESSED));
            }
            NotificationManager nm = a.getSystemService(NotificationManager.class);
            NoBadge.install(nm, "music", "Music playing", NotificationManager.IMPORTANCE_LOW);
            PendingIntent open = PendingIntent.getActivity(a, ID, new Intent(a, a.getClass()).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT),
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            PendingIntent press = PendingIntent.getBroadcast(a, ID, new Intent(PRESSED).setPackage(a.getPackageName()), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            nm.notify(ID, new Notification.Builder(a, "music").setSmallIcon(android.R.drawable.ic_media_play).setContentTitle(song.isEmpty() ? "Music" : song).setContentText(playing ? "Playing" : "Paused")
                    .setContentIntent(open).setOngoing(playing).setOnlyAlertOnce(true).setVisibility(Notification.VISIBILITY_PUBLIC)
                    .addAction(new Notification.Action.Builder(null, playing ? "Pause" : "Play", press).build()).build());
            shown = true;
        } catch (Exception ignored) {
        }
    }

    static void gone(Context c) {
        shown = false;
        try {
            c.getSystemService(NotificationManager.class).cancel(ID);
        } catch (Exception ignored) {
        }
        if (button != null) {
            try {
                c.getApplicationContext().unregisterReceiver(button);
            } catch (Exception ignored) {
            }
            button = null;
        }
    }
}
