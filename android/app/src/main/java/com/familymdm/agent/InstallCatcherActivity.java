package com.familymdm.agent;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

/**
 * Shown instead of Android's installer whenever an app (or a downloaded file) asks to install an app: "Installing this
 * app is not allowed". The file is kept by LockGuard (HeldInstalls) and the dashboard is asked at once; the parent
 * approves it there, or the child enters a one-time install code here. Either way LockGuard installs it itself.
 */
public class InstallCatcherActivity extends Activity {
    private static final int REQUEST_CODE = 1;
    private JSONObject held;
    private String problem;
    private TextView status;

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
        new Thread(() -> {
            try {
                JSONObject o = HeldInstalls.hold(this, uri, fromPkg);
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
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        int pad = Ui.dp(this, 28);
        root.setPadding(pad, pad, pad, pad);
        root.setBackgroundColor(Ui.color(this, R.color.m3_surface));
        TextView icon = new TextView(this);
        icon.setText("🛡️");
        icon.setTextSize(52);
        icon.setGravity(Gravity.CENTER);
        root.addView(icon);
        String name = held == null ? "this app" : held.optString("label");
        TextView t = Ui.headline(this, "Installing " + name + " is not allowed");
        t.setGravity(Gravity.CENTER);
        Ui.add(root, t, 12);
        String body = problem != null ? problem
                : held == null ? "One moment…"
                : (UserActivity.menuOn(this, "codes") ? "Your parent was asked and can approve it from their dashboard. Or ask a parent or the administrator for a one-time install code and enter it here."
                        : "Your parent was asked. If they say yes, it installs by itself.")
                + "\n\n" + HeldInstalls.describe(held);
        TextView m = Ui.body(this, body, false);
        m.setGravity(Gravity.CENTER);
        Ui.add(root, m, 12);
        if (held != null && UserActivity.menuOn(this, "codes")) {
            Ui.add(root, Ui.button(this, "I have a code", Ui.TONAL, v -> startActivityForResult(new Intent(this, CodeEntryActivity.class)
                    .putExtra(CodeEntryActivity.EXTRA_TITLE, "Install " + held.optString("label"))
                    .putExtra(CodeEntryActivity.EXTRA_SUBTITLE, "Enter the one-time install code you were given.")
                    .putExtra(CodeEntryActivity.EXTRA_BUTTON, "Install"), REQUEST_CODE)), 24);
        }
        status = Ui.body(this, "", true);
        status.setGravity(Gravity.CENTER);
        Ui.add(root, status, 8);
        Ui.add(root, Ui.button(this, "Close", Ui.OUTLINED, v -> finish()), 12);
        ScrollView sv = new ScrollView(this);
        sv.addView(root);
        setContentView(sv);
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
