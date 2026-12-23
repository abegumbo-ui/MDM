package com.familymdm.agent;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

/** The Administrator (master) code: the shared number-pad screen (CodeEntryActivity), then the dashboard for this phone. */
public class AdminCodeActivity extends Activity {
    private static final int ASK = 1;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (savedInstanceState == null) ask(null);
    }

    /** wrong: why the last code was not accepted, or null. */
    private void ask(String wrong) {
        startActivityForResult(new Intent(this, CodeEntryActivity.class)
                .putExtra(CodeEntryActivity.EXTRA_TITLE, "Parent code")
                .putExtra(CodeEntryActivity.EXTRA_SUBTITLE, "Opens the settings for this phone")
                .putExtra(CodeEntryActivity.EXTRA_ERROR, wrong)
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
            Say.it(this, "This phone is only managed from the dashboard. The code isn't accepted here.", true);
            finish();
            return;
        }
        new Thread(() -> {
            final String err = Master.check(this, code == null ? "" : code);
            runOnUiThread(() -> {
                if (err != null) {
                    ask(err); // try again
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
