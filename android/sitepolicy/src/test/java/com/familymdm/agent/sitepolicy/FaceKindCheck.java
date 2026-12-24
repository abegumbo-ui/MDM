package com.familymdm.agent.sitepolicy;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;

/**
 * Checks the man/woman network's arithmetic with a tiny made-up network, and, when the real file is given
 * (FaceKindCheck facekind.bin), a made-up face against the answer Intel's own file gives.
 */
public final class FaceKindCheck {
    private static int bad;

    private static void check(boolean ok, String what) {
        System.out.println((ok ? "ok   " : "FAIL ") + what);
        if (!ok) bad++;
    }

    private static void i(ByteArrayOutputStream o, int v) {
        for (int k = 0; k < 4; k++) o.write(v >> (8 * k));
    }

    private static void h(ByteArrayOutputStream o, int half) {
        o.write(half);
        o.write(half >> 8);
    }

    public static void main(String[] a) throws Exception {
        check(FaceKind.half(0x3C00) == 1f && FaceKind.half(0xC000) == -2f && FaceKind.half(0x3555) > 0.333f && FaceKind.half(0x3555) < 0.3334f
                && FaceKind.half(0) == 0f && FaceKind.half(0x0001) > 5.9e-8f && FaceKind.half(0x0001) < 6e-8f && FaceKind.half(0x7BFF) == 65504f, "half-precision numbers");
        // One layer the size of the whole face is not allowed to be read; a small one with two answers is.
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        o.write('L'); o.write('G'); o.write('F'); o.write('K');
        i(o, 1);
        i(o, 2); i(o, 3); i(o, 1); i(o, 0); // 2 answers from 3 colours, 1 x 1
        for (int w : new int[]{0x3C00, 0, 0, 0, 0, 0x3C00}) h(o, w); // first answer = blue, second = red
        h(o, 0); h(o, 0);
        FaceKind tiny = FaceKind.read(new ByteArrayInputStream(o.toByteArray()));
        int[] red = new int[FaceKind.SIDE * FaceKind.SIDE], blue = new int[red.length], grey = new int[red.length];
        java.util.Arrays.fill(red, 0xFFFF0000);
        java.util.Arrays.fill(blue, 0xFF0000FF);
        java.util.Arrays.fill(grey, 0xFF808080);
        check(tiny.man(red) > 0.99f && tiny.man(blue) < 0.01f && Math.abs(tiny.man(grey) - 0.5f) < 1e-6f, "colours go in as blue, green, red");
        boolean refused = false;
        try {
            FaceKind.read(new ByteArrayInputStream(new byte[]{1, 2, 3, 4, 5, 6, 7, 8}));
        } catch (java.io.IOException e) {
            refused = true;
        }
        check(refused, "another file is refused");
        check(FaceKind.of(0.2f, 100) == FaceKind.WOMAN && FaceKind.of(0.2f, 20) == FaceKind.WOMAN && FaceKind.of(0.9f, 80) == FaceKind.MAN
                && FaceKind.of(0.9f, 40) == FaceKind.UNSURE && FaceKind.of(0.55f, 80) == FaceKind.UNSURE, "a small face is never called a man's");
        check(FaceKind.of(new float[]{0.95f, 0.9f, 0.8f, 0.85f}, 100) == FaceKind.MAN && FaceKind.of(new float[]{0.62f, 0.02f, 0.58f, 0.6f}, 127) == FaceKind.UNSURE
                && FaceKind.of(new float[]{0.3f, 0.9f, 0.9f, 0.9f}, 127) == FaceKind.WOMAN && FaceKind.of(new float[]{0.95f, 0.9f, 0.8f, 0.85f}, 50) == FaceKind.UNSURE, "a man only when every look says so");
        if (a.length > 0 && new File(a[0]).exists()) {
            int[] face = new int[red.length];
            for (int y = 0; y < FaceKind.SIDE; y++) for (int x = 0; x < FaceKind.SIDE; x++) face[y * FaceKind.SIDE + x] = 0xFF000000 | (x * 4) << 16 | (y * 4) << 8 | ((x + y) * 2);
            try (InputStream in = new FileInputStream(a[0])) {
                float m = FaceKind.read(in).man(face);
                check(Math.abs(m - EXPECTED) < 1e-3f, "the real network answers " + m);
            }
        }
        if (bad > 0) System.exit(1);
    }

    /** What Intel's own file says about that made-up face. */
    private static final float EXPECTED = 0.798019f;
}
