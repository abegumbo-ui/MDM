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
import android.widget.EditText;
import android.widget.TextView;

/**
 * "LockGuard needs Accessibility": shown by AccessGate when LockGuard's accessibility service is off and LockGuard cannot switch
 * it on itself. Runs in lock-task mode (only LockGuard, the Settings screens with the switch, and the phone app), and closes by
 * itself the moment the service is on.
 */
public class AccessGateActivity extends Screen {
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

        Stage s = Stage.plain(this).icon(R.drawable.ic_shield_line);
        s.title("Turn LockGuard back on");
        s.text("LockGuard keeps this phone safe with its Accessibility switch, and that is off. The phone can be used again as soon as it is on.");
        TextView how = s.text("Press the button, open LockGuard in the list (under Installed apps on a Samsung) and switch it on. If Android says \"Restricted setting\": App info, the three dots at the top, \"Allow restricted settings\", and try again.");
        how.setTextSize(14);
        how.setTextColor(s.soft(0.76f));
        s.main("Turn it on", v -> openSwitch());
        s.other("App info", v -> {
            try {
                startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
            } catch (Exception e) {
                Say.it(this, "Could not open App info.", true);
            }
        });
        s.other("Emergency call", v -> {
            try {
                startActivity(new Intent(Intent.ACTION_DIAL).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            } catch (Exception e) {
                Say.it(this, "No phone app available.", true);
            }
        });
        s.quiet("Parent code", v -> promptMaster());
        s.show();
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
            Say.it(this, "Could not open Accessibility settings.", true);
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
        final EditText input = Ui.field(this, "Code");
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        Ui.alertDialog(this)
                .setTitle("Parent code")
                .setMessage("Leaves the phone open for an hour without it.")
                .setView(input)
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Leave it", (d, w) -> {
                    final String code = input.getText().toString();
                    new Thread(() -> {
                        final String err = Master.check(this, code);
                        runOnUiThread(() -> {
                            if (err != null) {
                                Say.it(this, err, true);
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
