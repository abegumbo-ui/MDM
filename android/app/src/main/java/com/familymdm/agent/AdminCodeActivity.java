package com.familymdm.agent;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.widget.Toast;

/** The Administrator (master) code: the shared number-pad screen (CodeEntryActivity), then the dashboard for this phone. */
public class AdminCodeActivity extends Activity {
    private static final int ASK = 1;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (savedInstanceState == null) ask();
    }

    private void ask() {
        startActivityForResult(new Intent(this, CodeEntryActivity.class)
                .putExtra(CodeEntryActivity.EXTRA_TITLE, "Administrator")
                .putExtra(CodeEntryActivity.EXTRA_SUBTITLE, "Enter the administrator code to continue.")
                .putExtra(CodeEntryActivity.EXTRA_BUTTON, "Unlock"), ASK);
        overridePendingTransition(0, 0);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != ASK) return;
        if (resultCode != RESULT_OK || data == null) {
            finish();
            return;
        }
        submit(data.getStringExtra(CodeEntryActivity.EXTRA_CODE));
    }

    private void submit(String code) {
        if (Agent.phoneAdminLocked(this)) {
            Toast.makeText(this, "This phone is managed from the dashboard only -- the code isn't accepted here.", Toast.LENGTH_LONG).show();
            finish();
            return;
        }
        new Thread(() -> {
            final String err = Master.check(this, code == null ? "" : code);
            runOnUiThread(() -> {
                if (err != null) {
                    Toast.makeText(this, err, Toast.LENGTH_LONG).show();
                    ask(); // try again
                } else {
                    Agent.prefs(this).edit().putLong("adminUntil", System.currentTimeMillis() + 10 * 60 * 1000).apply();
                    // The dashboard itself, for this phone (PanelActivity); it falls back to the phone's own screen when offline.
                    startActivity(new Intent(this, PanelActivity.class));
                    finish();
                }
            });
        }).start();
    }
}
