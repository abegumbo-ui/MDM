package com.familymdm.agent.sitepolicy;

import java.util.ArrayList;
import java.util.List;

/**
 * Where the people are: reads the answers of Google's EfficientDet-Lite0 (person.tflite), which looks at 320 x 320 points in five sizes of squares,
 * nine shapes on each. Only its first kind, "person", is used. Plain Java, checked by PersonSpotsCheck.
 */
public final class PersonSpots {
    private PersonSpots() {}

    public static final int SIDE = 320;
    /** From this much certainty somebody is there. */
    public static final float SURE = 0.3f;
    private static final int[] STEPS = {8, 16, 32, 64, 128};
    private static final float[] SIZES = {1f, 1.2599f, 1.5874f}, WIDE = {1f, 1.4f, 0.7f}, HIGH = {1f, 0.7f, 1.4f};
    private static float[] squares;

    /** Middle and size of every square: x, y, width, height. */
    static synchronized float[] squares() {
        if (squares != null) return squares;
        int n = 0;
        for (int s : STEPS) n += (int) Math.pow(Math.ceil(SIDE / (float) s), 2) * 9;
        float[] a = new float[n * 4];
        int o = 0;
        for (int s : STEPS) {
            int side = (int) Math.ceil(SIDE / (float) s);
            for (int y = 0; y < side; y++) for (int x = 0; x < side; x++) for (float size : SIZES) for (int k = 0; k < 3; k++) {
                a[o++] = (x + 0.5f) * s;
                a[o++] = (y + 0.5f) * s;
                a[o++] = 4 * s * size * WIDE[k];
                a[o++] = 4 * s * size * HIGH[k];
            }
        }
        return squares = a;
    }

    /**
     * The people in a part {x, y, width, height} of the picture, in the picture's own pixels, the surest first, each once.
     *
     * @param where the four numbers of every square; sure: how sure it is of a person in each
     */
    public static List<NudeDetect.Det> read(float[] where, float[] sure, int[] part, float least) {
        float[] a = squares();
        List<NudeDetect.Det> all = new ArrayList<>(), out = new ArrayList<>();
        float kx = part[2] / (float) SIDE, ky = part[3] / (float) SIDE;
        for (int i = 0; i < sure.length && i * 4 + 3 < a.length; i++) {
            if (sure[i] < least) continue;
            float cy = where[i * 4] * a[i * 4 + 3] + a[i * 4 + 1], cx = where[i * 4 + 1] * a[i * 4 + 2] + a[i * 4];
            float h = (float) Math.exp(where[i * 4 + 2]) * a[i * 4 + 3], w = (float) Math.exp(where[i * 4 + 3]) * a[i * 4 + 2];
            float x1 = Math.max(0, cx - w / 2), y1 = Math.max(0, cy - h / 2), x2 = Math.min(SIDE, cx + w / 2), y2 = Math.min(SIDE, cy + h / 2);
            if (x2 - x1 > 2 && y2 - y1 > 2) all.add(new NudeDetect.Det("PERSON", sure[i], part[0] + x1 * kx, part[1] + y1 * ky, (x2 - x1) * kx, (y2 - y1) * ky));
        }
        all.sort((p, q) -> Float.compare(q.score, p.score));
        for (NudeDetect.Det d : all) if (!known(out, d)) out.add(d);
        return out;
    }

    /** Is this one there already? */
    public static boolean known(List<NudeDetect.Det> list, NudeDetect.Det d) {
        for (NudeDetect.Det f : list) {
            float w = Math.min(d.x + d.w, f.x + f.w) - Math.max(d.x, f.x), h = Math.min(d.y + d.h, f.y + f.h) - Math.max(d.y, f.y);
            if (w > 0 && h > 0 && w * h > 0.55f * (d.w * d.h + f.w * f.h - w * h)) return true;
        }
        return false;
    }

    /**
     * A picture nobody was found in is looked at again in smaller squares that overlap: people far away are larger in them. (Two people 40 points
     * wide in a landscape of 521 x 359: nothing in the whole of it, 0.57 and 0.45 in these.)
     */
    public static int[][] corners(int w, int h) {
        int side = Math.round(Math.min(w, h) * 0.7f);
        if (side < 130) return new int[0][];
        int nx = 1 + (int) Math.ceil((w - side) / (side * 0.8f)), ny = 1 + (int) Math.ceil((h - side) / (side * 0.8f));
        if (nx * ny > 9) return new int[0][]; // a banner
        int[][] all = new int[nx * ny][];
        for (int y = 0; y < ny; y++) for (int x = 0; x < nx; x++) all[y * nx + x] = new int[]{(w - side) * x / (nx - 1), (h - side) * y / (ny - 1), side, side};
        return all;
    }

    /**
     * Could somebody be in the picture whose face was not found? Then nobody may be left uncovered for being a man: what belongs to him and what to
     * her cannot be told. Signs: a person without a face, and (when no woman's face was found) a woman's figure, or much more hair than the faces explain.
     *
     * @param hair how much of the picture is hair (0..1); faces, kinds: who was found (FaceKind)
     */
    public static boolean somebodyElse(List<NudeDetect.Det> people, List<NudeDetect.Det> dets, List<NudeDetect.Det> faces, int[] kinds, float hair, int w, int h) {
        for (NudeDetect.Det p : people) {
            if (p.score < SURE) continue;
            boolean face = false;
            for (NudeDetect.Det f : faces) {
                float x = f.x + f.w / 2, y = f.y + f.h / 2;
                if (x > p.x && x < p.x + p.w && y > p.y - 0.05f * p.h && y < p.y + 0.5f * p.h) face = true;
            }
            if (!face) return true;
        }
        float area = 0;
        for (int i = 0; i < faces.size(); i++) {
            if (kinds[i] == FaceKind.WOMAN) return false;
            area += faces.get(i).w * faces.get(i).h;
        }
        if (dets != null) for (NudeDetect.Det d : dets) if (d.label.startsWith("FEMALE_") && d.score >= 0.3f) return true;
        return hair * w * h > area;
    }
}
