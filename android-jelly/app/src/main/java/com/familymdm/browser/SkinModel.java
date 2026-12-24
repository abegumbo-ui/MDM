package com.familymdm.browser;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import android.util.Log;

import com.familymdm.agent.sitepolicy.NudeDetect;
import com.familymdm.agent.sitepolicy.SkinShape;

import org.tensorflow.lite.Interpreter;

import java.io.FileInputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.channels.FileChannel;
import java.util.ArrayDeque;
import java.util.List;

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
    private static final class Runner {
        final Interpreter it;
        final ByteBuffer in = ByteBuffer.allocateDirect(SkinShape.SIDE * SkinShape.SIDE * 3 * 4).order(ByteOrder.nativeOrder());
        final ByteBuffer out = ByteBuffer.allocateDirect(SkinShape.SIDE * SkinShape.SIDE * SkinShape.KINDS * 4).order(ByteOrder.nativeOrder());

        Runner(Interpreter it) {
            this.it = it;
        }
    }

    /** A free copy of the model (waits for one if all are busy), or null if it cannot run here. */
    private static Runner take(Context c) throws InterruptedException {
        synchronized (free) {
            while (free.isEmpty() && made >= AT_ONCE && !missing) free.wait();
            if (missing) return null;
            if (!free.isEmpty()) return free.pop();
            try (AssetFileDescriptor f = c.getAssets().openFd("skinshape.tflite"); FileInputStream s = new FileInputStream(f.getFileDescriptor())) {
                ByteBuffer m = s.getChannel().map(FileChannel.MapMode.READ_ONLY, f.getStartOffset(), f.getDeclaredLength());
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
            free.push(r);
            free.notify();
        }
    }

    /** The first look at the whole picture, or null when the model is not in this build or failed. */
    static SkinShape first(Context c, Bitmap picture) {
        try {
            int w = picture.getWidth(), h = picture.getHeight();
            SkinShape shape = new SkinShape(w, h);
            return look(c, picture, shape, new int[]{0, 0, w, h}, false) ? shape : null;
        } catch (Throwable e) {
            Log.w(TAG, "a picture could not be looked at", e);
            return null;
        }
    }

    /**
     * Covers the skin in px (the picture's own pixels) in place, after the first look. Returns how much was covered
     * (0..1), or -1 when the first look failed or a closer one did: the caller then covers by colour.
     */
    static float cover(Context c, Bitmap picture, SkinShape shape, int[] px, List<NudeDetect.Det> dets, List<NudeDetect.Det> faces, NudeDetect.People people, String who) {
        if (shape == null) return -1;
        try {
            // A picture of one tone is looked at once as it is and then in warm tones: closer if there is something closer to see.
            boolean grey = SkinShape.oneTone(px);
            int[][] parts = shape.closer();
            if (grey && parts.length == 0) parts = new int[][]{{0, 0, picture.getWidth(), picture.getHeight()}};
            for (int[] part : parts) if (!look(c, picture, shape, part, grey)) return -1;
            return shape.paint(px, dets, faces, people, who);
        } catch (Throwable e) {
            Log.w(TAG, "a picture could not be looked at", e);
            return -1;
        }
    }

    private static boolean look(Context c, Bitmap picture, SkinShape shape, int[] part, boolean warm) throws InterruptedException {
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
        return run(c, shape, warm ? SkinShape.warm(px) : px, part);
    }

    /** One look of the model at 256 x 256 pixels; what it says about them goes into the shape. */
    private static boolean run(Context c, SkinShape shape, int[] px, int[] part) throws InterruptedException {
        int side = SkinShape.SIDE;
        float[] x = SkinShape.input(px), y = new float[side * side * SkinShape.KINDS];
        Runner r = take(c);
        if (r == null) return false;
        try {
            r.in.rewind();
            r.in.asFloatBuffer().put(x);
            r.out.rewind();
            r.it.run(r.in, r.out);
            r.out.rewind();
            r.out.asFloatBuffer().get(y);
        } finally {
            giveBack(r);
        }
        shape.add(y, part);
        return true;
    }
}
