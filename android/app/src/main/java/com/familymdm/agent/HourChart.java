package com.familymdm.agent;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.view.MotionEvent;
import android.view.View;

import java.util.ArrayList;
import java.util.List;

/**
 * Today's screen time on the block of strong color: one bar for each hour, a dot for an hour without any, and the hours of school and bedtime
 * as a lighter band behind them. The hour it is now is the strongest. A finger on a bar shows its minutes.
 */
final class HourChart extends View implements DayView.Hours {
    private static final class Band {
        final float from, to;
        final String name;

        Band(float from, float to, String name) {
            this.from = from;
            this.to = to;
            this.name = name;
        }
    }

    private int[] minutes = new int[24];
    private final int nowHour, ink, bar;
    private final List<Band> bands = new ArrayList<>();
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private float grown = 1f;
    private int touched = -1;

    HourChart(Context c, int nowHour, int ink, int bar) {
        super(c);
        this.nowHour = nowHour;
        this.ink = ink;
        this.bar = bar;
        paint.setTypeface(Ui.REGULAR);
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_YES);
    }

    @Override
    public void band(int from, int to, String name) {
        if (to > from) bands.add(new Band(from / 60f, to / 60f, name));
    }

    /** For a phone that reads the screen out loud. */
    static String inWords(Context c, int[] m) {
        int most = 0;
        for (int i = 0; i < 24; i++) if (m[i] > m[most]) most = i;
        return m[most] == 0 ? "Nothing by the hour yet" : "Screen time by the hour. The most at " + hour(c, most) + ": " + m[most] + " minutes.";
    }

    @Override
    public void set(int[] m, boolean grow) {
        minutes = m;
        setContentDescription(inWords(getContext(), m));
        if (grow) {
            ValueAnimator a = ValueAnimator.ofFloat(0f, 1f);
            a.setDuration(520);
            a.setInterpolator(new android.view.animation.DecelerateInterpolator(1.6f));
            a.addUpdateListener(x -> {
                grown = (float) x.getAnimatedValue();
                invalidate();
            });
            a.start();
        } else {
            grown = 1f;
            invalidate();
        }
    }

    private int peak() {
        int most = 0;
        for (int i = 0; i < 24; i++) if (minutes[i] > minutes[most]) most = i;
        return most;
    }

    private float d(float v) {
        return Ui.px(getContext(), v);
    }

    private int ink(float part) {
        return (Math.round(255 * part) << 24) | (ink & 0xFFFFFF);
    }

    @Override
    protected void onMeasure(int w, int h) {
        setMeasuredDimension(MeasureSpec.getSize(w), Math.round(d(122)));
    }

    @Override
    protected void onDraw(Canvas g) {
        float w = getWidth(), slot = w / 24f, wide = Math.min(d(10), slot * 0.62f), r = wide / 2f, base = getHeight() - d(25), room = base - d(30);
        float sp = getResources().getDisplayMetrics().scaledDensity;
        paint.setTextSize(11.5f * sp);
        paint.setTextAlign(Paint.Align.LEFT);
        for (Band b : bands) {
            paint.setColor(ink(0.12f));
            g.drawRoundRect(b.from * slot, d(3), Math.min(w, b.to * slot), base + d(1), d(7), d(7), paint);
            if (b.name != null && paint.measureText(b.name) + d(14) <= (b.to - b.from) * slot) {
                paint.setColor(ink(0.85f));
                g.drawText(b.name, b.from * slot + d(7), d(18), paint);
            }
        }
        int most = peak(), top = Math.max(15, minutes[most]);
        for (int h = 0; h < 24; h++) {
            float x = slot * h + (slot - wide) / 2f;
            if (minutes[h] <= 0) {
                paint.setColor(ink(0.32f));
                g.drawCircle(x + r, base - d(2), d(1.7f), paint);
                continue;
            }
            float high = Math.max(wide, room * Math.min(60, minutes[h]) / top) * grown;
            boolean strong = touched >= 0 ? h == touched : nowHour > 23 || h == nowHour; // a day that is over: all alike
            paint.setColor(bar);
            paint.setAlpha(strong ? 255 : 128);
            g.drawRoundRect(x, base - Math.max(wide, high), x + wide, base, r, r, paint);
        }
        // The minutes of the hour under the finger, or of the fullest hour.
        int say = touched >= 0 ? touched : bands.isEmpty() && minutes[most] > 0 ? most : -1;
        if (say >= 0) {
            paint.setTypeface(Ui.BOLD);
            paint.setColor(ink(0.95f));
            String s = touched >= 0 ? hour(getContext(), say) + ": " + minutes[say] + " min" : minutes[say] + " min";
            float tw = paint.measureText(s), x = Math.max(0, Math.min(w - tw, slot * (say + 0.5f) - tw / 2));
            float high = minutes[say] <= 0 ? 0 : Math.max(wide, room * Math.min(60, minutes[say]) / top);
            g.drawText(s, x, touched >= 0 ? d(18) : base - high - d(8), paint);
            paint.setTypeface(Ui.REGULAR);
        }
        paint.setColor(ink(0.7f));
        for (int h = 0; h < 24; h += 6) {
            String s = hour(getContext(), h);
            float tw = paint.measureText(s);
            g.drawText(s, h == 0 ? 0 : slot * (h + 0.5f) - tw / 2, getHeight() - d(5), paint);
        }
    }

    @Override
    public boolean onTouchEvent(MotionEvent e) {
        int a = e.getActionMasked();
        if (a == MotionEvent.ACTION_DOWN || a == MotionEvent.ACTION_MOVE) {
            int h = Math.max(0, Math.min(23, (int) (e.getX() / (getWidth() / 24f))));
            touched = h > nowHour ? -1 : h;
        } else {
            if (a == MotionEvent.ACTION_UP) performClick();
            postDelayed(() -> {
                touched = -1;
                invalidate();
            }, a == MotionEvent.ACTION_UP ? 1200 : 0);
        }
        invalidate();
        return true;
    }

    @Override
    public boolean performClick() {
        return super.performClick();
    }

    /** "6 AM", or "6:00" on a phone with a 24-hour clock. */
    static String hour(Context c, int h) {
        if (android.text.format.DateFormat.is24HourFormat(c)) return h + ":00";
        return (h % 12 == 0 ? 12 : h % 12) + (h < 12 ? " AM" : " PM");
    }
}
