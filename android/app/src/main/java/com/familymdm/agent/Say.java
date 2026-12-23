package com.familymdm.agent;

import android.app.ActivityManager;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

/**
 * LockGuard's short messages ("Sent.", "Checking in…"): one dark line near the bottom (light on a dark look), so it stands out from the page
 * for the few seconds it is there.
 *
 * It is only drawn like this while LockGuard is on screen (Android drops drawn messages from apps in the background); from the background it
 * falls back to Android's plain message, so nothing is ever lost.
 */
final class Say {
    private Say() {}

    static void it(Context c, CharSequence msg, boolean longer) {
        if (c == null || msg == null) return;
        if (Looper.myLooper() != Looper.getMainLooper()) {
            final Context app = c.getApplicationContext();
            new Handler(Looper.getMainLooper()).post(() -> it(app, msg, longer));
            return;
        }
        Context app = c.getApplicationContext();
        int len = longer ? Toast.LENGTH_LONG : Toast.LENGTH_SHORT;
        if (!inFront()) {
            Toast.makeText(app, msg, len).show();
            return;
        }
        try {
            Theme t = Theme.get(c);
            TextView tv = Ui.text(c, msg, 15, false, t.bg);
            tv.setLineSpacing(0f, 1.12f);
            tv.setMaxLines(4);
            tv.setMaxWidth(c.getResources().getDisplayMetrics().widthPixels - Ui.dp(c, 72));
            LinearLayout box = new LinearLayout(c);
            box.setPadding(Ui.dp(c, 18), Ui.dp(c, 14), Ui.dp(c, 18), Ui.dp(c, 14));
            box.setBackground(Ui.shape(Ui.mix(t.text, t.bg, 0.94f), Ui.dp(c, Math.min(16, t.buttonRadius)), 0, 0));
            box.setElevation(Ui.dp(c, 6));
            box.addView(tv);

            @SuppressWarnings("deprecation")
            Toast toast = new Toast(app);
            //noinspection deprecation
            toast.setView(box);
            toast.setDuration(len);
            //noinspection deprecation
            toast.setGravity(Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL, 0, Ui.dp(c, 92));
            toast.show();
        } catch (Exception e) {
            Toast.makeText(app, msg, len).show();
        }
    }

    /** LockGuard screens started and not stopped (counted in Theme.install). */
    static volatile int started;

    /** Is LockGuard what's on screen right now? */
    private static boolean inFront() {
        if (started <= 0) return false;
        try {
            ActivityManager.RunningAppProcessInfo me = new ActivityManager.RunningAppProcessInfo();
            ActivityManager.getMyMemoryState(me);
            return me.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND;
        } catch (Exception e) {
            return false;
        }
    }
}
