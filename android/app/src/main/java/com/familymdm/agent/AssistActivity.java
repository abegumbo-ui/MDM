package com.familymdm.agent;

import android.app.Activity;
import android.os.Bundle;

/** The assistant button while it is LockGuard's (see AssistKey): Gemini opens if it may be used, otherwise our page. Shows nothing of its own. */
public class AssistActivity extends Activity {
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        int how = AssistKey.HELD;
        try {
            how = getIntent().getIntExtra(AssistKey.HOW, how);
        } catch (RuntimeException notAndroids) {
            // Any app can start this screen, with anything in it.
        }
        String app = AssistKey.owner(this);
        if ("off".equals(AssistKey.rule(this))) Say.it(this, "The assistant is turned off on this phone.", false);
        else if (app != null && !Protection.GOOGLE.equals(app)) AppBlockedActivity.show(this, app); // another assistant, and it is locked
        else if (!BlockAccessibilityService.assistant(this, how)) AppBlockedActivity.show(this, Protection.crashes(this, Protection.GEMINI) ? Protection.GEMINI : Protection.GOOGLE);
        finish();
    }
}
