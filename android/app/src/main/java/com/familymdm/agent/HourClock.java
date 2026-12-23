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
 * Today's screen time as a clock with all 24 hours: noon at the top where the sun is, midnight at the bottom. Each hour is a ray, as long as the phone was used in
 * it; school and bedtime are a line along the inside. The figure of the day goes in the middle (DayView). A finger on an hour shows its minutes.
 */
final class HourClock extends View implements DayView.Hours {
    interface Told {
        /** The hour under the finger, or -1 when it is gone. */
        void hour(int h, int minutes);
    }

    private int[] minutes = new int[24];
    private final int nowHour, ink, bar;
    private final List<int[]> bands = new ArrayList<>();
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private float grown = 1f;
    private int touched = -1;
    Told told;

    HourClock(Context c, int nowHour, int ink, int bar) {
        super(c);
        this.nowHour = nowHour;
        this.ink = ink;
        this.bar = bar;
        paint.setTypeface(Ui.REGULAR);
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_YES);
    }

    @Override
    public void band(int from, int to, String name) {
        if (to > from) bands.add(new int[]{from, to});
    }

    @Override
    public void set(int[] m, boolean grow) {
        minutes = m;
        setContentDescription(HourChart.inWords(getContext(), m));
        if (!grow) {
            grown = 1f;
            invalidate();
            return;
        }
        ValueAnimator a = ValueAnimator.ofFloat(0f, 1f);
        a.setDuration(620);
        a.setInterpolator(new android.view.animation.DecelerateInterpolator(1.6f));
        a.addUpdateListener(x -> {
            grown = (float) x.getAnimatedValue();
            invalidate();
        });
        a.start();
    }

    private float d(float v) {
        return Ui.px(getContext(), v);
    }

    private int ink(float part) {
        return (Math.round(255 * part) << 24) | (ink & 0xFFFFFF);
    }

    @Override
    protected void onMeasure(int w, int h) {
        int s = Math.min(MeasureSpec.getSize(w), Math.round(d(300)));
        setMeasuredDimension(s, s);
    }

    /** From the middle to where the rays start. */
    float inside() {
        return getWidth() * 0.345f;
    }

    private static double angle(float hour) {
        return Math.toRadians(hour / 24f * 360f + 90f);
    }

    @Override
    protected void onDraw(Canvas g) {
        float c = getWidth() / 2f, in = inside(), room = c - in - d(6), wide = (float) (2 * Math.PI * in / 24f) * 0.5f;
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeCap(Paint.Cap.ROUND);
        paint.setStrokeWidth(d(3));
        float r = in - d(13);
        for (int[] b : bands) {
            paint.setColor(ink(0.4f));
            g.drawArc(c - r, c - r, c + r, c + r, b[0] / 1440f * 360f + 90f + 1.5f, (b[1] - b[0]) / 1440f * 360f - 3f, false, paint);
        }
        int most = 0;
        for (int m : minutes) most = Math.max(most, m);
        float top = Math.max(15, most);
        for (int h = 0; h < 24; h++) {
            double a = angle(h + 0.5f);
            float x = (float) Math.cos(a), y = (float) Math.sin(a);
            boolean strong = touched >= 0 ? h == touched : h == nowHour;
            if (minutes[h] <= 0) {
                paint.setStyle(Paint.Style.FILL);
                paint.setColor(ink(strong ? 0.9f : 0.32f));
                g.drawCircle(c + x * (in + wide / 2), c + y * (in + wide / 2), d(1.9f), paint);
                paint.setStyle(Paint.Style.STROKE);
                continue;
            }
            float from = in + wide / 2, to = from + Math.max(0.5f, (room - wide) * Math.min(60, minutes[h]) / top) * grown;
            paint.setColor(bar);
            paint.setAlpha(strong ? 255 : 138);
            paint.setStrokeWidth(wide);
            g.drawLine(c + x * from, c + y * from, c + x * to, c + y * to, paint);
        }
        paint.setStyle(Paint.Style.FILL);
        paint.setTextSize(11f * getResources().getDisplayMetrics().scaledDensity);
        paint.setTextAlign(Paint.Align.CENTER);
        paint.setColor(ink(0.62f));
        g.drawText("noon", c, c - in + d(29), paint);
        g.drawText("midnight", c, c + in - d(21), paint);
    }

    @Override
    public boolean onTouchEvent(MotionEvent e) {
        int a = e.getActionMasked();
        float c = getWidth() / 2f, x = e.getX() - c, y = e.getY() - c;
        if (a == MotionEvent.ACTION_DOWN && Math.hypot(x, y) < inside() - d(16)) return false; // the middle is not a clock
        if (a == MotionEvent.ACTION_DOWN || a == MotionEvent.ACTION_MOVE) {
            int h = (int) ((Math.toDegrees(Math.atan2(y, x)) - 90 + 720) % 360 / 15);
            touched = h > nowHour ? -1 : Math.max(0, Math.min(23, h));
        } else {
            if (a == MotionEvent.ACTION_UP) performClick();
            postDelayed(() -> {
                touched = -1;
                if (told != null) told.hour(-1, 0);
                invalidate();
            }, a == MotionEvent.ACTION_UP ? 1200 : 0);
            return true;
        }
        if (told != null) told.hour(touched, touched < 0 ? 0 : minutes[touched]);
        invalidate();
        return true;
    }

    @Override
    public boolean performClick() {
        return super.performClick();
    }
}
