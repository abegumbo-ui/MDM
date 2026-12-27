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

    private int ticks;
    private String shown = "";

    /** What can be opened now, and what is shut by its own hours. */
    private String openNow() {
        StringBuilder b = new StringBuilder();
        for (String p : LockedPhone.apps(this)) b.append(p).append(LockedPhone.shut(this, p) ? "-" : "+");
        return b.toString();
    }

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            long until = Agent.prefs(LockActivity.this).getLong("lockUntil", 0);
            long left = until - System.currentTimeMillis();
            if (until == 0 || left <= 0) {
                finishLock();
                return;
            }
            // The parent may change what opens now, or its hours begin: this page follows at once.
            if (++ticks % 3 == 0 && !openNow().equals(shown)) {
                Agent.dpm(LockActivity.this).setLockTaskPackages(Agent.admin(LockActivity.this), LockedPhone.packages(LockActivity.this));
                recreate();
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
        // When: the hours the parent set, not only how much longer.
        String hours = hours(night, ours);
        if (hours != null) s.text(hours);
        countdown = Ui.text(this, "", 60, true, s.ink);
        countdown.setIncludeFontPadding(false);
        countdown.setFontFeatureSettings("tnum");
        s.middle(countdown, 26);
        s.middle(Ui.text(this, "until it opens, at " + (ours && !night ? "midnight" : Ui.time(this, until)), 16, false, s.soft(0.8f)), 6);

        if (ours && online) {
            s.panel(AskBox.time(this, () -> {
                page.pushUp();
                paintAsk();
            }));
            ask = s.main("Ask for more time", v -> page.pull());
        }
        // The apps that still open now, with an open lock on their icon; help; and the parent's code.
        shown = openNow();
        java.util.List<View> apps = new java.util.ArrayList<>();
        for (final String pkg : LockedPhone.apps(this)) {
            String name = MyAppsActivity.labelOf(getPackageManager(), pkg);
            apps.add(s.openable(MyAppsActivity.iconOf(getPackageManager(), pkg), name == null ? "App" : name, !LockedPhone.shut(this, pkg), v -> LockedPhone.open(this, pkg)));
        }
        if (!apps.isEmpty()) s.apps(apps);
        java.util.List<View> round = new java.util.ArrayList<>();
        round.add(s.round(R.drawable.ic_warn, "Emergency", "Emergency call", v -> LockedPhone.emergency(this)));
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

    /** "Closed from 10:00 PM to 7:00 AM every day." or "You used your 3 hours for today." */
    private String hours(boolean night, boolean ours) {
        try {
            org.json.JSONObject st = DayView.policy(this).optJSONObject("screenTime");
            if (!ours || st == null) return null;
            if (night) {
                java.util.Calendar now = java.util.Calendar.getInstance();
                org.json.JSONObject b = ScreenTime.bedAt(st, now.get(java.util.Calendar.DAY_OF_WEEK) - 1, now.get(java.util.Calendar.HOUR_OF_DAY) * 60 + now.get(java.util.Calendar.MINUTE));
                if (b == null) return null;
                String days = SchedulesActivity.daysText(b.optJSONArray("days"));
                return "The phone is closed from " + Ui.clock(this, b.optString("from")) + " to " + Ui.clock(this, b.optString("to")) + (ScreenTime.beds(st).size() > 1 ? " tonight." : "every day".equals(days) ? " every night." : ", " + days + ".");
            }
            int limit = SchedulesActivity.dailyLimitToday(st, java.util.Calendar.getInstance().get(java.util.Calendar.DAY_OF_WEEK) - 1);
            return limit > 0 ? "You used your " + Requests.words(limit) + " for today." : null;
        } catch (Exception e) {
            return null;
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
