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
    /** From this much it may be one: then the picture is looked at a second time, mirrored, and this much of both together is enough. */
    public static final float MAYBE = 0.28f, TOGETHER = 0.4f;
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

    /** Is there anything in it that a second look could settle? */
    public static boolean unsure(List<NudeDetect.Det> found) {
        for (NudeDetect.Det d : found) if (d.score < SURE) return true;
        return false;
    }

    /**
     * The faces, after one look (mirrored = null) or two. A face half in the dark or from the side is often seen only in one direction, or not for
     * certain in either; what both see in the same place is one. width: of the picture, in its own pixels.
     */
    public static List<NudeDetect.Det> settle(List<NudeDetect.Det> found, List<NudeDetect.Det> mirrored, int width) {
        List<NudeDetect.Det> faces = new ArrayList<>();
        for (NudeDetect.Det d : found) {
            float other = 0;
            if (d.score < SURE && mirrored != null) for (NudeDetect.Det m : mirrored) {
                float dx = (width - (m.x + m.w / 2)) - (d.x + d.w / 2), dy = (m.y + m.h / 2) - (d.y + d.h / 2);
                if (Math.abs(dx) < 0.35f * d.w && Math.abs(dy) < 0.35f * d.h) other = Math.max(other, m.score);
            }
            if (d.score >= SURE || Math.sqrt(d.score * other) >= TOGETHER) faces.add(d);
        }
        // Seen for certain only in the mirror.
        if (mirrored != null) next:
        for (NudeDetect.Det m : mirrored) {
            if (m.score < SURE) continue;
            NudeDetect.Det d = new NudeDetect.Det("FACE", m.score, width - m.x - m.w, m.y, m.w, m.h);
            for (NudeDetect.Det f : faces) if (Math.abs(f.x + f.w / 2 - d.x - d.w / 2) < 0.5f * f.w && Math.abs(f.y + f.h / 2 - d.y - d.h / 2) < 0.5f * f.h) continue next;
            faces.add(d);
        }
        return faces;
    }

    private static float clip(float v) {
        return Math.max(0, Math.min(1, v));
    }
}
