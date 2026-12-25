package com.familymdm.agent;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.SystemClock;
import android.view.TextureView;
import android.view.View;

import com.familymdm.agent.sitepolicy.SkinShape;

import org.json.JSONObject;

/**
 * "Cover skin" and "No nudity" over a downloaded video in our own player, like video_skin.js does it on web pages: small pictures of the video go through the
 * phone's own checkers while it plays, and what they find is painted over. Until the first answer everything is covered.
 */
final class VideoCover extends View {
    /** The cover this phone's settings ask for, or null when videos are shown as they are. */
    static VideoCover of(Context c, TextureView video) {
        try {
            String g = new JSONObject(Agent.prefs(c).getString("policy", "{}")).optString("pictureGuard", "off");
            return "skin".equals(g) || "nudity".equals(g) ? new VideoCover(c, video, "skin".equals(g)) : null;
        } catch (Exception e) {
            return null;
        }
    }

    private static final int GREY = 0xFF9E9E9E, N = SkinShape.VIDEO, NUDE_EVERY = 1300, EVERY = 90;
    private final TextureView video;
    private final boolean skin;
    private final Paint soft = new Paint(Paint.FILTER_BITMAP_FLAG | Paint.ANTI_ALIAS_FLAG), plain = new Paint();
    private final int[] px = new int[N * N], wide = new int[N * N];
    private HandlerThread thread;
    private Handler work;
    private volatile Bitmap spots; // what is covered, N x N, drawn large and soft
    private volatile boolean all = true;
    private volatile int clean;
    private long nudeAt;
    private volatile boolean on;

    private VideoCover(Context c, TextureView video, boolean skin) {
        super(c);
        this.video = video;
        this.skin = skin;
        plain.setColor(GREY);
    }

    /** Another video: everything is covered until it has been looked at. */
    void fresh() {
        all = true;
        clean = 0;
        nudeAt = 0;
        spots = null;
        invalidate();
    }

    void start() {
        if (on) return;
        on = true;
        thread = new HandlerThread("video-cover");
        thread.start();
        work = new Handler(thread.getLooper());
        next(0);
    }

    void stop() {
        on = false;
        if (thread != null) thread.quitSafely();
        thread = null;
    }

    /** A frame is taken on the screen's own thread, looked at on ours. */
    private void next(long wait) {
        postDelayed(() -> {
            if (!on) return;
            Bitmap b = video.isAvailable() ? video.getBitmap(256, 256) : null;
            Handler w = work;
            if (b == null || w == null) {
                next(120);
                return;
            }
            w.post(() -> {
                try {
                    look(b);
                } catch (Throwable e) {
                    all = true; // cannot be checked, so it is not shown
                } finally {
                    b.recycle();
                    postInvalidate();
                    if (on) next(EVERY);
                }
            });
        }, wait);
    }

    private void look(Bitmap b) {
        long now = SystemClock.elapsedRealtime();
        boolean first = nudeAt == 0;
        if (first || now - nudeAt > NUDE_EVERY) {
            nudeAt = now;
            float score = NudityCheck.score(getContext(), b);
            if (score >= PictureLevel.threshold(getContext(), null)) {
                clean = 0;
                all = true;
                return;
            }
            clean++;
        }
        if (skin) {
            byte[] m = SkinModel.video(getContext(), b);
            if (m == null) {
                all = true;
                return;
            }
            Bitmap s = Bitmap.createBitmap(N, N, Bitmap.Config.ARGB_8888);
            for (int y = 0; y < N; y++) for (int x = 0; x < N; x++) {
                int most = 0; // two spots around each count too: somebody moves until the next look
                for (int v = Math.max(0, y - 2); v <= Math.min(N - 1, y + 2); v++) for (int u = Math.max(0, x - 2); u <= Math.min(N - 1, x + 2); u++) most = Math.max(most, m[v * N + u] & 255);
                wide[y * N + x] = Math.min(255, Math.max(0, (most - 60) * 3));
            }
            for (int y = 0; y < N; y++) for (int x = 0; x < N; x++) { // round, soft edges instead of steps
                int sum = 0, n = 0;
                for (int v = Math.max(0, y - 1); v <= Math.min(N - 1, y + 1); v++) for (int u = Math.max(0, x - 1); u <= Math.min(N - 1, x + 1); u++) {
                    int k = v == y && u == x ? 4 : v == y || u == x ? 2 : 1;
                    sum += k * wide[v * N + u];
                    n += k;
                }
                px[y * N + x] = Math.min(255, sum / n * 3 / 2) << 24 | GREY & 0xFFFFFF;
            }
            s.setPixels(px, 0, N, 0, 0, N, N);
            spots = s;
        }
        if (first || clean >= 2) all = false;
    }

    @Override
    protected void onDraw(Canvas c) {
        Rect r = new Rect(0, 0, getWidth(), getHeight());
        Bitmap s = spots;
        if (all) c.drawRect(r, plain);
        else if (s != null) c.drawBitmap(s, null, r, soft);
    }
}
