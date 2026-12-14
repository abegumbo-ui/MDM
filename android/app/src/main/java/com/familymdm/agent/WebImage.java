package com.familymdm.agent;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Handler;
import android.os.Looper;
import android.util.LruCache;
import android.widget.ImageView;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.Proxy;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Loads app icons and screenshots from Google's image server into views, off the main thread, with a memory cache. */
final class WebImage {
    private WebImage() {}

    private static final ExecutorService pool = Executors.newFixedThreadPool(4);
    private static final Handler main = new Handler(Looper.getMainLooper());
    private static final LruCache<String, Bitmap> cache = new LruCache<String, Bitmap>(24 * 1024 * 1024) {
        @Override
        protected int sizeOf(String k, Bitmap b) {
            return b.getByteCount();
        }
    };

    /** Shows the picture at url (asked at about px pixels wide) in v; a recycled view shows the latest one asked for. */
    static void load(ImageView v, String url, int px) {
        if (url == null || url.isEmpty()) return;
        // Google's image server makes the size we ask for (=w…), so nothing big is downloaded for a small icon.
        final String sized = url + (url.contains("=") ? "" : "=w" + Math.max(48, px));
        v.setTag(sized);
        Bitmap hit = cache.get(sized);
        if (hit != null) {
            v.setImageBitmap(hit);
            return;
        }
        pool.execute(() -> {
            Bitmap b = fetch(sized);
            if (b == null) return;
            cache.put(sized, b);
            main.post(() -> {
                if (sized.equals(v.getTag())) v.setImageBitmap(b);
            });
        });
    }

    private static Bitmap fetch(String url) {
        HttpURLConnection con = null;
        try {
            con = (HttpURLConnection) new URL(url).openConnection(Proxy.NO_PROXY);
            con.setConnectTimeout(15_000);
            con.setReadTimeout(20_000);
            if (con.getResponseCode() != 200) return null;
            try (InputStream in = con.getInputStream()) {
                return BitmapFactory.decodeStream(in);
            }
        } catch (Exception e) {
            return null;
        } finally {
            if (con != null) con.disconnect();
        }
    }
}
