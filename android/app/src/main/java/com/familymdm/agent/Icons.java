package com.familymdm.agent;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.Drawable;
import android.os.Handler;
import android.os.Looper;
import android.util.LruCache;
import android.widget.ImageView;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * App icons for lists of many apps: read from the phone in the background and kept as small pictures, so a page with a hundred apps opens at once
 * and scrolls smoothly.
 */
final class Icons {
    private Icons() {}

    private static final int SIZE_DP = 56;
    private static final ExecutorService READ = Executors.newFixedThreadPool(2);
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static final LruCache<String, Bitmap> HAVE = new LruCache<String, Bitmap>(16 * 1024 * 1024) {
        @Override
        protected int sizeOf(String k, Bitmap b) {
            return b.getByteCount();
        }
    };

    /** Shows this app's icon in v, now or as soon as it is read. closed: gray and faded. */
    static void into(ImageView v, String pkg, boolean closed) {
        final Context c = v.getContext().getApplicationContext();
        v.setTag(pkg);
        Bitmap b = HAVE.get(pkg);
        if (b != null) {
            put(v, b, closed);
            return;
        }
        READ.execute(() -> {
            final Bitmap read = read(c, pkg);
            if (read == null) return;
            HAVE.put(pkg, read);
            MAIN.post(() -> {
                if (!pkg.equals(v.getTag())) return; // used for another app by now
                put(v, read, closed);
                float to = v.getAlpha();
                v.setAlpha(0f);
                v.animate().alpha(to).setDuration(140).start();
            });
        });
    }

    private static void put(ImageView v, Bitmap b, boolean closed) {
        v.setImageBitmap(b);
        if (closed) Ui.closed(v);
    }

    private static Bitmap read(Context c, String pkg) {
        try {
            Drawable d = MyAppsActivity.iconOf(c.getPackageManager(), pkg);
            if (d == null) return null;
            int s = Ui.dp(c, SIZE_DP);
            if (d instanceof BitmapDrawable && ((BitmapDrawable) d).getBitmap() != null) return Bitmap.createScaledBitmap(((BitmapDrawable) d).getBitmap(), s, s, true);
            Bitmap b = Bitmap.createBitmap(s, s, Bitmap.Config.ARGB_8888);
            d.setBounds(0, 0, s, s);
            d.draw(new Canvas(b));
            return b;
        } catch (Throwable e) { // an app that is being taken off, or a picture too big for the memory there is
            return null;
        }
    }
}
