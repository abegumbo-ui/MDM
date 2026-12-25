package com.familymdm.agent;

import android.app.ActivityManager;
import android.app.ApplicationExitInfo;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.AssetFileDescriptor;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Process;
import android.util.Log;

import com.familymdm.agent.sitepolicy.NudeDetect;
import com.familymdm.agent.sitepolicy.PersonSpots;
import com.familymdm.agent.sitepolicy.SkinShape;

import org.tensorflow.lite.Interpreter;
import org.tensorflow.lite.gpu.GpuDelegate;
import org.tensorflow.lite.gpu.GpuDelegateFactory;

import java.io.File;
import java.io.FileInputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.channels.FileChannel;
import java.util.ArrayDeque;
import java.util.List;
import java.util.concurrent.FutureTask;
import java.util.concurrent.TimeUnit;

/**
 * Runs the skin model (Google's MediaPipe selfie multiclass segmenter, Apache-2.0; assets/skinshape.tflite) on a
 * picture, on the phone, and paints the skin over as one smooth shape (SkinShape). The picture is never sent anywhere.
 * The model is read straight from the app's own file, so it takes no memory until "Cover skin" is on.
 */
final class SkinModel {
    private SkinModel() {}

    private static final String TAG = "SkinModel";
    /** This many pictures are looked at side by side: on a real phone more threads for one picture did not make it faster. */
    private static final int AT_ONCE = Runtime.getRuntime().availableProcessors() >= 6 ? 2 : 1;
    private static final ArrayDeque<Runner> free = new ArrayDeque<>();
    private static int made;
    private static boolean missing;

    /** One copy of the model with its own paper to write on. */
    private static class Runner {
        final Interpreter it;
        final ByteBuffer in = ByteBuffer.allocateDirect(SkinShape.SIDE * SkinShape.SIDE * 3 * 4).order(ByteOrder.nativeOrder());
        final ByteBuffer out = ByteBuffer.allocateDirect(SkinShape.SIDE * SkinShape.SIDE * SkinShape.KINDS * 4).order(ByteOrder.nativeOrder());

        Runner(Interpreter it) {
            this.it = it;
        }

        /** One look: numbers in, numbers out. */
        void run(float[] x, float[] y) throws Exception {
            in.rewind();
            in.asFloatBuffer().put(x);
            out.rewind();
            it.run(in, out);
            out.rewind();
            out.asFloatBuffer().get(y);
        }
    }

    // ---- The phone's graphics chip ----
    // It does a look about four times faster than the processor (a Galaxy A16: 76 ms instead of 271). Getting ready takes
    // it some 20 seconds the first time after an update and a moment after that, so that happens on the side while the
    // processor does the work. It is only used when it says the same as the processor and really is faster, and never
    // again on this version of the app when it failed. "pictureChipOff" on the dashboard turns it off.

    private static final int NONE = 0, STARTING = 1, READY = 2, BAD = 3;
    private static final long IDLE_MS = 3 * 60_000;
    private static int chipState = NONE;
    private static volatile boolean chipWanted = true;

    static void useChip(boolean on) {
        chipWanted = on;
    }

    /** "The whole person": clothes and hair are covered too, only the outline is left. For every picture from now on. */
    private static volatile boolean whole;

    static void coverWhole(boolean on) {
        whole = on;
    }

    static boolean whole() {
        return whole;
    }

    /** A copy of the model on the graphics chip. It has to be made, used and closed on one and the same thread. */
    private static final class Chip extends Runner {
        final GpuDelegate gpu;
        final Handler thread;
        private final Runnable idle = this::rest;

        Chip(Interpreter it, GpuDelegate gpu, Handler thread) {
            super(it);
            this.gpu = gpu;
            this.thread = thread;
        }

        @Override
        void run(float[] x, float[] y) throws Exception {
            FutureTask<Void> look = new FutureTask<>(() -> {
                super.run(x, y);
                return null;
            });
            thread.post(look);
            look.get(4, TimeUnit.SECONDS);
            restLater();
        }

        void restLater() {
            thread.removeCallbacks(idle);
            thread.postDelayed(idle, IDLE_MS);
        }

        /** No pictures for a while: give the memory back. It is there again in a moment when needed. */
        private void rest() {
            synchronized (free) {
                if (!free.remove(this)) { // busy
                    restLater();
                    return;
                }
                chipState = NONE;
            }
            close();
        }

