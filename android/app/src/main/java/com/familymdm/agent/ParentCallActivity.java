package com.familymdm.agent;

import android.app.Activity;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Two things the parent can send from the dashboard (or by asking Abe): a message that comes up on the phone at once, over whatever is
 * open and over the lock screen, with a box to answer; and "ring", which plays the alarm sound at full volume, also when the phone is
 * silent, until someone presses Stop or a minute has passed. The volume goes back to what it was.
 */
public class ParentCallActivity extends Activity {
    private static final int NOTE = 7719;
    private static final int RING_SECONDS = 60;
    private static MediaPlayer player;
    private static int volumeBefore = -1;
    private static final Handler main = new Handler(Looper.getMainLooper());
    private static Runnable stopLater;

    static String message(Context c, String text) {
        String t = text == null ? "" : text.trim();
        if (t.isEmpty()) return "There was no message to show";
        if (t.length() > 300) t = t.substring(0, 300);
        AdminMessages.add(c, "From your parent: " + t, null); // stays readable under Messages
        note(c, "Message from your parent", t);
        open(c, new Intent(c, ParentCallActivity.class).putExtra("text", t));
        return "Message shown: " + t;
    }

    static String ring(Context c) {
        final Context app = c.getApplicationContext();
        main.post(() -> startRing(app));
        open(c, new Intent(c, ParentCallActivity.class).putExtra("ring", true));
        return "Ringing for up to a minute, or until someone presses Stop";
    }

    private static void open(Context c, Intent i) {
        try {
            c.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP));
        } catch (Exception ignored) { // the notification is there anyway
        }
    }

    private static void note(Context c, String title, String text) {
        try {
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            NoBadge.install(nm, "parent_message", "Messages from your parent", NotificationManager.IMPORTANCE_HIGH);
            android.app.PendingIntent tap = android.app.PendingIntent.getActivity(c, NOTE, new Intent(c, ParentCallActivity.class).putExtra("text", text)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP), android.app.PendingIntent.FLAG_UPDATE_CURRENT | android.app.PendingIntent.FLAG_IMMUTABLE);
            nm.notify(NOTE, new android.app.Notification.Builder(c, "parent_message").setSmallIcon(R.drawable.ic_shield).setContentTitle(title).setContentText(text)
                    .setStyle(new android.app.Notification.BigTextStyle().bigText(text)).setAutoCancel(true).setContentIntent(tap).build());
        } catch (Exception ignored) {
        }
    }

    private static void startRing(Context c) {
        stopRing(c);
        try {
            AudioManager am = c.getSystemService(AudioManager.class);
            volumeBefore = am.getStreamVolume(AudioManager.STREAM_ALARM);
            am.setStreamVolume(AudioManager.STREAM_ALARM, am.getStreamMaxVolume(AudioManager.STREAM_ALARM), 0);
            android.net.Uri sound = RingtoneManager.getActualDefaultRingtoneUri(c, RingtoneManager.TYPE_ALARM);
            if (sound == null) sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
            player = new MediaPlayer();
            player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
            player.setDataSource(c, sound);
            player.setLooping(true);
            player.prepare();
            player.start();
        } catch (Exception e) {
            stopRing(c);
            Agent.addEvent(c, "app", "The phone could not ring: " + e.getMessage());
            return;
        }
        stopLater = () -> stopRing(c);
        main.postDelayed(stopLater, RING_SECONDS * 1000L);
    }

    private static void stopRing(Context c) {
        if (stopLater != null) main.removeCallbacks(stopLater);
        stopLater = null;
        if (player != null) {
            try {
                player.release();
            } catch (Exception ignored) {
            }
            player = null;
        }
        if (volumeBefore >= 0) {
            try {
                c.getSystemService(AudioManager.class).setStreamVolume(AudioManager.STREAM_ALARM, volumeBefore, 0);
            } catch (Exception ignored) {
            }
            volumeBefore = -1;
        }
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        build();
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        build();
    }

    private void build() {
        final boolean ringing = getIntent().getBooleanExtra("ring", false);
        final String text = getIntent().getStringExtra("text");
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        int pad = Ui.dp(this, 28);
        root.setPadding(pad, pad, pad, pad);
        TextView small = Ui.body(this, ringing ? "Your parent is looking for this phone" : "Message from your parent", true);
        small.setGravity(Gravity.CENTER);
        root.addView(small);
        TextView big = Ui.headline(this, ringing ? "Here I am" : text == null ? "" : text);
        big.setGravity(Gravity.CENTER);
        Ui.add(root, big, 12);
        if (ringing) {
            Ui.add(root, Ui.button(this, "Stop", Ui.FILLED, v -> {
                stopRing(getApplicationContext());
                Agent.addEvent(this, "app", "Someone stopped the ringing: the phone was found");
                AgentService.requestSync();
                finish();
            }), 32);
        } else {
            final boolean canAnswer = !Agent.standalone(this) && Agent.prefs(this).getString("token", null) != null;
            final EditText answer = Ui.field(this, "Answer (optional)");
            if (canAnswer) Ui.add(root, answer, 28);
            Ui.add(root, Ui.button(this, "OK", Ui.FILLED, v -> {
                String a = canAnswer ? answer.getText().toString().trim() : "";
                if (!a.isEmpty()) {
                    AdminMessages.add(this, a, null);
                    Agent.addMessage(this, a);
                    Say.it(this, "Sent to your parent.", false);
                } else {
                    Agent.addEvent(this, "app", "Your message was read: " + text);
                }
                AgentService.requestSync();
                try {
                    getSystemService(NotificationManager.class).cancel(NOTE);
                } catch (Exception ignored) {
                }
                finish();
            }), 12);
        }
        android.widget.ScrollView scroll = new android.widget.ScrollView(this);
        scroll.setFillViewport(true);
        scroll.addView(root);
        scroll.setBackgroundColor(Ui.th(this).bg);
        setContentView(scroll);
    }
}
