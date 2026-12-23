package com.familymdm.agent;

import android.app.Activity;
import android.content.Context;

/** Every one of LockGuard's own screens that takes the look: with the words as big as chosen (Customize, "Size"). */
abstract class Screen extends Activity {
    @Override
    protected void attachBaseContext(Context c) {
        super.attachBaseContext(Theme.sized(c));
    }
}