        private void close() {
            try {
                it.close();
                gpu.close();
            } catch (Throwable ignored) { }
            thread.getLooper().quitSafely();
        }
    }

    private static SharedPreferences chipNotes(Context c) {
        return c.getSharedPreferences("skinchip", Context.MODE_PRIVATE);
    }

    private static long version(Context c) {
        try {
            return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).lastUpdateTime;
        } catch (Exception e) {
            return 1;
        }
    }

    /** Did it fail before, on this version of the app? A crash inside the chip's own software takes the whole app down. */
    private static boolean failedBefore(Context c, SharedPreferences p, long version) {
        if (p.getLong("bad", 0) == version) return true;
        boolean bad = p.getLong("version", 0) == version && p.getInt("starts", 0) >= 2; // twice begun, never finished
        if (!bad && Build.VERSION.SDK_INT >= 30 && p.getLong("version", 0) == version && p.getLong("since", 0) > 0) {
            for (ApplicationExitInfo e : c.getSystemService(ActivityManager.class).getHistoricalProcessExitReasons(null, 0, 5)) {
                if (e.getReason() == ApplicationExitInfo.REASON_CRASH_NATIVE && e.getTimestamp() > p.getLong("since", 0)) bad = true;
            }
        }
        if (bad) p.edit().putLong("bad", version).apply();
        return bad;
    }

    /** Makes the chip ready on the side. x and y: a look the processor just did, to compare with. */
    private static void startChip(Context context, float[] x, float[] y, long processorNanos) {
        final Context c = context.getApplicationContext();
        synchronized (free) {
            if (chipState != NONE || !chipWanted) return;
            chipState = STARTING;
        }
        HandlerThread t = new HandlerThread("skin-chip", Process.THREAD_PRIORITY_BACKGROUND);
        t.start();
        Handler h = new Handler(t.getLooper());
        h.post(() -> {
            SharedPreferences p = chipNotes(c);
            long version = version(c);
            Chip chip = null;
            String why = null;
            try {
                if (c.getSystemService(ActivityManager.class).isLowRamDevice()) why = "too little memory";
                else if (failedBefore(c, p, version)) why = "it failed before";
                else {
                    p.edit().putInt("starts", p.getLong("version", 0) == version ? p.getInt("starts", 0) + 1 : 1).putLong("version", version).commit();
                    File saved = new File(c.getCodeCacheDir(), "skinchip");
                    saved.mkdirs();
                    GpuDelegateFactory.Options q = new GpuDelegateFactory.Options();
                    q.setPrecisionLossAllowed(true);
                    q.setInferencePreference(GpuDelegateFactory.Options.INFERENCE_PREFERENCE_SUSTAINED_SPEED);
                    q.setSerializationParams(saved.getAbsolutePath(), "skinshape");
                    GpuDelegate gpu = new GpuDelegate(q);
                    chip = new Chip(new Interpreter(model(c), new Interpreter.Options().addDelegate(gpu)), gpu, h);
                    ((Runner) chip).it.getInputTensorCount();
                    float[] z = new float[y.length];
                    direct(chip, x, z);
                    long took = Long.MAX_VALUE;
                    for (int i = 0; i < 3; i++) {
                        long s = System.nanoTime();
                        direct(chip, x, z);
                        took = Math.min(took, System.nanoTime() - s);
                    }
                    float other = SkinShape.different(y, z);
                    if (other > 0.02f) why = "it sees something else: " + Math.round(other * 1000) / 10f + "% of the points";
                    else if (took > processorNanos * 0.75) why = "it is not faster: " + took / 1000000 + " ms";
                    else Log.i(TAG, "the graphics chip is ready: " + took / 1000000 + " ms a look, the processor " + processorNanos / 1000000 + " ms, " + Math.round(other * 10000) / 100f + "% other points");
                    p.edit().putInt("starts", 0).putLong("since", System.currentTimeMillis()).apply();
                    if (why != null) p.edit().putLong("bad", version).apply();
                }
            } catch (Throwable e) {
                why = String.valueOf(e);
                p.edit().putInt("starts", 0).putLong("bad", version).apply();
            }
            if (why != null) {
                Log.w(TAG, "pictures are looked at without the graphics chip: " + why); // never silent
                if (chip != null) chip.close();
                else t.quitSafely();
            } else {
                Process.setThreadPriority(Process.THREAD_PRIORITY_DEFAULT);
                chip.restLater();
            }
            synchronized (free) {
                chipState = why == null ? READY : BAD;
                if (why == null) free.push(chip);
                free.notifyAll();
            }
        });
    }

    /** A look on the thread that made the chip's copy. */
    private static void direct(Runner r, float[] x, float[] y) {
        r.in.rewind();
        r.in.asFloatBuffer().put(x);
        r.out.rewind();
        r.it.run(r.in, r.out);
        r.out.rewind();
        r.out.asFloatBuffer().get(y);
    }

    /** It stopped answering: from now on without it. */
    private static void dropChip(Context c, Chip chip, Throwable e) {
        Log.w(TAG, "the graphics chip stopped answering, going on without it", e);
        synchronized (free) {
            chipState = BAD;
            free.notifyAll();
        }
        chipNotes(c).edit().putLong("bad", version(c)).apply();
        chip.thread.removeCallbacks(chip.idle);
        chip.thread.post(chip::close);
    }

    private static ByteBuffer model(Context c) throws java.io.IOException {
        try (AssetFileDescriptor f = c.getAssets().openFd("skinshape.tflite"); FileInputStream s = new FileInputStream(f.getFileDescriptor())) {
            return s.getChannel().map(FileChannel.MapMode.READ_ONLY, f.getStartOffset(), f.getDeclaredLength());
        }
    }

    /** A free copy of the model (waits for one if all are busy), or null if it cannot run here. */
    private static Runner take(Context c) throws InterruptedException {
        synchronized (free) {
            if (!chipWanted && free.peek() instanceof Chip) { // turned off on the dashboard
                Chip chip = (Chip) free.pop();
                chipState = NONE;
                chip.thread.removeCallbacks(chip.idle);
                chip.thread.post(chip::close);
            }
            while (free.isEmpty() && made >= AT_ONCE && !missing) free.wait();
            if (missing) return null;
            if (!free.isEmpty()) return free.pop();
            try {
                ByteBuffer m = model(c);
                Interpreter.Options o = new Interpreter.Options();
                o.setNumThreads(1);
                Runner r = new Runner(new Interpreter(m, o));
                made++;
                return r;
            } catch (Throwable e) {
                if (made == 0) missing = true;
                free.notifyAll();
                // never silent: without the model the old way (by colour) is used
                Log.w(TAG, "the skin model could not start, covering by colour instead", e);
                return null;
            }
        }
    }

    private static void giveBack(Runner r) {
        synchronized (free) {
            // The graphics chip is always taken first when it is free.
            if (r instanceof Chip) free.addFirst(r);
            else free.addLast(r);
            free.notify();
        }
    }

    /** The first look at the whole picture, or null when the model is not in this build or failed. */
    static SkinShape first(Context c, Bitmap picture) {
        try {
            int w = picture.getWidth(), h = picture.getHeight();
            SkinShape shape = new SkinShape(w, h);
            return look(c, picture, shape, new int[]{0, 0, w, h}, AS_IS) ? shape : null;
        } catch (Throwable e) {
            Log.w(TAG, "a picture could not be looked at", e);
            return null;
        }
    }

    /**
     * Covers the skin in px (the picture's own pixels) in place, after the first look. Returns how much was covered
     * (0..1), or -1 when the first look failed or a closer one did: the caller then covers by colour.
     */
    static float cover(Context c, Bitmap picture, SkinShape shape, int[] px, List<NudeDetect.Det> dets, List<NudeDetect.Det> faces, List<NudeDetect.Det> persons, NudeDetect.People people, String who) {
        if (shape == null) return -1;
        try {
            // A picture of one tone is looked at once as it is and then in warm tones: closer if there is something closer to see.
            boolean grey = SkinShape.oneTone(px);
            int[][] parts = shape.closer();
            if (grey && parts.length == 0) parts = new int[][]{{0, 0, picture.getWidth(), picture.getHeight()}};
            for (int[] part : parts) if (!look(c, picture, shape, part, grey ? WARM : AS_IS)) return -1;
            if (grey && shape.missed(faces) && !look(c, picture, shape, new int[]{0, 0, picture.getWidth(), picture.getHeight()}, EVEN)) return -1;
            // Somebody the person finder saw and this model did not: looked at from close by, and covered as a body when that does not help either.
            int more = 0;
            if (persons != null) for (NudeDetect.Det d : persons) {
                if (d.score < PersonSpots.SURE || more >= 4 || shape.inside(d) >= 0.2f) continue;
                more++;
                if (!look(c, picture, shape, shape.around(d), AS_IS)) return -1;
                if (shape.inside(d) < 0.2f) shape.unseen(d);
            }
            return shape.paint(px, dets, faces, people, who, whole);
        } catch (Throwable e) {
            Log.w(TAG, "a picture could not be looked at", e);
            return -1;
        }
    }

    /** A picture of one tone is also looked at in warm tones, or with every spot set against its surroundings (see SkinShape). */
    private static final int AS_IS = 0, WARM = 1, EVEN = 2;

    private static boolean look(Context c, Bitmap picture, SkinShape shape, int[] part, int how) throws InterruptedException {
        int side = SkinShape.SIDE;
        Bitmap small = Bitmap.createBitmap(side, side, Bitmap.Config.ARGB_8888);
        Bitmap from = picture;
        // Halved first when much larger, so that nothing small is skipped over.
        int half = Math.min(part[2], part[3]) / side;
        Rect src = new Rect(part[0], part[1], part[0] + part[2], part[1] + part[3]);
        if (half >= 2) {
            from = Bitmap.createBitmap(Math.max(1, part[2] / half), Math.max(1, part[3] / half), Bitmap.Config.ARGB_8888);
            new Canvas(from).drawBitmap(picture, src, new Rect(0, 0, from.getWidth(), from.getHeight()), new Paint(Paint.FILTER_BITMAP_FLAG));
            src = new Rect(0, 0, from.getWidth(), from.getHeight());
        }
        new Canvas(small).drawBitmap(from, src, new Rect(0, 0, side, side), new Paint(Paint.FILTER_BITMAP_FLAG));
        int[] px = new int[side * side];
        small.getPixels(px, 0, side, 0, 0, side, side);
        small.recycle();
        if (from != picture) from.recycle();
        return run(c, shape, how == AS_IS ? px : SkinShape.warm(how == EVEN ? SkinShape.even(px) : px), part);
    }

    /** One frame of a video, made 256 x 256: where the skin is (SkinShape.video), or null when the model does not run here. */
    static byte[] video(Context c, Bitmap frame) {
        try {
            int side = SkinShape.SIDE;
            Bitmap b = frame.getWidth() == side && frame.getHeight() == side ? frame : Bitmap.createScaledBitmap(frame, side, side, true);
            int[] px = new int[side * side];
            b.getPixels(px, 0, side, 0, 0, side, side);
            float[] y = answer(c, px, null);
            return y == null ? null : SkinShape.video(y, whole);
        } catch (Throwable e) {
            Log.w(TAG, "a video could not be looked at", e);
            return null;
        }
    }

    /** One look of the model at 256 x 256 pixels; what it says about them goes into the shape. */
    private static boolean run(Context c, SkinShape shape, int[] px, int[] part) throws InterruptedException {
        float[] y = answer(c, px, shape);
        if (y == null) return false;
        shape.add(y, part);
        return true;
    }

    /** What the model says about 256 x 256 pixels; null when it cannot run here. shape: of the picture they are from (null: of a video). */
    private static float[] answer(Context c, int[] px, SkinShape shape) throws InterruptedException {
        int side = SkinShape.SIDE;
        float[] x = SkinShape.input(px), y = new float[side * side * SkinShape.KINDS];
        Runner r = take(c);
        if (r == null) return null;
        if (r instanceof Chip) {
            boolean fine = false;
            try {
                r.run(x, y);
                fine = true;
            } catch (Throwable e) {
                dropChip(c, (Chip) r, e);
            }
            if (fine) {
                giveBack(r);
                return y;
            }
            y = new float[y.length]; // the chip may still be writing in the old one
            r = take(c);
            if (r == null) return null;
        }
        long nanos = System.nanoTime();
        try {
            direct(r, x, y);
        } finally {
            giveBack(r);
        }
        nanos = System.nanoTime() - nanos;
        if (chipWanted && chipState == NONE && SkinShape.somebody(y)) startChip(c, x, y, nanos);
        return y;
    }
}
