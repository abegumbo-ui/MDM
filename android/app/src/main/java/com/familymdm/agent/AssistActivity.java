package com.familymdm.agent;

import android.app.Activity;
import android.os.Bundle;

/** The assistant button while Google is locked (see AssistKey): Gemini opens if it may be used, otherwise our page. Shows nothing of its own. */
public class AssistActivity extends Activity {
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (!BlockAccessibilityService.assistant(this)) AppBlockedActivity.show(this, Protection.crashes(this, Protection.GEMINI) ? Protection.GEMINI : Protection.GOOGLE);
        finish();
    }
}
