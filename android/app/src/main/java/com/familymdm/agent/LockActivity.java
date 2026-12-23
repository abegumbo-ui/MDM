package com.familymdm.agent;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.view.View;
import android.widget.EditText;
import android.widget.TextView;

/**
 * Full-screen timed lock: shows the administrator's message and a countdown. It runs in lock-task
 * mode, so Home, Recents and notifications are unavailable until the time is up or it is unlocked.
 * The dashboard's "Unlock now", or the master code ("Administrator unlock"), ends it early.
 */
public class LockActivity extends Screen {
    static volatile boolean alive;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private TextView countdown;

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            long until = Agent.prefs(LockActivity.this).getLong("lockUntil", 0);
            long left = until - System.currentTimeMillis();
            if (until == 0 || left <= 0) {
                finishLock();
                return;
            }
            long s = left / 1000;
            countdown.setText(s >= 3600
                    ? String.format("%d:%02d:%02d", s / 3600, (s % 3600) / 60, s % 60)
                    : String.format("%d:%02d", s / 60, s % 60));
            try {
                ActivityManager am = (ActivityManager) getSystemService(ACTIVITY_SERVICE);
                if (am.getLockTaskModeState() == ActivityManager.LOCK_TASK_MODE_NONE) startLockTask();
            } catch (Exception ignored) {
            }
            handler.postDelayed(this, 1000);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        alive = true;
        setShowWhenLocked(true);
        setTurnScreenOn(true);

        // Bedtime is night blue with the moon, used-up time the color of a warning, a lock from the parent the look's own color.
        final boolean ours = ScreenTime.lockIsOurs(this);
        String msg = Agent.prefs(this).getString("lockMsg", "");
        boolean night = ours && msg.startsWith("Bedtime");
        boolean online = !Agent.standalone(this) && Agent.prefs(this).getString("token", null) != null;
        Theme t = Ui.th(this);
        long until = Agent.prefs(this).getLong("lockUntil", 0);
        Stage s = night ? Stage.state(this, t.heroNight).icon(R.drawable.ic_moon_fill) : ours ? Stage.state(this, t.heroWarn).icon(R.drawable.ic_hourglass) : Stage.plain(this).icon(R.drawable.ic_lock_tile);
        TextView title = s.title(night ? "Good night" : ours ? "Time's up for today" : "This phone is locked");
        title.setOnLongClickListener(v -> {
            promptMaster();
            return true;
        });
        if (!ours && !msg.isEmpty()) s.text(msg); // the parent's own words
        countdown = Ui.text(this, "", 44, true, s.ink);
        countdown.setFontFeatureSettings("tnum");
        s.middle(countdown, 26);
        s.middle(Ui.text(this, night ? "Opens at " + Ui.time(this, until) : ours ? "Opens again tomorrow" : "until it opens", 16, false, s.soft(0.8f)), 6);

        if (ours && online) {
            s.panel(AskBox.time(this, () -> {
                page.pushUp();
                paintAsk();
            }));
            ask = s.main("Ask for more time", v -> page.pull());
        }
        // A locked phone can still call the allowed numbers (the parents), up to three, and for help; the parent's code opens it.
        java.util.List<View> round = new java.util.ArrayList<>();
        for (String num : Calls.allowedNumbers(this)) {
            if (round.size() >= 3) break;
            String name = Calls.contactName(this, num);
            round.add(s.round(R.drawable.ic_call, name != null && !name.isEmpty() ? name : num, "Call " + (name != null && !name.isEmpty() ? name : num), v -> dial("tel:" + num)));
        }
        round.add(s.round(R.drawable.ic_warn, "Emergency", "Emergency call", v -> dial(null)));
        round.add(s.round(R.drawable.ic_key, "Code", "Parent code", v -> promptMaster()));
        s.rounds(round);
        page = s;
        if (ask != null) paintAsk();
        s.show();
    }

    private Stage page;
    private android.widget.Button ask;

    private void paintAsk() {
        if (AskLog.waitingFor(this, "time") != null) page.rest(ask, "Asked", R.drawable.ic_check);
        else page.wake(ask, "Ask for more time");
    }

    private void dial(String number) {
        try {
            Intent i = new Intent(Intent.ACTION_DIAL).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(number == null ? i : i.setData(android.net.Uri.parse(number)));
        } catch (Exception e) {
            Say.it(this, "No phone app available.", true);
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        alive = true;
        handler.removeCallbacks(tick);
        tick.run();
    }

    @Override
    protected void onDestroy() {
        alive = false;
        handler.removeCallbacksAndMessages(null);
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if (page != null) page.pushUp(); // nothing else: the phone is locked
    }

    private void finishLock() {
        if (Agent.prefs(this).getLong("lockUntil", 0) != 0) Actions.endTimedLock(this);
        try {
            stopLockTask();
        } catch (Exception ignored) {
        }
        alive = false;
        finish();
    }

    private void promptMaster() {
        final EditText input = Ui.field(this, "Code");
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        Ui.alertDialog(this)
                .setTitle("Parent code")
                .setMessage("Opens the phone before its time.")
                .setView(input)
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Unlock", (d, w) -> {
                    final String code = input.getText().toString();
                    new Thread(() -> {
                        final String err = Master.check(this, code);
                        runOnUiThread(() -> {
                            if (err != null) {
                                Say.it(this, err, true);
                            } else {
                                Agent.addEvent(this, "local", "Master code on phone: unlocked the timed lock");
                                // A screen-time lock would come straight back, so the code also gives half an hour.
                                if (ScreenTime.lockIsOurs(this)) ScreenTime.grant(this, 30, "the administrator's code on the phone");
                                Actions.endTimedLock(this);
                                finishLock();
                            }
                        });
                    }).start();
                })
                .show();
    }
}
