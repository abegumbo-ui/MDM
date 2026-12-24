package com.familymdm.agent;

import android.app.Activity;
import android.os.Bundle;

/**
 * The second way to Gemini's pop-up, for a phone that refuses the first (AssistKey.press): Android's public call for it. Only the screen in front may make
 * it, so this is one: see-through, and gone again as soon as the pop-up was asked for.
 */
public class AssistAskActivity extends Activity {
    private boolean asked;

    @Override
    public void onWindowFocusChanged(boolean inFront) {
        super.onWindowFocusChanged(inFront);
        if (!inFront || asked) return;
        asked = true;
        boolean came = false;
        try {
            Bundle b = new Bundle();
            b.putInt(AssistKey.HOW, getIntent().getIntExtra(AssistKey.HOW, AssistKey.HELD));
            came = showAssist(b);
        } catch (RuntimeException refused) {
            // Gemini opens as a whole app instead
        }
        if (!came) BlockAccessibilityService.noPopUp();
        getWindow().getDecorView().postDelayed(this::finish, came ? 600 : 0); // gone too soon, and the call is dropped
    }

    @Override
    protected void onStop() {
        super.onStop();
        if (!isFinishing()) finish();
    }
}
