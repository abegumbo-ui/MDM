package com.familymdm.agent;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.view.View;

import java.util.ArrayList;
import java.util.List;

/** Today as one bar from midnight to midnight: the hours the phone is locked (bedtime) or limited (school), and where the day is now. */
final class DayBar extends View {
    private static final class Part {
        final int from, to, color;

        Part(int from, int to, int color) {
            this.from = from;
            this.to = to;
            this.color = color;
        }
    }

    private final List<Part> parts = new ArrayList<>();
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Theme t;
    private final int now;

    DayBar(Context c, int nowMinutes) {
        super(c);
        t = Ui.th(c);
        now = nowMinutes;
    }

    /** Minutes of the day; a window past midnight is given as its two pieces. */
    void add(int from, int to, int color) {
        if (to > from) parts.add(new Part(from, to, color));
    }

    boolean empty() {
        return parts.isEmpty();
    }

    @Override
    protected void onMeasure(int w, int h) {
        setMeasuredDimension(MeasureSpec.getSize(w), Ui.dp(getContext(), 44));
    }

    @Override
    protected void onDraw(Canvas g) {
        float w = getWidth(), top = Ui.dp(getContext(), 6), bar = Ui.dp(getContext(), 12), r = bar / 2f;
        paint.setColor(t.surfaceHigh);
        g.drawRoundRect(0, top, w, top + bar, r, r, paint);
        g.save();
        android.graphics.Path shape = new android.graphics.Path();
        shape.addRoundRect(0, top, w, top + bar, r, r, android.graphics.Path.Direction.CW);
        g.clipPath(shape);
        for (Part p : parts) {
            paint.setColor(p.color);
            g.drawRect(w * p.from / 1440f, top, w * p.to / 1440f, top + bar, paint);
        }
        g.restore();
        // Now.
        float x = Math.max(Ui.dp(getContext(), 2), Math.min(w - Ui.dp(getContext(), 2), w * now / 1440f));
        paint.setColor(t.bg);
        g.drawRoundRect(x - Ui.dp(getContext(), 4), 0, x + Ui.dp(getContext(), 4), top * 2 + bar, r, r, paint);
        paint.setColor(t.text);
        g.drawRoundRect(x - Ui.dp(getContext(), 2), Ui.dp(getContext(), 1), x + Ui.dp(getContext(), 2), top * 2 + bar - Ui.dp(getContext(), 1), r, r, paint);
        // The hours under it.
        paint.setColor(t.muted);
        paint.setTextSize(android.util.TypedValue.applyDimension(android.util.TypedValue.COMPLEX_UNIT_SP, 11, getResources().getDisplayMetrics()));
        float y = getHeight() - Ui.dp(getContext(), 3);
        String[] s = {"12 AM", "6 AM", "Noon", "6 PM", "12 AM"};
        for (int i = 0; i < s.length; i++) {
            paint.setTextAlign(i == 0 ? Paint.Align.LEFT : i == s.length - 1 ? Paint.Align.RIGHT : Paint.Align.CENTER);
            g.drawText(s[i], w * i / (s.length - 1f), y, paint);
        }
    }
}
