package com.familymdm.browser;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;

import java.io.ByteArrayOutputStream;

/** What stands in the place of a picture that was removed: calm light grey, and in a bigger one a small "hidden picture" sign. */
final class HiddenPicture {
    private HiddenPicture() {}

    static byte[] of(int width, int height) {
        int w = Math.max(1, Math.min(width, 2000)), h = Math.max(1, Math.min(height, 2000));
        Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.RGB_565);
        Canvas c = new Canvas(b);
        c.drawColor(0xFFDCDEE3);
        float s = Math.min(Math.min(w, h) * 0.3f, 72);
        if (s >= 26) {
            Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
            p.setColor(0xFF8B909B);
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeWidth(s * 0.075f);
            p.setStrokeCap(Paint.Cap.ROUND);
            p.setStrokeJoin(Paint.Join.ROUND);
            float x = w / 2f, y = h / 2f, r = s * 0.42f;
            c.drawRoundRect(new RectF(x - r, y - r * 0.8f, x + r, y + r * 0.8f), s * 0.1f, s * 0.1f, p);
            android.graphics.Path hills = new android.graphics.Path();
            hills.moveTo(x - r, y + r * 0.45f);
            hills.lineTo(x - r * 0.35f, y - r * 0.15f);
            hills.lineTo(x + r * 0.2f, y + r * 0.4f);
            hills.lineTo(x + r * 0.5f, y + r * 0.1f);
            hills.lineTo(x + r, y + r * 0.55f);
            c.drawPath(hills, p);
            Paint gap = new Paint(p);
            gap.setColor(0xFFDCDEE3);
            gap.setStrokeWidth(s * 0.22f);
            c.drawLine(x - s * 0.48f, y + s * 0.46f, x + s * 0.48f, y - s * 0.46f, gap);
            c.drawLine(x - s * 0.48f, y + s * 0.46f, x + s * 0.48f, y - s * 0.46f, p);
        }
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        b.compress(Bitmap.CompressFormat.PNG, 100, out);
        b.recycle();
        return out.toByteArray();
    }
}
