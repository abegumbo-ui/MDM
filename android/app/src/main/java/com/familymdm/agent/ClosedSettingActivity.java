package com.familymdm.agent;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Button;

import com.familymdm.agent.sitepolicy.ClosedSettings;

import org.json.JSONObject;

/**
 * LockGuard's page in the place of Android's "Action not allowed" box in Settings (which can say only one thing for everything). A lock that keeps
 * LockGuard itself working says that it stays on, and there is nothing to ask; for any other closed setting the parent can be asked. "More info" opens
 * the parent's own link, or a short page of ours. The words are the parent's when they wrote any (policy coreWords, closedWords, infoLink).
 */
public class ClosedSettingActivity extends Screen {
    /** Android's box is still under this page; while it is put away it must not bring the page back. */
    static volatile long leftAt;

    private Stage page;
    private Button ask;
    private boolean info;

    static boolean show(Context c, String key) {
        try {
            c.startActivity(new Intent(c, ClosedSettingActivity.class).putExtra("key", key)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_NO_ANIMATION));
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        build();
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        build();
    }

    @Override
    public void onBackPressed() {
        if (page != null && page.pushUp()) return;
        if (info) build();
        else leave();
    }

    private void build() {
        info = false;
        ask = null;
        final ClosedSettings.What w = ClosedSettings.byKey(getIntent().getStringExtra("key"));
        JSONObject p = DayView.policy(this);
        String own = p.optString(w.core ? "coreWords" : "closedWords", "").trim();
        Stage s = Stage.plain(this).icon(R.drawable.ic_lock_tile);
        page = s;
        s.title(w.name + (w.key.equals("defaults") || w.key.equals("accounts") || w.key.equals("mobile") || w.key.equals("screen") || w.key.equals("developer") ? " are locked" : " is locked"));
        if (!own.isEmpty()) s.text(own);
        else if (w.core) s.text("This is part of LockGuard’s protection. It always stays on.");
        if (!w.core && AskRules.any(this)) {
            s.panel(AskBox.setting(this, w.name, why -> {
                String words = "Asks to change a setting: " + w.name + (why.isEmpty() ? "" : ". " + why);
                AdminMessages.add(this, words, null);
                Agent.addMessage(this, words);
                Agent.prefs(this).edit().putLong("askedSetting." + w.key, System.currentTimeMillis()).apply();
            }, () -> {
                page.pushUp();
                paint(w.key);
            }));
            ask = s.mainOrClose("Ask to change it", v -> page.pull(), v -> leave());
            paint(w.key);
        } else s.main("OK", v -> leave());
        // Only when it says something: the parent's own link, or why a lock of LockGuard itself stays on.
        if (w.core || p.optString("infoLink", "").startsWith("https://")) s.quiet("More info", v -> more(p.optString("infoLink", "")));
        s.show();
    }

    private void paint(String key) {
        if (ask == null) return;
        if (System.currentTimeMillis() - Agent.prefs(this).getLong("askedSetting." + key, 0) < 6 * 3600_000L) page.rest(ask, "Asked", R.drawable.ic_check);
        else page.wake(ask, "Ask to change it");
    }

    private void more(String link) {
        if (link.startsWith("https://")) {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(link)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                return;
            } catch (Exception ignored) { // no browser may be used here: our own page
            }
        }
        info = true;
        Stage s = Stage.plain(this).icon(R.drawable.ic_lock_tile);
        page = s;
        s.title("About LockGuard");
        s.text("Your parent uses LockGuard to look after this phone. The locks that protect it always stay on. Your parent decides about the rest.");
        s.main("Back", v -> build());
        s.show();
    }

    /** Back to Settings, and one step back there: that closes Android's box. */
    private void leave() {
        leftAt = System.currentTimeMillis();
        finish();
        BlockAccessibilityService.backSoon();
    }
}
