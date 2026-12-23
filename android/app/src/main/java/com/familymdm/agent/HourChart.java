package com.familymdm.agent;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.view.View;

/** Today's screen time, one bar for each hour, with the hour of the day under it. The hour it is now is in the look's color. */
final class HourChart extends View {
    private final int[] minutes;
    private final int nowHour;
    private final Theme t;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);

    HourChart(Context c, int[] minutes, int nowHour) {
        super(c);
        this.minutes = minutes;
        this.nowHour = nowHour;
        t = Ui.th(c);
        int most = 0;
        for (int i = 0; i < minutes.length; i++) if (minutes[i] > minutes[most]) most = i;
        setContentDescription("Screen time by the hour. Most at " + hour(most) + ": " + minutes[most] + " minutes.");
    }

    private int dp(float v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    @Override
    protected void onMeasure(int w, int h) {
        setMeasuredDimension(MeasureSpec.getSize(w), dp(112));
    }

    @Override
    protected void onDraw(Canvas g) {
        float right = getWidth() - dp(30), bottom = getHeight() - dp(20), top = dp(8);
        paint.setTextSize(android.util.TypedValue.applyDimension(android.util.TypedValue.COMPLEX_UNIT_SP, 11, getResources().getDisplayMetrics()));
        // The scale: a full hour, half an hour, none.
        String[] marks = {"60m", "30m", "0"};
        for (int i = 0; i < 3; i++) {
            float y = top + (bottom - top) * i / 2f;
            paint.setColor(t.outline);
            g.drawRect(0, y, right, y + Math.max(1, dp(0.5f)), paint);
            paint.setColor(t.muted);
            paint.setTextAlign(Paint.Align.RIGHT);
            g.drawText(marks[i], getWidth(), y + dp(4), paint);
        }
        float slot = right / 24f, wide = Math.min(dp(8), slot * 0.62f), r = wide / 2f;
        for (int h = 0; h < 24; h++) {
            int m = Math.min(60, minutes[h]);
            if (m <= 0) continue;
            float high = Math.max(wide * 0.6f, (bottom - top) * m / 60f), x = slot * h + (slot - wide) / 2f;
            paint.setColor(h == nowHour ? t.accent : t.light ? mix(t.accent, t.surface, 0.45f) : mix(t.accent, t.surface, 0.5f));
            g.save();
            g.clipRect(x, top, x + wide, bottom);
            g.drawRoundRect(x, bottom - high, x + wide, bottom + r, r, r, paint); // round on top, flat on the line
            g.restore();
        }
        paint.setColor(t.muted);
        String[] s = {"12 AM", "6 AM", "Noon", "6 PM"};
        for (int i = 0; i < s.length; i++) {
            paint.setTextAlign(i == 0 ? Paint.Align.LEFT : Paint.Align.CENTER);
            g.drawText(s[i], right * i / 4f, getHeight() - dp(3), paint);
        }
    }

    private static String hour(int h) {
        return (h % 12 == 0 ? 12 : h % 12) + (h < 12 ? " AM" : " PM");
    }

    /** part of a over b, as a solid color. */
    static int mix(int a, int b, float part) {
        int out = 0xFF;
        for (int s = 16; s >= 0; s -= 8) out = (out << 8) | Math.round(((a >> s) & 255) * part + ((b >> s) & 255) * (1 - part));
        return out;
    }
}
