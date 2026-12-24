package com.familymdm.agent.sitepolicy;

import java.util.List;

/** Reading the face finder's answers, off the phone. Run by CI and by hand: java -cp ... FaceSpotsCheck */
public final class FaceSpotsCheck {
    private static void check(boolean ok, String what) {
        if (!ok) throw new AssertionError("FAILED: " + what);
        System.out.println("ok:   " + what);
    }

    private static float[][] nothing() {
        float[][] out = new float[9][];
        int[] steps = {8, 16, 32};
        for (int k = 0; k < 3; k++) {
            int n = (FaceSpots.SIDE / steps[k]) * (FaceSpots.SIDE / steps[k]);
            out[k] = new float[n];
            out[3 + k] = new float[n];
            out[6 + k] = new float[n * 4];
        }
        return out;
    }

    /** A face around cell (x, y) of one step, size in points of the 640 x 640 picture. */
    private static void face(float[][] out, int k, int x, int y, float sure, float size) {
        int step = 8 << k, i = y * (FaceSpots.SIDE / step) + x;
        out[k][i] = sure;
        out[3 + k][i] = sure;
        out[6 + k][i * 4 + 2] = out[6 + k][i * 4 + 3] = (float) Math.log(size / step);
    }

    public static void main(String[] a) {
        byte[] m = FaceSpots.model();
        check(m != null && m.length > 200_000 && m[4] == 'T' && m[5] == 'F' && m[6] == 'L', "the model is packed with the library");
        check(FaceSpots.scale(160, 121) == 4f && FaceSpots.scale(28, 28) == 4f && FaceSpots.scale(1280, 720) == 0.5f, "small pictures are enlarged, at most four times; large ones made smaller");
        int[] px = new int[FaceSpots.SIDE * FaceSpots.SIDE];
        px[0] = 0xFF102030;
        float[] in = FaceSpots.input(px);
        check(in[0] == 0x30 && in[1] == 0x20 && in[2] == 0x10, "blue, green, red, as they are");
        check(FaceSpots.read(nothing(), 4f, FaceSpots.SURE).isEmpty(), "nothing found: no faces");
        float[][] out = nothing();
        face(out, 0, 10, 20, 0.9f, 40);
        face(out, 0, 11, 20, 0.8f, 40); // the same one, seen from the next cell
        face(out, 1, 5, 10, 0.7f, 42); // and from the next step
        face(out, 0, 40, 20, 0.65f, 24); // somebody else
        face(out, 2, 15, 15, 0.4f, 100); // not sure enough
        List<NudeDetect.Det> f = FaceSpots.read(out, 4f, FaceSpots.SURE);
        check(f.size() == 2, "each face once, and only the sure ones: " + f);
        NudeDetect.Det d = f.get(0);
        check(Math.abs(d.w - 10) < 0.01 && Math.abs(d.x + d.w / 2 - 20) < 0.01 && Math.abs(d.y + d.h / 2 - 40) < 0.01, "in the picture's own pixels: " + d);

        // Two looks: what both half see in the same place is a face; what one of them half sees is not.
        NudeDetect.Det half = new NudeDetect.Det("FACE", 0.36f, 100, 40, 20, 24), other = new NudeDetect.Det("FACE", 0.5f, 10, 80, 20, 24);
        NudeDetect.Det same = new NudeDetect.Det("FACE", 0.7f, 200 - 118, 41, 20, 24), mirrorOnly = new NudeDetect.Det("FACE", 0.65f, 20, 100, 12, 14);
        List<NudeDetect.Det> two = FaceSpots.settle(java.util.Arrays.asList(half, other), java.util.Arrays.asList(same, mirrorOnly), 200);
        check(two.size() == 2 && two.get(0) == half && Math.abs(two.get(1).x - 168) < 0.01, "both looks agree, or one is sure: " + two);
        check(FaceSpots.settle(java.util.Arrays.asList(half, other), null, 200).isEmpty() && FaceSpots.unsure(java.util.Arrays.asList(half)), "half sure once is not enough");

        // A face too small for the skin model is covered where the face finder saw it.
        int w = 160, h = 120;
        int[] group = new int[w * h];
        java.util.Arrays.fill(group, 0xFF404040);
        SkinShape s = new SkinShape(w, h);
        float[] none = new float[SkinShape.SIDE * SkinShape.SIDE * SkinShape.KINDS];
        for (int i = 0; i < none.length; i += SkinShape.KINDS) none[i] = 20; // all background
        s.add(none, new int[]{0, 0, w, h});
        float covered = s.paint(group, null, f, null, "all");
        check(covered > 0.004f && covered < 0.05f && group[40 * w + 20] == SkinMask.GREY && group[90 * w + 120] == 0xFF404040, "the face is covered and the rest stays: " + covered);
        System.out.println("FaceSpotsCheck OK");
    }
}
