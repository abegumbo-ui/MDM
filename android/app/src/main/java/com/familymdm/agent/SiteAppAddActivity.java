package com.familymdm.agent;

import android.app.Activity;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;

/** Puts one website's icon on the home screen (SiteApps): Android asks, LockGuard presses "Add", and this page closes by itself. */
public class SiteAppAddActivity extends Activity {
    private final Handler main = new Handler(Looper.getMainLooper());
    private SiteApps.Site site;
    private int looks;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        site = SiteApps.byId(this, String.valueOf(getIntent().getStringExtra("id")));
        if (site == null) {
            finish();
            return;
        }
        Stage s = Stage.plain(this).icon(R.drawable.ic_check);
        s.title("Adding " + site.name);
        s.text("Its icon goes on the home screen. If the phone asks, press Add.");
        s.main("Add", v -> ask());
        s.show();
        if (saved == null) main.postDelayed(this::ask, 500);
    }

    private void ask() {
        if (isFinishing()) return;
        if (!SiteApps.pin(this, site)) {
            Agent.addEvent(this, "app", site.name + ": this home screen takes no icons from apps");
            finish();
            return;
        }
        looks = 0;
        main.removeCallbacks(look);
        main.postDelayed(look, 700);
    }

    private final Runnable look = new Runnable() {
        @Override
        public void run() {
            if (SiteApps.isPinned(SiteAppAddActivity.this, site.id)) {
                Agent.addEvent(SiteAppAddActivity.this, "app", site.name + " is on the home screen");
                SiteApps.doneAdding();
                finish();
                return;
            }
            BlockAccessibilityService s = BlockAccessibilityService.running();
            if (s != null) SiteApps.onScreen(s);
            if (++looks < 60) main.postDelayed(this, 700);
            else finish();
        }
    };

    @Override
    protected void onDestroy() {
        super.onDestroy();
        main.removeCallbacksAndMessages(null);
        SiteApps.doneAdding();
    }
}
