package com.familymdm.agent;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.drawable.Drawable;

/** The color of a page with LockGuard's shield in it: big, faint, and running off the lower right corner. The website page has the same one (BlockedPage). */
final class Watermark extends Drawable {
    private static final int FAINT = 20; // of 255
    private final int color;
    private final Drawable shield, lock;

    Watermark(Context c, int color, int ink) {
        this(c, color, ink, false);
    }

    /** open: the padlock on the shield is open (the page that says that an app is unlocked). */
    Watermark(Context c, int color, int ink, boolean open) {
        this.color = color;
        shield = c.getDrawable(R.drawable.ic_shield).mutate();
        shield.setTint(ink);
        lock = c.getDrawable(open ? R.drawable.ic_mark_unlock : R.drawable.ic_mark_lock).mutate();
        lock.setTint(color);
    }

    @Override
    public void draw(Canvas c) {
        Rect b = getBounds();
        c.save();
        c.clipRect(b);
        c.drawColor(color);
        int w = Math.round(Math.min(b.width() * 1.3f, b.height() * 0.78f)), x = b.right - Math.round(w * 0.76f), y = b.bottom - Math.round(w * 0.9f);
        c.saveLayerAlpha(x, y, x + w, y + w, FAINT);
        for (Drawable d : new Drawable[] {shield, lock}) {
            d.setBounds(x, y, x + w, y + w);
            d.draw(c);
        }
        c.restore();
        c.restore();
    }

    @Override
    public void setAlpha(int alpha) {
    }

    @Override
    public void setColorFilter(ColorFilter f) {
    }

    @Override
    public int getOpacity() {
        return PixelFormat.OPAQUE;
    }
}
