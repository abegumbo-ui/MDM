package com.familymdm.browser;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.util.Log;

import com.familymdm.agent.sitepolicy.NudeDetect;

import org.tensorflow.lite.Interpreter;

import java.io.FileInputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.channels.FileChannel;
import java.util.List;

/**
 * Runs the body-part detector (NudeNet 320n, AGPL-3.0; assets/nudenet320.tflite) on a picture, on the phone: faces and
 * what is bare. One copy for everybody, read straight from the app's own file: a copy for each connection of a web page
 * once took hundreds of megabytes.
 */
final class NudeNetRunner {
    private NudeNetRunner() {}

    private static Interpreter interp;
    private static boolean missing;
    private static ByteBuffer input;
    private static float[][][] out;

    private static boolean ready(Context c) {
        if (interp != null) return true;
        if (missing) return false;
        try (AssetFileDescriptor f = c.getAssets().openFd("nudenet320.tflite"); FileInputStream s = new FileInputStream(f.getFileDescriptor())) {
            ByteBuffer m = s.getChannel().map(FileChannel.MapMode.READ_ONLY, f.getStartOffset(), f.getDeclaredLength());
            Interpreter.Options o = new Interpreter.Options();
            o.setNumThreads(2);
            Interpreter it = new Interpreter(m, o);
            input = ByteBuffer.allocateDirect(NudeDetect.SIZE * NudeDetect.SIZE * 3 * 4).order(ByteOrder.nativeOrder());
            int[] shape = it.getOutputTensor(0).shape(); // [1, 22, 2100] (or [1, 2100, 22])
            out = new float[shape[0]][shape[1]][shape[2]];
            interp = it;
            return true;
        } catch (Throwable e) {
            missing = true;
            Log.w("NudeNetRunner", "the body-part detector could not start", e); // never silent
            return false;
        }
    }

    /** Faces and body parts found in the picture (in its own pixels), or null if this build has no detector or it failed. */
    static synchronized List<NudeDetect.Det> detect(Context c, Bitmap picture) {
        try {
            if (!ready(c)) return null;
            int w = picture.getWidth(), h = picture.getHeight(), side = Math.max(w, h);
            // Padded to a square with black at the right/bottom, then scaled to 320 (as NudeNet does).
            Bitmap sq = Bitmap.createBitmap(NudeDetect.SIZE, NudeDetect.SIZE, Bitmap.Config.ARGB_8888);
            Canvas cv = new Canvas(sq);
            cv.drawColor(Color.BLACK);
            float k = NudeDetect.SIZE / (float) side;
            cv.drawBitmap(Bitmap.createScaledBitmap(picture, Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)), true), 0, 0, new Paint(Paint.FILTER_BITMAP_FLAG));
            int[] px = new int[NudeDetect.SIZE * NudeDetect.SIZE];
            sq.getPixels(px, 0, NudeDetect.SIZE, 0, 0, NudeDetect.SIZE, NudeDetect.SIZE);
            sq.recycle();
            input.rewind();
            input.asFloatBuffer().put(NudeDetect.input(px));
            interp.run(input, out);
            float[][] rows = out[0];
            if (rows.length != 4 + NudeDetect.LABELS.length) { // turn [2100][22] into [22][2100]
                float[][] t = new float[rows[0].length][rows.length];
                for (int i = 0; i < rows.length; i++) for (int j = 0; j < rows[0].length; j++) t[j][i] = rows[i][j];
                rows = t;
            }
            return NudeDetect.decode(rows, w, h);
        } catch (Throwable e) {
            Log.w("NudeNetRunner", "a picture could not be looked at", e);
            return null;
        }
    }
}
