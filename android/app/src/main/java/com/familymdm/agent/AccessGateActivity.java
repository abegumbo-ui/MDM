package com.familymdm.agent;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.text.InputType;
import android.view.Gravity;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

/**
 * "LockGuard needs Accessibility": shown by AccessGate when LockGuard's accessibility service is off and LockGuard cannot switch
 * it on itself. Runs in lock-task mode (only LockGuard, the Settings screens with the switch, and the phone app), and closes by
 * itself the moment the service is on.
 */
public class AccessGateActivity extends Activity {
    static volatile boolean alive;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            if (!AccessGate.needed(AccessGateActivity.this)) {
                done();
                return;
            }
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
        setShowWhenLocked(false);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        int pad = Ui.dp(this, 32);
        root.setPadding(pad, pad, pad, pad);
        root.setBackgroundColor(Ui.color(this, R.color.m3_surface));

        android.widget.ImageView logo = Ui.logoView(this);
        if (logo != null) Ui.add(root, logo, 0);

        TextView title = Ui.headline(this, "LockGuard needs Accessibility");
        title.setGravity(Gravity.CENTER);
        Ui.add(root, title, 12);

        TextView why = Ui.body(this, "LockGuard keeps this phone safe with its Accessibility switch, and it is off. "
                + "The phone can be used again as soon as it is on.", false);
        why.setGravity(Gravity.CENTER);
        Ui.add(root, why, 12);

        TextView how = Ui.body(this, "Tap the button, open LockGuard in the list (under Installed apps on Samsung), and switch it on. "
                + "If Android says \"Restricted setting\", tap App info, then the ⋮ menu at the top, then \"Allow restricted settings\", and try again.", true);
        how.setGravity(Gravity.CENTER);
        Ui.add(root, how, 12);

        Ui.add(root, Ui.button(this, "Turn on Accessibility", Ui.FILLED, v -> openSwitch()), 24);
        Ui.add(root, Ui.button(this, "App info", Ui.TONAL, v -> {
            try {
                startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
            } catch (Exception e) {
                Toast.makeText(this, "Could not open App info.", Toast.LENGTH_LONG).show();
            }
        }), 8);
        Ui.add(root, Ui.button(this, "Emergency call", Ui.OUTLINED, v -> {
            try {
                startActivity(new Intent(Intent.ACTION_DIAL).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            } catch (Exception e) {
                Toast.makeText(this, "No phone app available.", Toast.LENGTH_LONG).show();
            }
        }), 8);
        Ui.add(root, Ui.button(this, "Administrator", Ui.OUTLINED, v -> promptMaster()), 8);
        setContentView(root);
    }

    /** LockGuard's own page in Accessibility where the phone has one, otherwise the Accessibility list. */
    private void openSwitch() {
        try {
            Intent d = new Intent("android.settings.ACCESSIBILITY_DETAILS_SETTINGS")
                    .putExtra(Intent.EXTRA_COMPONENT_NAME, new android.content.ComponentName(this, BlockAccessibilityService.class).flattenToString());
            if (d.resolveActivity(getPackageManager()) != null) {
                startActivity(d);
                return;
            }
        } catch (Exception ignored) {
        }
        try {
            startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
        } catch (Exception e) {
            Toast.makeText(this, "Could not open Accessibility settings.", Toast.LENGTH_LONG).show();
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
        // Stays until the switch is on.
    }

    private void done() {
        try {
            stopLockTask();
        } catch (Exception ignored) {
        }
        AccessGate.release(this);
        alive = false;
        finish();
    }

    private void promptMaster() {
        final EditText input = Ui.field(this, "Master code");
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        Ui.alertDialog(this)
                .setTitle("Administrator")
                .setView(input)
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Leave for an hour", (d, w) -> {
                    final String code = input.getText().toString();
                    new Thread(() -> {
                        final String err = Master.check(this, code);
                        runOnUiThread(() -> {
                            if (err != null) {
                                Toast.makeText(this, err, Toast.LENGTH_LONG).show();
                                return;
                            }
                            Agent.prefs(this).edit().putLong("accessGateOffUntil", System.currentTimeMillis() + 3600_000L).apply();
                            Agent.addEvent(this, "local", "Master code on phone: the Accessibility request is left alone for an hour");
                            done();
                        });
                    }).start();
                })
                .show();
    }
}
