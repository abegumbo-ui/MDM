package com.familymdm.agent;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.AccessibilityServiceInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityWindowInfo;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Remote control with the child's screen black ("Black out the phone's screen while I control it"): a black layer over the
 * whole screen takes the child's touches, while the parent still gets a picture of what is underneath. Android 14 and newer
 * can take a picture of single windows, so the picture is put together from every window except this layer. For each tap or
 * swipe the parent sends, the layer lets touches through for that moment only.
 */
final class Blackout {
    private Blackout() {}

    private static volatile View view;
    private static final Handler main = new Handler(Looper.getMainLooper());

    static boolean on() {
        return view != null;
    }

    private static void onMain(Runnable r) {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            r.run();
            return;
        }
        CountDownLatch done = new CountDownLatch(1);
        main.post(() -> {
            try {
                r.run();
            } finally {
                done.countDown();
            }
        });
        try {
            done.await(3, TimeUnit.SECONDS);
        } catch (InterruptedException ignored) {
        }
    }

    private static WindowManager.LayoutParams params(boolean touchable) {
        WindowManager.LayoutParams p = new WindowManager.LayoutParams(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                        | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                        | (touchable ? 0 : WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE),
                PixelFormat.OPAQUE);
        if (Build.VERSION.SDK_INT >= 28) p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        return p;
    }

    /** Black screen and no touches for the child. Only on Android 14+ (else the parent's picture would be black too). */
    static String show(AccessibilityService s) {
        if (Build.VERSION.SDK_INT < 34) return "This phone's Android is too old to black out the screen (needs Android 14).";
        onMain(() -> {
            if (view != null) return;
            try {
                // To take a picture of each window, the service has to see all of them while the screen is black.
                AccessibilityServiceInfo info = s.getServiceInfo();
                info.flags |= AccessibilityServiceInfo.FLAG_RETRIEVE_INTERACTIVE_WINDOWS;
                s.setServiceInfo(info);
                View v = new View(s);
                v.setBackgroundColor(0xFF000000);
                v.setOnTouchListener((x, e) -> true);
                s.getSystemService(WindowManager.class).addView(v, params(true));
                view = v;
            } catch (Exception ignored) {
            }
        });
        return view != null ? null : "The black screen could not be shown.";
    }

    static void hide(AccessibilityService s) {
        onMain(() -> {
            View v = view;
            view = null;
            if (v == null) return;
            try {
                s.getSystemService(WindowManager.class).removeView(v);
            } catch (Exception ignored) {
            }
            try {
                AccessibilityServiceInfo info = s.getServiceInfo();
                if (!Floating.wanted()) info.flags &= ~AccessibilityServiceInfo.FLAG_RETRIEVE_INTERACTIVE_WINDOWS;
                s.setServiceInfo(info);
            } catch (Exception ignored) {
            }
        });
    }

    /** Lets the parent's tap or swipe through the black layer (true) or blocks touches again (false). */
    static void passTouches(AccessibilityService s, boolean pass) {
        onMain(() -> {
            View v = view;
            if (v == null) return;
            try {
                s.getSystemService(WindowManager.class).updateViewLayout(v, params(!pass));
            } catch (Exception ignored) {
            }
        });
    }

    /**
     * The picture under the black layer: each window (apps, keyboard, status bar...) photographed on its own and put together
     * at its place on the screen, leaving out accessibility layers (this black one, LockGuard's own covers).
     */
    static Bitmap grabUnder(AccessibilityService s) throws Exception {
        if (Build.VERSION.SDK_INT < 34) throw new Exception("needs Android 14");
        android.util.DisplayMetrics m = s.getResources().getDisplayMetrics();
        Bitmap out = Bitmap.createBitmap(m.widthPixels, m.heightPixels, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(out);
        canvas.drawColor(0xFF000000);
        // Only what matters, as Android allows just a few pictures a second: the app on top and the keyboard (the bars stay black).
        List<AccessibilityWindowInfo> all = new ArrayList<>(s.getWindows());
        all.sort((a, b) -> Integer.compare(a.getLayer(), b.getLayer()));
        AccessibilityWindowInfo topApp = null;
        for (AccessibilityWindowInfo w : all) if (w.getType() == AccessibilityWindowInfo.TYPE_APPLICATION) topApp = w;
        List<AccessibilityWindowInfo> wins = new ArrayList<>();
        for (AccessibilityWindowInfo w : all) {
            Rect b = new Rect();
            w.getBoundsInScreen(b);
            boolean pulledDown = w.getType() == AccessibilityWindowInfo.TYPE_SYSTEM && b.height() > m.heightPixels / 2; // notifications, quick settings
            if (w == topApp || w.getType() == AccessibilityWindowInfo.TYPE_INPUT_METHOD || pulledDown) wins.add(w);
        }
        if (wins.isEmpty()) android.util.Log.w("LGRemote", "blackout picture: no windows seen (" + all.size() + " in all)");
        int drawn = 0;
        for (AccessibilityWindowInfo w : wins) {
            Bitmap b = shotOf(s, w.getId());
            if (b == null) continue;
            Rect r = new Rect();
            w.getBoundsInScreen(r);
            canvas.drawBitmap(b, r.left, r.top, null);
            b.recycle();
            drawn++;
        }
        if (drawn == 0) throw new Exception("no window could be photographed");
        return out;
    }

    /** One window's picture; Android refuses pictures taken too close together, so that is waited out (a few tries). */
    private static Bitmap shotOf(AccessibilityService s, int windowId) {
        for (int attempt = 0; attempt < 6; attempt++) {
            java.util.concurrent.atomic.AtomicInteger code = new java.util.concurrent.atomic.AtomicInteger(-1);
            Bitmap b = shotOnce(s, windowId, code);
            if (b != null) return b;
            if (code.get() != AccessibilityService.ERROR_TAKE_SCREENSHOT_INTERVAL_TIME_SHORT) {
                android.util.Log.w("LGRemote", "window " + windowId + " picture refused, code " + code.get());
                return null;
            }
            try {
                Thread.sleep(attempt < 2 ? 200 : 400);
            } catch (InterruptedException e) {
                return null;
            }
        }
        android.util.Log.w("LGRemote", "window " + windowId + ": too many pictures too fast");
        return null;
    }

    private static Bitmap shotOnce(AccessibilityService s, int windowId, java.util.concurrent.atomic.AtomicInteger failCode) {
        CountDownLatch done = new CountDownLatch(1);
        AtomicReference<Bitmap> shot = new AtomicReference<>();
        try {
            s.takeScreenshotOfWindow(windowId, s.getMainExecutor(), new AccessibilityService.TakeScreenshotCallback() {
                @Override
                public void onSuccess(AccessibilityService.ScreenshotResult r) {
                    try {
                        Bitmap hw = Bitmap.wrapHardwareBuffer(r.getHardwareBuffer(), r.getColorSpace());
                        if (hw != null) shot.set(hw.copy(Bitmap.Config.ARGB_8888, false));
                        r.getHardwareBuffer().close();
                    } catch (Exception ignored) {
                    }
                    done.countDown();
                }

                @Override
                public void onFailure(int code) {
                    failCode.set(code);
                    done.countDown();
                }
            });
            done.await(5, TimeUnit.SECONDS);
        } catch (Exception ignored) {
        }
        return shot.get();
    }
}
