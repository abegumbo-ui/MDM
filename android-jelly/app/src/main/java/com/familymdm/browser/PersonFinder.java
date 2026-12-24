package com.familymdm.browser;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import android.util.Log;

import com.familymdm.agent.sitepolicy.NudeDetect;
import com.familymdm.agent.sitepolicy.PersonSpots;

import org.tensorflow.lite.Interpreter;

import java.io.FileInputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.channels.FileChannel;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Is there a person in the picture, and where? Google's EfficientDet-Lite0 (assets/person.tflite, Apache-2.0), on the phone.
 * PersonSpots reads its answers. The picture is never sent anywhere.
 */
final class PersonFinder {
    private PersonFinder() {}

    private static final String TAG = "PersonFinder";
    private static final int SIDE = 320;
    private static Interpreter interp;
    private static boolean missing;
    private static ByteBuffer in, scores, where;
    private static int spots, kinds;
    private static final Map<Integer, Object> outs = new HashMap<>();

    private static boolean ready(Context c) {
        if (interp != null) return true;
        if (missing) return false;
        try (AssetFileDescriptor f = c.getAssets().openFd("person.tflite"); FileInputStream s = new FileInputStream(f.getFileDescriptor())) {
            ByteBuffer m = s.getChannel().map(FileChannel.MapMode.READ_ONLY, f.getStartOffset(), f.getDeclaredLength());
            Interpreter.Options o = new Interpreter.Options();
            o.setNumThreads(2);
            Interpreter it = new Interpreter(m, o);
            in = ByteBuffer.allocateDirect(SIDE * SIDE * 3).order(ByteOrder.nativeOrder());
            for (int i = 0; i < it.getOutputTensorCount(); i++) {
                int[] shape = it.getOutputTensor(i).shape(); // [1, spots, 4] where, [1, spots, 90] what
                ByteBuffer b = ByteBuffer.allocateDirect(it.getOutputTensor(i).numBytes()).order(ByteOrder.nativeOrder());
                outs.put(i, b);
                if (shape.length == 3 && shape[2] == 4) where = b;
                if (shape.length == 3 && shape[2] > 4) {
                    scores = b;
                    spots = shape[1];
                    kinds = shape[2];
                }
            }
            if (scores == null || where == null) throw new IllegalStateException("no answers in the model");
            interp = it;
            return true;
        } catch (Throwable e) {
            missing = true;
            Log.w(TAG, "the person finder could not start", e); // never silent
            return false;
        }
    }

    /** Everybody it sees, the surest first (also when it is not sure: look at the scores); null when it could not look. */
    static List<NudeDetect.Det> find(Context c, Bitmap picture) {
        return find(c, picture, new int[]{0, 0, picture.getWidth(), picture.getHeight()});
    }

    /** The same in smaller squares of the picture: for people far away, when nobody was found in the whole of it. */
    static List<NudeDetect.Det> findFar(Context c, Bitmap picture) {
        List<NudeDetect.Det> all = new ArrayList<>();
        for (int[] part : PersonSpots.corners(picture.getWidth(), picture.getHeight())) {
            List<NudeDetect.Det> l = find(c, picture, part);
            if (l != null) for (NudeDetect.Det d : l) if (d.score >= PersonSpots.SURE && !PersonSpots.known(all, d)) all.add(d);
        }
        return all;
    }

    /** How sure it is that somebody is there (0..1); -1 when it could not look. */
    static float best(List<NudeDetect.Det> people) {
        if (people == null) return -1;
        float best = 0;
        for (NudeDetect.Det d : people) best = Math.max(best, d.score);
        return best;
    }

    private static synchronized List<NudeDetect.Det> find(Context c, Bitmap picture, int[] part) {
        try {
            if (!ready(c)) return null;
            Bitmap small = Bitmap.createBitmap(SIDE, SIDE, Bitmap.Config.ARGB_8888);
            new Canvas(small).drawBitmap(picture, new Rect(part[0], part[1], part[0] + part[2], part[1] + part[3]), new Rect(0, 0, SIDE, SIDE), new Paint(Paint.FILTER_BITMAP_FLAG));
            int[] px = new int[SIDE * SIDE];
            small.getPixels(px, 0, SIDE, 0, 0, SIDE, SIDE);
            small.recycle();
            in.rewind();
            for (int p : px) in.put((byte) (p >> 16)).put((byte) (p >> 8)).put((byte) p);
            in.rewind();
            for (Object b : outs.values()) ((ByteBuffer) b).rewind();
            interp.runForMultipleInputsOutputs(new Object[]{in}, outs);
            float[] at = new float[spots * 4], sure = new float[spots];
            for (int i = 0; i < spots; i++) sure[i] = scores.getFloat(i * kinds * 4); // the first kind is "person"
            where.rewind();
            where.asFloatBuffer().get(at);
            return PersonSpots.read(at, sure, part, 0.05f);
        } catch (Throwable e) {
            Log.w(TAG, "a picture could not be looked at", e);
            return null;
        }
    }
}
