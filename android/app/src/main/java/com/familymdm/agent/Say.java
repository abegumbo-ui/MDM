package com.familymdm.agent;

import android.app.ActivityManager;
import android.content.Context;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

/**
 * LockGuard's short messages ("Sent.", "Checking in…"), drawn in the chosen look: the look's colours and the shield in its
 * accent colour, instead of Android's grey bubble with the app's purple icon (Android always shows the app icon there, and an
 * app can't change its icon while it runs).
 *
 * The drawn bubble only shows while LockGuard is on screen (Android drops drawn messages from apps in the background); from
 * the background it falls back to Android's plain message, so nothing is ever lost.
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
            LinearLayout box = new LinearLayout(c);
            box.setOrientation(LinearLayout.HORIZONTAL);
            box.setGravity(Gravity.CENTER_VERTICAL);
            int p = Ui.dp(c, 14);
            box.setPadding(p, Ui.dp(c, 12), Ui.dp(c, 18), Ui.dp(c, 12));
            GradientDrawable bg = new GradientDrawable();
            bg.setColor(t.surfaceHigh);
            bg.setCornerRadius(Ui.dp(c, 22));
            bg.setStroke(Ui.dp(c, 1), t.outline);
            box.setBackground(bg);
            box.setElevation(Ui.dp(c, 6));

            ImageView icon = new ImageView(c);
            icon.setImageResource(R.drawable.ic_shield);
            icon.setColorFilter(t.accent);
            LinearLayout.LayoutParams ilp = new LinearLayout.LayoutParams(Ui.dp(c, 22), Ui.dp(c, 22));
            ilp.rightMargin = Ui.dp(c, 12);
            box.addView(icon, ilp);

            TextView tv = new TextView(c);
            tv.setText(msg);
            tv.setTextColor(t.text);
            tv.setTextSize(15);
            tv.setMaxLines(4);
            box.addView(tv, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT));

            @SuppressWarnings("deprecation")
            Toast toast = new Toast(app);
            //noinspection deprecation
            toast.setView(box);
            toast.setDuration(len);
            //noinspection deprecation
            toast.setGravity(Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL, 0, Ui.dp(c, 110));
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
