package com.familymdm.agent.sitepolicy;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * Finds faces, also very small ones: a group photo in the size of a search result, a round picture on a button. The model
 * is YuNet (OpenCV Zoo, MIT), turned into faces.tflite by tools/facefind. This class gets the picture ready for it and
 * reads its answers; the model itself is run by the app. Plain Java, so it can be checked off the phone (FaceSpotsCheck).
 */
public final class FaceSpots {
    private FaceSpots() {}

    /** The model looks at 640 x 640 points: the picture at the top left, black around it. */
    public static final int SIDE = 640;
    /** A small picture is enlarged at most this much. */
    private static final float MOST = 4f;
    /** From this much certainty it is a face. */
    public static final float SURE = 0.6f;
    private static final int[] STEPS = {8, 16, 32};

    /** The model, as packed with this library; null when it is not there. */
    public static byte[] model() {
        try (InputStream in = FaceSpots.class.getResourceAsStream("/com/familymdm/agent/sitepolicy/faces.tflite")) {
            if (in == null) return null;
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
            return out.toByteArray();
        } catch (IOException e) {
            return null;
        }
    }

    /** How much larger (or smaller) a picture of w x h is made for the model. */
    public static float scale(int w, int h) {
        return Math.min(MOST, SIDE / (float) Math.max(w, h));
    }

    /** SIDE x SIDE pixels, as the model wants them: blue, green, red from 0 to 255. */
    public static float[] input(int[] px) {
        float[] in = new float[SIDE * SIDE * 3];
        int o = 0;
        for (int p : px) {
            in[o++] = p & 0xFF;
            in[o++] = (p >> 8) & 0xFF;
            in[o++] = (p >> 16) & 0xFF;
        }
        return in;
    }

    /**
     * The faces in the model's nine answers: how sure it is (twice) and where, for steps of 8, 16 and 32 points. In the
     * picture's own pixels, the surest first, each face once.
     */
    public static List<NudeDetect.Det> read(float[][] out, float scale, float sure) {
        List<NudeDetect.Det> all = new ArrayList<>();
        for (int k = 0; k < STEPS.length; k++) {
            int step = STEPS[k], n = SIDE / step;
            float[] a = out[k], b = out[3 + k], box = out[6 + k];
            for (int i = 0; i < n * n; i++) {
                float s = (float) Math.sqrt(clip(a[i]) * clip(b[i]));
                if (s < sure) continue;
                float cx = (i % n + box[i * 4]) * step, cy = (i / n + box[i * 4 + 1]) * step;
                float w = (float) Math.exp(box[i * 4 + 2]) * step, h = (float) Math.exp(box[i * 4 + 3]) * step;
                all.add(new NudeDetect.Det("FACE", s, (cx - w / 2) / scale, (cy - h / 2) / scale, w / scale, h / scale));
            }
        }
        all.sort((x, y) -> Float.compare(y.score, x.score));
        List<NudeDetect.Det> faces = new ArrayList<>();
        next:
        for (NudeDetect.Det d : all) {
            for (NudeDetect.Det f : faces) {
                float w = Math.min(d.x + d.w, f.x + f.w) - Math.max(d.x, f.x), h = Math.min(d.y + d.h, f.y + f.h) - Math.max(d.y, f.y);
                if (w > 0 && h > 0 && w * h > 0.3f * (d.w * d.h + f.w * f.h - w * h)) continue next;
            }
            faces.add(d);
        }
        return faces;
    }

    private static float clip(float v) {
        return Math.max(0, Math.min(1, v));
    }
}
