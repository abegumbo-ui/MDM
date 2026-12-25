package com.familymdm.agent;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.widget.TextView;

import org.json.JSONObject;

/**
 * Shown instead of Android's installer whenever an app (or a downloaded file) asks to install an app: "Installing this
 * app is not allowed". The file is kept by LockGuard (HeldInstalls) and the dashboard is asked at once; the parent
 * approves it there, or the child enters a one-time install code here. Either way LockGuard installs it itself.
 */
public class InstallCatcherActivity extends Screen {
    private static final int REQUEST_CODE = 1;
    private JSONObject held;
    private String problem;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        Intent i = getIntent();
        final Uri uri = i == null ? null : i.getData();
        String from = null;
        try {
            Uri ref = getReferrer();
            if (ref != null && "android-app".equals(ref.getScheme())) from = ref.getHost();
        } catch (Exception ignored) {
        }
        final String fromPkg = from;
        build();
        if (uri == null) {
            problem = "There was no app file.";
            build();
            return;
        }
        final String mode = AppFiles.mode(this);
        if (AppFiles.OFF.equals(mode)) {
            problem = "Apps from a file can't be installed on this phone.";
            build();
            return;
        }
        new Thread(() -> {
            try {
                JSONObject o = HeldInstalls.hold(this, uri, fromPkg);
                if (AppFiles.SELF.equals(mode)) { // nobody has to be asked
                    String msg;
                    try {
                        HeldInstalls.install(this, o.optString("id"));
                        msg = "Installing " + o.optString("label") + "…";
                    } catch (Exception e) {
                        msg = "Install failed: " + e.getMessage();
                    }
                    final String shown = msg;
                    runOnUiThread(() -> {
                        Say.it(this, shown, true);
                        finish();
                    });
                    return;
                }
                // An app that may update itself: its new version goes in at once.
                if (HeldInstalls.selfUpdateAllowed(this, o)) {
                    String msg;
                    try {
                        msg = HeldInstalls.install(this, o.optString("id"));
                        Agent.addEvent(this, "install", "Updated by itself (allowed): " + HeldInstalls.describe(o));
                    } catch (Exception e) {
                        msg = "Update failed: " + e.getMessage();
                    }
                    final String shown = msg.startsWith("Update failed") ? msg : "Updating " + o.optString("label") + "…";
                    runOnUiThread(() -> {
                        Say.it(this, shown, true);
                        finish();
                    });
                    return;
                }
                // Straight to the dashboard: "wants to install ..." with Approve.
                Agent.addAppRequest(this, "install", o.optString("id"), HeldInstalls.describe(o));
                Agent.addEvent(this, "install", "Tried to install " + HeldInstalls.describe(o) + ": held until you approve it");
                AgentService.requestSync();
                held = o;
            } catch (Exception e) {
                problem = "This file could not be read (" + e.getMessage() + ").";
            }
            runOnUiThread(this::build);
        }, "hold-install").start();
    }

    private void build() {
        Stage s = Stage.plain(this);
        android.graphics.drawable.Drawable d = held == null ? null : HeldInstalls.icon(this, held);
        if (d != null) s.app(d);
        else s.icon(problem != null ? R.drawable.ic_warn : R.drawable.ic_shield_line);
        s.title(problem != null ? "That didn't work" : held == null ? "One moment" : held.optString("label") + " needs your parent's OK");
        s.text(problem != null ? problem : held == null ? "LockGuard is looking at the app."
                : (UserActivity.menuOn(this, "codes") ? "They were asked just now. When they say yes, it installs by itself. With a one-time code you can install it here."
                        : "They were asked just now. When they say yes, it installs by itself."));
        if (held != null) {
            TextView what = s.text(HeldInstalls.describe(held));
            what.setTextSize(14);
            what.setTextColor(s.soft(0.74f));
        }
        if (held != null && UserActivity.menuOn(this, "codes")) {
            s.main("I have a code", v -> startActivityForResult(new Intent(this, CodeEntryActivity.class)
                    .putExtra(CodeEntryActivity.EXTRA_TITLE, "Install " + held.optString("label"))
                    .putExtra(CodeEntryActivity.EXTRA_SUBTITLE, "Type the one-time code you were given")
                    .putExtra(CodeEntryActivity.EXTRA_BUTTON, "Install"), REQUEST_CODE));
            s.quiet("Close", v -> finish());
        } else s.main("OK", v -> finish());
        s.show();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQUEST_CODE || resultCode != RESULT_OK || data == null || held == null) return;
        String code = data.getStringExtra(CodeEntryActivity.EXTRA_CODE);
        CodeRedeem.redeem(this, "install", code == null ? "" : code.trim(), err -> {
            if (err != null) {
                Say.it(this, err, true);
                return;
            }
            final String id = held.optString("id");
            new Thread(() -> {
                String msg;
                try {
                    msg = HeldInstalls.install(this, id);
                } catch (Exception e) {
                    msg = "Install failed: " + e.getMessage();
                }
                final String shown = msg;
                runOnUiThread(() -> {
                    Say.it(this, shown, true);
                    finish();
                });
            }, "install-held").start();
        });
    }
}
