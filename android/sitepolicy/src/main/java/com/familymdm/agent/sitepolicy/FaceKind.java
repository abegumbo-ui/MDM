package com.familymdm.agent.sitepolicy;

import java.io.DataInputStream;
import java.io.IOException;
import java.io.InputStream;

/**
 * Is a face a man's or a woman's? Intel's age-gender-recognition-retail-0013 (Open Model Zoo, Apache-2.0), only its
 * man/woman part, run here in plain Java: eight small layers, so it needs no other library and can be checked off the
 * phone (FaceKindCheck). Its numbers come from the file "facekind.bin" (tools/facekind/pack.py makes it from Intel's).
 *
 * Intel names its limits: faces of adults, at least 62 pixels wide, looking roughly this way. Smaller faces are often
 * called a man's when they are a woman's, so for those only "woman" is believed (see of()).
 */
public final class FaceKind {
    /** The face is looked at as a square of this many pixels. */
    public static final int SIDE = 62;
    /** How much of the picture around the face box goes along (1 = the box itself). */
    public static final float GROW = 1.15f;
    public static final int UNSURE = 0, MAN = 1, WOMAN = 2;

    private static final class Layer {
        int out, in, size, pad;
        float[] weights, bias;
    }

    private final Layer[] layers;

    private FaceKind(Layer[] layers) {
        this.layers = layers;
    }

    /** Reads the file: "LGFK", the number of layers, and for each {out, in, size, padding} and its half-precision numbers. */
    public static FaceKind read(InputStream from) throws IOException {
        DataInputStream in = new DataInputStream(new java.io.BufferedInputStream(from, 1 << 16));
        if (in.readInt() != 0x4C47464B) throw new IOException("not a face file");
        Layer[] l = new Layer[Integer.reverseBytes(in.readInt())];
        if (l.length < 1 || l.length > 20) throw new IOException("odd number of layers");
        for (int i = 0; i < l.length; i++) {
            Layer y = l[i] = new Layer();
            y.out = Integer.reverseBytes(in.readInt());
            y.in = Integer.reverseBytes(in.readInt());
            y.size = Integer.reverseBytes(in.readInt());
            y.pad = Integer.reverseBytes(in.readInt());
            if (y.out < 1 || y.out > 1024 || y.in < 1 || y.in > 1024 || y.size < 1 || y.size > 5) throw new IOException("odd layer");
            y.weights = halves(in, y.out * y.in * y.size * y.size);
            y.bias = halves(in, y.out);
        }
        return new FaceKind(l);
    }

    private static float[] halves(DataInputStream in, int n) throws IOException {
        byte[] b = new byte[n * 2];
        in.readFully(b);
        float[] f = new float[n];
        for (int i = 0; i < n; i++) f[i] = half((b[2 * i] & 0xFF) | (b[2 * i + 1] & 0xFF) << 8);
        return f;
    }

    /** A number of 16 bits (IEEE half precision) as an ordinary one. */
    static float half(int h) {
        int sign = (h & 0x8000) << 16, exp = (h >> 10) & 0x1F, frac = h & 0x3FF;
        if (exp == 0) return (sign != 0 ? -1f : 1f) * frac * (1f / (1 << 24)); // zero and the very small ones
        if (exp == 31) return Float.intBitsToFloat(sign | 0x7F800000 | frac << 13);
        return Float.intBitsToFloat(sign | (exp + 112) << 23 | frac << 13);
    }

    /** 0 = surely a woman, 1 = surely a man. px: SIDE x SIDE pixels (0xAARRGGBB). */
    public float man(int[] px) {
        float[] x = new float[3 * SIDE * SIDE]; // blue, green, red, as they are (0..255)
        for (int i = 0; i < SIDE * SIDE; i++) {
            x[i] = px[i] & 0xFF;
            x[SIDE * SIDE + i] = (px[i] >> 8) & 0xFF;
            x[2 * SIDE * SIDE + i] = (px[i] >> 16) & 0xFF;
        }
        int side = SIDE;
        for (int n = 0; n < layers.length; n++) {
            Layer l = layers[n];
            x = layer(l, x, side);
            side = side + 2 * l.pad - l.size + 1;
            if (n == layers.length - 1) break;
            for (int i = 0; i < x.length; i++) if (x[i] < 0) x[i] = 0;
            if (n < 3) { // the first three layers are each followed by "the strongest of 3 x 3, every second point"
                int to = (side - 3 + 1) / 2 + 1;
                x = strongest(x, l.out, side, to);
                side = to;
            }
        }
        return (float) (1 / (1 + Math.exp(x[0] - x[x.length / 2]))); // two answers: woman, man
    }

    private static float[] layer(Layer l, float[] x, int side) {
        int k = l.size, wide = side + 2 * l.pad, to = wide - k + 1;
        if (l.pad > 0) {
            float[] p = new float[l.in * wide * wide];
            for (int c = 0; c < l.in; c++) for (int y = 0; y < side; y++) System.arraycopy(x, (c * side + y) * side, p, (c * wide + y + l.pad) * wide + l.pad, side);
            x = p;
        }
        float[] out = new float[l.out * to * to];
        for (int o = 0; o < l.out; o++) {
            int base = o * to * to;
            java.util.Arrays.fill(out, base, base + to * to, l.bias[o]);
            for (int c = 0; c < l.in; c++) for (int ky = 0; ky < k; ky++) for (int kx = 0; kx < k; kx++) {
                float w = l.weights[((o * l.in + c) * k + ky) * k + kx];
                if (w == 0) continue;
                for (int y = 0; y < to; y++) {
                    int a = (c * wide + y + ky) * wide + kx, b = base + y * to;
                    for (int i = 0; i < to; i++) out[b + i] += w * x[a + i];
                }
            }
        }
        return out;
    }

    private static float[] strongest(float[] x, int channels, int side, int to) {
        float[] out = new float[channels * to * to];
        for (int c = 0; c < channels; c++) for (int y = 0; y < to; y++) for (int i = 0; i < to; i++) {
            float m = Float.NEGATIVE_INFINITY;
            for (int v = 2 * y; v < Math.min(side, 2 * y + 3); v++) for (int u = 2 * i; u < Math.min(side, 2 * i + 3); u++) m = Math.max(m, x[(c * side + v) * side + u]);
            out[(c * to + y) * to + i] = m;
        }
        return out;
    }

    /** What to believe about a face that was `size` pixels in the picture. */
    /**
     * After several looks at one face (as it is, mirrored, a little more around it): a man only when every look says so. He is the one who stays
     * uncovered, and one look alone can be far off (a woman with stickers on her face: from 0.02 to 0.62).
     */
    public static int of(float[] looks, float size) {
        float least = 1, sum = 0;
        for (float m : looks) {
            least = Math.min(least, m);
            sum += m;
        }
        int one = of(looks[0], size);
        return one == MAN && (least < 0.6f || sum / looks.length < 0.75f) ? UNSURE : one;
    }

    public static int of(float man, float size) {
        if (man <= 0.5f) return WOMAN;
        return man >= 0.6f && size >= SIDE ? MAN : UNSURE;
    }
}
