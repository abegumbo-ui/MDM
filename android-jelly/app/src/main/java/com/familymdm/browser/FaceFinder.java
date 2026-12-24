package com.familymdm.browser;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.util.Log;

import com.familymdm.agent.sitepolicy.FaceSpots;
import com.familymdm.agent.sitepolicy.NudeDetect;

import org.tensorflow.lite.Interpreter;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Finds the faces in a picture, also the ones too small for the other checkers (FaceSpots says how; the model comes with
 * that library). The app and our Browser each have this same file. The picture is never sent anywhere.
 */
final class FaceFinder {
    private FaceFinder() {}

    private static final int SIDE = FaceSpots.SIDE;
    private static Interpreter interp;
    private static boolean missing;
    private static ByteBuffer in;
    private static final Map<Integer, Object> outs = new HashMap<>();

    private static boolean ready() {
        if (interp != null) return true;
        if (missing) return false;
        try {
            byte[] m = FaceSpots.model();
            if (m == null) throw new IllegalStateException("not in this build");
            ByteBuffer model = ByteBuffer.allocateDirect(m.length).order(ByteOrder.nativeOrder());
            model.put(m).rewind();
            Interpreter it = new Interpreter(model, new Interpreter.Options());
            in = ByteBuffer.allocateDirect(SIDE * SIDE * 3 * 4).order(ByteOrder.nativeOrder());
            for (int i = 0; i < it.getOutputTensorCount(); i++) outs.put(i, ByteBuffer.allocateDirect(it.getOutputTensor(i).numBytes()).order(ByteOrder.nativeOrder()));
            interp = it;
            return true;
        } catch (Throwable e) {
            missing = true;
            Log.w("FaceFinder", "the face finder could not start", e); // never silent
            return false;
        }
    }

    private static List<NudeDetect.Det> look(int[] px, float k) {
        in.rewind();
        in.asFloatBuffer().put(FaceSpots.input(px));
        for (Object b : outs.values()) ((ByteBuffer) b).rewind();
        interp.runForMultipleInputsOutputs(new Object[]{in}, outs);
        float[][] out = new float[outs.size()][];
        for (int i = 0; i < out.length; i++) {
            ByteBuffer b = (ByteBuffer) outs.get(i);
            b.rewind();
            out[i] = new float[b.capacity() / 4];
            b.asFloatBuffer().get(out[i]);
        }
        return FaceSpots.read(out, k, FaceSpots.MAYBE);
    }

    /** The faces, in the picture's own pixels; null when it could not look. */
    static synchronized List<NudeDetect.Det> find(Context c, Bitmap picture) {
        try {
            if (!ready()) return null;
            int w = picture.getWidth(), h = picture.getHeight();
            float k = FaceSpots.scale(w, h);
            Bitmap all = Bitmap.createBitmap(SIDE, SIDE, Bitmap.Config.ARGB_8888);
            Canvas cv = new Canvas(all);
            cv.drawColor(Color.BLACK);
            cv.drawBitmap(picture, null, new RectF(0, 0, w * k, h * k), new Paint(Paint.FILTER_BITMAP_FLAG));
            int[] px = new int[SIDE * SIDE];
            all.getPixels(px, 0, SIDE, 0, 0, SIDE, SIDE);
            List<NudeDetect.Det> found = look(px, k), mirrored = null;
            // Half sure of something, or nothing at all found: once more, mirrored.
            if (found.isEmpty() || FaceSpots.unsure(found)) {
                cv.drawColor(Color.BLACK);
                cv.scale(-1, 1, w * k / 2, 0);
                cv.drawBitmap(picture, null, new RectF(0, 0, w * k, h * k), new Paint(Paint.FILTER_BITMAP_FLAG));
                all.getPixels(px, 0, SIDE, 0, 0, SIDE, SIDE);
                mirrored = look(px, k);
            }
            all.recycle();
            return FaceSpots.settle(found, mirrored, w);
        } catch (Throwable e) {
            Log.w("FaceFinder", "a picture could not be looked at", e);
            return null;
        }
    }
}
