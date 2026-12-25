package com.familymdm.agent.sitepolicy;

import java.util.List;

/**
 * "Cover skin" as one smooth shape that follows the skin, instead of small squares.
 *
 * A model on the phone (Google's MediaPipe selfie multiclass segmenter, Apache-2.0) says for every point of a picture
 * what it is: background, hair, body skin, face skin, clothes or something worn. This class prepares the picture for it,
 * puts its answers together, follows the real outline in the picture, and paints. Because it goes by what a thing IS and
 * not by its colour, wood, sand and orange cloth stay, and dark skin and black-and-white photos are covered.
 *
 * The colour rule (SkinMask) is only a second opinion here, on people the model already found. Plain Java on raw pixels,
 * so it can be checked off the phone (SkinShapeCheck).
 */
public final class SkinShape {
    /** The model looks at 256 x 256 points and gives six numbers for each. */
    public static final int SIDE = 256, KINDS = 6;
    private static final int BACKGROUND = 0, BODY = 2, FACE = 3;
    /** The outline is worked out on a picture of at most this size (a small picture is worked out a little larger than it is), then laid over the real one. */
    private static final int WORK = 512, SMALL = 420;
    /** From this much certainty the cover starts, and from this much it is solid (a soft edge in between). */
    private static final float FROM = 0.24f, SOLID = 0.38f;

    private final int w, h, gw, gh;
    private final float[] skin, back, other;
    /** Hair, and things worn or held (glasses, a violin). */
    private final float[] thing;
    /** How much of the picture is people (0..1), as far as seen. */
    private float people;
    /** Where the people are, as far as the first look saw: left, top, right, bottom, as shares of the picture. */
    private float[] where;
    private Seen seen;

    /** What the first look at the whole picture saw: how much of it is hair, body skin, face, clothes and things worn (0..1 each). */
    public static final class Seen {
        public final float hair, body, face, clothes, other;
        /** How sure the model was where it saw a person: on average, and the share of points it was very sure of. */
        public final float sure, verySure;
        /** How many of hair, body, face and clothes were there at all. */
        public final int kinds;

        public Seen(float hair, float body, float face, float clothes, float other, float sure, float verySure, int kinds) {
            this.hair = hair;
            this.body = body;
            this.face = face;
            this.clothes = clothes;
            this.other = other;
            this.sure = sure;
            this.verySure = verySure;
            this.kinds = kinds;
        }
    }

    /** Null before the first look. */
    public Seen seen() {
        return seen;
    }

    /** For a picture of w x h pixels. */
    public SkinShape(int w, int h) {
        this.w = w;
        this.h = h;
        float k = Math.max(w, h) >= SMALL ? Math.min(1f, WORK / (float) Math.max(w, h)) : Math.min(3f, SMALL / (float) Math.max(w, h));
        gw = Math.max(1, Math.round(w * k));
        gh = Math.max(1, Math.round(h * k));
        skin = new float[gw * gh];
        back = new float[gw * gh];
        other = new float[gw * gh];
        thing = new float[gw * gh];
        java.util.Arrays.fill(back, 1f);
    }

    /**
     * A picture of one tone: black-and-white, or an old brown or blue one. Then red and blue follow the brightness in a
     * straight line, whatever is in the picture; in a colour photo they do not.
     */
    public static boolean oneTone(int[] px) {
        double n = px.length, sl = 0, sr = 0, sb = 0, ll = 0, lr = 0, lb = 0, rr = 0, bb = 0;
        for (int p : px) {
            double r = (p >> 16) & 0xFF, g = (p >> 8) & 0xFF, b = p & 0xFF, l = (r + g + b) / 3;
            sl += l;
            sr += r;
            sb += b;
            ll += l * l;
            lr += l * r;
            lb += l * b;
            rr += r * r;
            bb += b * b;
        }
        double vl = ll - sl * sl / n, vr = rr - sr * sr / n, vb = bb - sb * sb / n, cr = lr - sl * sr / n, cb = lb - sl * sb / n;
        if (vl <= n) return Math.abs(sr - sb) < n * 3; // hardly any light and dark in it: grey, or one plain colour
        // What is left of red and blue once the line is taken away, in steps of 0..255.
        double left = Math.sqrt(Math.max(0, vr - cr * cr / vl) / n) + Math.sqrt(Math.max(0, vb - cb * cb / vl) / n);
        return left < 9;
    }

    /**
     * A picture of one tone in warm colours, only for the model to look at. It learned from colour photos and takes a
     * grey hand for cloth; the same hand in warm tones it knows. Looked at both ways, more is found and cloth stays cloth.
     */
    public static int[] warm(int[] px) {
        int[] out = new int[px.length];
        for (int i = 0; i < px.length; i++) {
            int p = px[i];
            float v = (((p >> 16) & 0xFF) + ((p >> 8) & 0xFF) + (p & 0xFF)) / 3f;
            out[i] = (p & 0xFF000000) | Math.min(255, (int) (v * 1.18f)) << 16 | (int) (v * 0.92f) << 8 | (int) (v * 0.76f);
        }
        return out;
    }

    /**
     * SIDE x SIDE pixels of one tone, each spot set against its surroundings: in a picture that is nearly only black and white (an old print, a face in
     * hard light) the model sees no skin at all, and like this it does. Some cloth looks like skin then too, so it is only for pictures where a face was
     * found that the model missed (missed).
     */
    public static int[] even(int[] px) {
        int n = SIDE, r = 28;
        double[] s = new double[(n + 1) * (n + 1)], q = new double[(n + 1) * (n + 1)];
        float[] v = new float[n * n];
        for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) {
            int p = px[y * n + x], i = (y + 1) * (n + 1) + x + 1;
            float g = v[y * n + x] = (((p >> 16) & 0xFF) + ((p >> 8) & 0xFF) + (p & 0xFF)) / 3f;
            s[i] = g + s[i - 1] + s[i - n - 1] - s[i - n - 2];
            q[i] = (double) g * g + q[i - 1] + q[i - n - 1] - q[i - n - 2];
        }
        int[] out = new int[n * n];
        for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) {
            int x1 = Math.max(0, x - r), y1 = Math.max(0, y - r), x2 = Math.min(n, x + r + 1), y2 = Math.min(n, y + r + 1), a = (x2 - x1) * (y2 - y1);
            int i1 = y1 * (n + 1), i2 = y2 * (n + 1);
            double m = (s[i2 + x2] - s[i1 + x2] - s[i2 + x1] + s[i1 + x1]) / a, d = Math.sqrt(Math.max(0, (q[i2 + x2] - q[i1 + x2] - q[i2 + x1] + q[i1 + x1]) / a - m * m));
            float g = v[y * n + x];
            int e = (int) Math.max(0, Math.min(255, 0.75 * Math.max(0, Math.min(255, 125 + 58 * (g - m) / (d + 16))) + 0.25 * g));
            out[y * n + x] = (px[y * n + x] & 0xFF000000) | e << 16 | e << 8 | e;
        }
        return out;
    }

    /** Somebody the person finder saw and this model did not, not even from close by: far away, a few points high. */
    private final java.util.List<NudeDetect.Det> unseen = new java.util.ArrayList<>();

    public void unseen(NudeDetect.Det person) {
        unseen.add(person);
    }

    /** How much of this part of the picture the model takes for people (0..1). */
    public float inside(NudeDetect.Det d) {
        int x1 = Math.max(0, (int) (d.x * gw / w)), y1 = Math.max(0, (int) (d.y * gh / h)), x2 = Math.min(gw, (int) Math.ceil((d.x + d.w) * gw / w)), y2 = Math.min(gh, (int) Math.ceil((d.y + d.h) * gh / h));
        int n = 0, in = 0;
        for (int y = y1; y < y2; y++) for (int x = x1; x < x2; x++) {
            n++;
            if (back[y * gw + x] < 0.5f) in++;
        }
        return n == 0 ? 1 : in / (float) n;
    }

    /** A square around this part, a little larger than it: {x, y, width, height}. */
    public int[] around(NudeDetect.Det d) {
        float side = Math.max(48, Math.max(d.w, d.h) * 1.3f), x = d.x + d.w / 2 - side / 2, y = d.y + d.h / 2 - side / 2;
        int x1 = Math.max(0, Math.round(x)), y1 = Math.max(0, Math.round(y)), x2 = Math.min(w, Math.round(x + side)), y2 = Math.min(h, Math.round(y + side));
        return new int[]{x1, y1, Math.max(1, x2 - x1), Math.max(1, y2 - y1)};
    }

    /** Did the model see a person where this face is? */
    private boolean there(NudeDetect.Det f) {
        int x = Math.max(0, Math.min(gw - 1, (int) ((f.x + f.w / 2) * gw / w))), y = Math.max(0, Math.min(gh - 1, (int) ((f.y + f.h / 2) * gh / h)));
        return back[y * gw + x] < 0.5f;
    }

    /** Is there a face where the model, after all its looks, saw hardly any skin? */
    public boolean missed(List<NudeDetect.Det> faces) {
        if (faces == null) return false;
        for (NudeDetect.Det f : faces) {
            int x1 = Math.max(0, (int) ((f.x + f.w * 0.25f) * gw / w)), x2 = Math.min(gw - 1, (int) ((f.x + f.w * 0.75f) * gw / w));
            int y1 = Math.max(0, (int) ((f.y + f.h * 0.25f) * gh / h)), y2 = Math.min(gh - 1, (int) ((f.y + f.h * 0.75f) * gh / h));
            float sum = 0;
            int n = 0;
            for (int y = y1; y <= y2; y++) for (int x = x1; x <= x2; x++) {
                sum += skin[y * gw + x];
                n++;
            }
            if (n > 0 && sum / n < 0.35f) return true;
        }
        return false;
    }

    /** 256 x 256 pixels, as the model wants them: red, green, blue from -1 to 1. */
    public static float[] input(int[] px) {
        float[] in = new float[SIDE * SIDE * 3];
        for (int i = 0, o = 0; i < SIDE * SIDE; i++) {
            int p = px[i];
            in[o++] = ((p >> 16) & 0xFF) / 127.5f - 1f;
            in[o++] = ((p >> 8) & 0xFF) / 127.5f - 1f;
            in[o++] = (p & 0xFF) / 127.5f - 1f;
        }
        return in;
    }

    /**
     * After the first look at the whole picture: which parts deserve a closer look ({x, y, width, height} each). The
     * model looks at squares, so a tall or wide picture was squashed for it, and someone small in a corner got few
     * points. Here only the people are looked at again, in one to three squares that keep their shape.
     */
    public int[][] closer() {
        if (people < 0.0025f || where == null || Math.max(w, h) < 90) return new int[0][];
        float x = where[0] * w, y = where[1] * h, pw = (where[2] - where[0]) * w, ph = (where[3] - where[1]) * h;
        x -= pw * 0.08f;
        y -= ph * 0.08f;
        pw *= 1.16f;
        ph *= 1.16f;
        if (Math.max(pw, ph) < 16) return new int[0][];
        boolean tall = ph > pw * 1.2f, wide = pw > ph * 1.2f;
        // Someone who takes up little more than the model's own 256 points gains nothing from being cut in pieces.
        int most = Math.min(Math.max(pw, ph), Math.max(w, h)) <= 330 ? 1 : 3;
        int n = tall ? Math.min(most, (int) Math.ceil(ph / pw - 0.15f)) : wide ? Math.min(most, (int) Math.ceil(pw / ph - 0.15f)) : 1;
        float side = tall ? Math.max(pw, ph / n * 1.12f) : wide ? Math.max(ph, pw / n * 1.12f) : Math.max(pw, ph);
        // The people already fill a picture that is about square: the first look saw it all.
        if (n == 1 && side > Math.min(w, h) * 0.8f && Math.max(w, h) < Math.min(w, h) * 1.25f) return new int[0][];
        java.util.List<int[]> parts = new java.util.ArrayList<>();
        for (int i = 0; i < n; i++) {
            float at = n == 1 ? 0.5f : i / (float) (n - 1);
            float left = tall ? x + pw / 2 - side / 2 : x + (pw - side) * at, top = tall ? y + (ph - side) * at : wide ? y + ph / 2 - side / 2 : y + (ph - side) * at;
            int x1 = Math.max(0, Math.round(left)), y1 = Math.max(0, Math.round(top)), x2 = Math.min(w, Math.round(left + side)), y2 = Math.min(h, Math.round(top + side));
            if (x2 - x1 >= 16 && y2 - y1 >= 16) parts.add(new int[]{x1, y1, x2 - x1, y2 - y1});
        }
        return parts.toArray(new int[0][]);
    }

    /** Is a good part of the picture people? Then a look at it is worth comparing with. */
    public boolean somebody() {
        return people > 0.05f;
    }

    /** The same, straight from the model's answer. */
    public static boolean somebody(float[] out) {
        int n = 0;
        for (int i = 0; i < SIDE * SIDE; i++) for (int k = 1; k < KINDS; k++) if (out[i * KINDS + k] > out[i * KINDS]) {
            n++;
            break;
        }
        return n > 0.05f * SIDE * SIDE;
    }

    /** Two answers of the model about the same picture: for which share of the points do they name another kind (0..1)? */
    public static float different(float[] a, float[] b) {
        int n = Math.min(a.length, b.length) / KINDS, other = 0;
        for (int i = 0; i < n; i++) {
            int p = 0, q = 0;
            for (int k = 1; k < KINDS; k++) {
                if (a[i * KINDS + k] > a[i * KINDS + p]) p = k;
                if (b[i * KINDS + k] > b[i * KINDS + q]) q = k;
            }
            // Not a number (a chip that computes nonsense) is never the same.
            if (p != q || b[i * KINDS + q] != b[i * KINDS + q]) other++;
        }
        return n == 0 ? 1 : other / (float) n;
    }

    /** Adds what the model said (SIDE x SIDE x KINDS numbers) about the part {x, y, width, height} of the picture. */
    public void add(float[] out, int[] part) {
        float[] s = new float[SIDE * SIDE], b = new float[SIDE * SIDE], c = new float[SIDE * SIDE], t = new float[SIDE * SIDE];
        int person = 0, marked = 0, very = 0;
        int[] rows = new int[SIDE], cols = new int[SIDE];
        int[] count = new int[KINDS];
        double sure = 0;
        for (int i = 0; i < SIDE * SIDE; i++) {
            // The model gives plain scores: turn the six of each point into shares that add up to 1.
            float max = Float.NEGATIVE_INFINITY;
            int top = 0;
            for (int k = 0; k < KINDS; k++) if (out[i * KINDS + k] > max) { max = out[i * KINDS + k]; top = k; }
            double sum = 0;
            double[] e = new double[KINDS];
            for (int k = 0; k < KINDS; k++) sum += e[k] = Math.exp(out[i * KINDS + k] - max);
            s[i] = (float) ((e[BODY] + e[FACE]) / sum);
            b[i] = (float) (e[BACKGROUND] / sum);
            c[i] = 1 - s[i] - b[i]; // hair, clothes, something worn or held
            t[i] = (float) ((e[1] + e[5]) / sum);
            if (b[i] < 0.5f) person++;
            count[top]++;
            if (top != BACKGROUND) { // the highest score is e^0 = 1 here, so its share is 1 / sum
                marked++;
                rows[i / SIDE]++;
                cols[i % SIDE]++;
                sure += 1 / sum;
                if (1 / sum > 0.9) very++;
            }
        }
        people = Math.max(people, person / (float) (SIDE * SIDE));
        if (seen == null) {
            float n = SIDE * SIDE;
            if (marked > 0) where = new float[]{edge(cols, marked, false), edge(rows, marked, false), edge(cols, marked, true), edge(rows, marked, true)};
            int kinds = 0;
            for (int k = 1; k <= 4; k++) if (count[k] / n > 0.002f) kinds++;
            seen = new Seen(count[1] / n, count[BODY] / n, count[FACE] / n, count[4] / n, count[5] / n, marked == 0 ? 0 : (float) (sure / marked), marked == 0 ? 0 : very / (float) marked, kinds);
        }
        float kx = gw / (float) w, ky = gh / (float) h;
        int x1 = Math.max(0, Math.round(part[0] * kx)), y1 = Math.max(0, Math.round(part[1] * ky));
        int x2 = Math.min(gw, Math.round((part[0] + part[2]) * kx)), y2 = Math.min(gh, Math.round((part[1] + part[3]) * ky));
        for (int y = y1; y < y2; y++) {
            float v = (y + 0.5f - y1) / Math.max(1, y2 - y1) * SIDE - 0.5f;
            for (int x = x1; x < x2; x++) {
                float u = (x + 0.5f - x1) / Math.max(1, x2 - x1) * SIDE - 0.5f;
                int i = y * gw + x;
                skin[i] = Math.max(skin[i], at(s, SIDE, SIDE, u, v));
                back[i] = Math.min(back[i], at(b, SIDE, SIDE, u, v));
                other[i] = Math.max(other[i], at(c, SIDE, SIDE, u, v));
                thing[i] = Math.max(thing[i], at(t, SIDE, SIDE, u, v));
            }
        }
    }

    /** One frame of a video: how certain each of VIDEO x VIDEO spots is skin (0..255). whole: of a person, clothes and hair too. */
    public static final int VIDEO = 64;

    public static byte[] video(float[] out, boolean whole) {
        int k = SIDE / VIDEO;
        byte[] spots = new byte[VIDEO * VIDEO];
        for (int v = 0; v < VIDEO; v++) for (int u = 0; u < VIDEO; u++) {
            double all = 0;
            for (int y = 0; y < k; y++) for (int x = 0; x < k; x++) {
                int i = ((v * k + y) * SIDE + u * k + x) * KINDS;
                float max = out[i];
                for (int n = 1; n < KINDS; n++) max = Math.max(max, out[i + n]);
                if (out[i] >= max + 0f && max - Math.max(out[i + BODY], out[i + FACE]) > 6 && !whole) continue; // plainly not
                double sum = 0;
                for (int n = 0; n < KINDS; n++) sum += Math.exp(out[i + n] - max);
                all += whole ? 1 - Math.exp(out[i] - max) / sum : (Math.exp(out[i + BODY] - max) + Math.exp(out[i + FACE] - max)) / sum;
            }
            spots[v * VIDEO + u] = (byte) Math.round(255 * all / (k * k));
        }
        return spots;
    }

    /** Where the marked points begin or end along one side (0..1), leaving out the outermost hundredth: stray points. */
    private static float edge(int[] count, int all, boolean end) {
        int sum = 0;
        for (int k = 0; k < SIDE; k++) {
            int i = end ? SIDE - 1 - k : k;
            sum += count[i];
            if (sum * 100L >= all) return (end ? i + 1 : i) / (float) SIDE;
        }
        return end ? 1 : 0;
    }

    /** The value between four neighbouring points. */
    private static float at(float[] a, int aw, int ah, float x, float y) {
        x = Math.max(0, Math.min(aw - 1, x));
        y = Math.max(0, Math.min(ah - 1, y));
        int x0 = (int) x, y0 = (int) y, xn = Math.min(aw - 1, x0 + 1), yn = Math.min(ah - 1, y0 + 1);
        float fx = x - x0, fy = y - y0;
        return (a[y0 * aw + x0] * (1 - fx) + a[y0 * aw + xn] * fx) * (1 - fy) + (a[yn * aw + x0] * (1 - fx) + a[yn * aw + xn] * fx) * fy;
    }

    /**
     * Paints the skin over in place; returns how much of the picture was covered (0..1).
     *
     * @param dets   bare body parts from the other detector, or null: they are covered too, whatever the model thought
     * @param people whose skin is where, for who = "women" or "men" (null or anything else: everyone's)
     */
    public float paint(int[] px, List<NudeDetect.Det> dets, NudeDetect.People people, String who) {
        return paint(px, dets, null, people, who);
    }

    /** faces: where FaceSpots found a face, or null. They are covered too, also the ones too small for the model here. */
    public float paint(int[] px, List<NudeDetect.Det> dets, List<NudeDetect.Det> faces, NudeDetect.People people, String who) {
        return paint(px, dets, faces, people, who, false);
    }

    /** whole: the whole person, hair and clothes too, so that only the outline is left. Stockings, lace or tight clothes make no difference then. */
    public float paint(int[] px, List<NudeDetect.Det> dets, List<NudeDetect.Det> faces, NudeDetect.People people, String who, boolean whole) {
        int n = gw * gh;
        float[] light = new float[n], sure = new float[n], blue = new float[n], red = new float[n];
        boolean everyone = people == null || !("women".equals(who) || "men".equals(who));
        for (int y = 0; y < gh; y++) {
            int sy1 = (int) ((long) y * h / gh), sy2 = Math.max(sy1 + 1, (int) ((long) (y + 1) * h / gh));
            for (int x = 0; x < gw; x++) {
                int sx1 = (int) ((long) x * w / gw), sx2 = Math.max(sx1 + 1, (int) ((long) (x + 1) * w / gw));
                int r = 0, g = 0, b = 0, a = 0, m = 0;
                for (int sy = sy1; sy < sy2; sy++) for (int sx = sx1; sx < sx2; sx++) {
                    int p = px[sy * w + sx];
                    a += p >>> 24;
                    r += (p >> 16) & 0xFF;
                    g += (p >> 8) & 0xFF;
                    b += p & 0xFF;
                    m++;
                }
                int i = y * gw + x;
                light[i] = (0.299f * r + 0.587f * g + 0.114f * b) / (255f * m);
                blue[i] = b / (255f * m) - light[i];
                red[i] = r / (255f * m) - light[i];
                if (whole) {
                    // Rather a little too wide than an edge of somebody left: it begins where the model is only a third sure of a person.
                    sure[i] = Math.max(0, Math.min(1, 1 - back[i] - 0.11f));
                    continue;
                }
                float v = skin[i];
                // Second opinion: skin-coloured, on a person, and not hair, clothes or a thing (a ball, a bag).
                if (v < 0.6f && back[i] < 0.35f && other[i] < 0.45f && SkinMask.isSkin(((a / m) << 24) | ((r / m) << 16) | ((g / m) << 8) | (b / m))) v = 0.6f;
                sure[i] = v;
            }
        }
        if (!whole) ownColour(light, blue, red, sure);
        if (dets != null) for (NudeDetect.Det d : dets) if (d.label.endsWith("_EXPOSED") && d.score >= SkinMask.DETECT_MIN) oval(sure, d, 0.68f, 0.68f);
        if (whole) for (NudeDetect.Det d : unseen) oval(sure, d, 0.56f, 0.54f);
        if (faces != null) for (NudeDetect.Det d : faces) {
            // Someone too small for the model (a group photo): the body is where a body is, under the face.
            if (whole && !there(d)) oval(sure, new NudeDetect.Det("BODY", 1, d.x - d.w, d.y - 0.4f * d.h, 3 * d.w, 7.6f * d.h), 0.5f, 0.5f);
            oval(sure, d, 0.54f, 0.58f);
        }
        if (!everyone) {
            for (int y = 0; y < gh; y++) for (int x = 0; x < gw; x++)
                if (sure[y * gw + x] > 0 && !(whole ? people.coverWhole((x + 0.5f) * w / gw, (y + 0.5f) * h / gh, who) : people.cover((x + 0.5f) * w / gw, (y + 0.5f) * h / gh, who))) sure[y * gw + x] = 0;
        }
        float most = 0;
        for (float v : sure) most = Math.max(most, v);
        if (most < FROM) return 0;

        float[] cover = outline(light, sure);
        for (int i = 0; i < n; i++) {
            float t = Math.max(0, Math.min(1, (cover[i] - FROM) / (SOLID - FROM)));
            cover[i] = t * t * (3 - 2 * t);
        }
        fillHoles(cover);

        double covered = 0;
        int cr = (SkinMask.GREY >> 16) & 0xFF, cg = (SkinMask.GREY >> 8) & 0xFF, cb = SkinMask.GREY & 0xFF;
        for (int y = 0; y < h; y++) {
            float v = (y + 0.5f) * gh / h - 0.5f;
            for (int x = 0; x < w; x++) {
                float t = at(cover, gw, gh, (x + 0.5f) * gw / w - 0.5f, v);
                if (t < 0.004f) continue;
                covered += t;
                int p = px[y * w + x];
                int r = Math.round(((p >> 16) & 0xFF) * (1 - t) + cr * t), g = Math.round(((p >> 8) & 0xFF) * (1 - t) + cg * t), b = Math.round((p & 0xFF) * (1 - t) + cb * t);
                px[y * w + x] = (p & 0xFF000000) | (r << 16) | (g << 8) | b;
            }
        }
        return (float) (covered / ((double) w * h));
    }

    /** From this much the model thinks it possible that a spot is skin; and how far its colour may be from the person's own. */
    private static final float MAYBE = 0.07f, NEAR = 2.1f;

    /**
     * The narrow strip of leg between a trouser leg and a sock, a wrist at the end of a sleeve: too small for the model,
     * which takes it for clothes. But it has the colour of the skin that was found for certain in the same picture (the
     * face, the hands), and light and shade change that colour little. So where the model is in doubt, that decides.
     */
    private void ownColour(float[] light, float[] blue, float[] red, float[] sure) {
        int n = gw * gh, k = 0;
        double l = 0, b = 0, r = 0, ll = 0, bb = 0, rr = 0, br = 0;
        for (int i = 0; i < n; i++) {
            if (skin[i] < 0.8f || light[i] < 0.08f) continue;
            k++;
            l += light[i];
            b += blue[i];
            r += red[i];
            ll += light[i] * light[i];
            bb += blue[i] * blue[i];
            rr += red[i] * red[i];
            br += blue[i] * red[i];
        }
        if (k < Math.max(30, n / 1500)) return; // not enough skin to know its colour
        l /= k;
        b /= k;
        r /= k;
        // A picture of one tone, or skin in coloured light: its colour says nothing.
        if (r - b < 0.05) return;
        double dl = Math.sqrt(Math.max(0, ll / k - l * l)) + 0.05, vb = bb / k - b * b + 0.0002, vr = rr / k - r * r + 0.0002, c = br / k - b * r, det = vb * vr - c * c;
        if (det <= 0) return;
        for (int i = 0; i < n; i++) {
            if (sure[i] >= 0.6f || skin[i] < MAYBE || back[i] > 0.4f || thing[i] > 0.25f || Math.abs(light[i] - l) > 2.2 * dl) continue;
            double x = blue[i] - b, y = red[i] - r;
            if ((x * x * vr - 2 * x * y * c + y * y * vb) / det < NEAR * NEAR) sure[i] = 0.6f;
        }
    }

    /** A bare body part or a face that another detector found: an oval over it, a little larger than its box. */
    private void oval(float[] sure, NudeDetect.Det d, float kx, float ky) {
        float cx = (d.x + d.w / 2f) * gw / w, cy = (d.y + d.h / 2f) * gh / h;
        float rx = Math.max(2, d.w * kx * gw / w), ry = Math.max(2, d.h * ky * gh / h);
        for (int y = Math.max(0, (int) (cy - ry)); y <= Math.min(gh - 1, (int) (cy + ry)); y++) {
            for (int x = Math.max(0, (int) (cx - rx)); x <= Math.min(gw - 1, (int) (cx + rx)); x++) {
                float dx = (x - cx) / rx, dy = (y - cy) / ry;
                if (dx * dx + dy * dy <= 1) sure[y * gw + x] = 1f;
            }
        }
    }

    /**
     * The model's answer is coarse, so its edge is moved to the edge that is really in the picture (a "guided filter",
     * He, Sun and Tang), and never drawn tighter than the model's own answer.
     */
    private float[] outline(float[] light, float[] sure) {
        int n = gw * gh, r = Math.max(3, Math.round(Math.max(gw, gh) / 110f));
        float[] lp = new float[n], ll = new float[n];
        for (int i = 0; i < n; i++) {
            lp[i] = light[i] * sure[i];
            ll[i] = light[i] * light[i];
        }
        float[] ml = blur(light, r), mp = blur(sure, r), mlp = blur(lp, r), mll = blur(ll, r);
        float[] a = new float[n], b = new float[n];
        for (int i = 0; i < n; i++) {
            a[i] = (mlp[i] - ml[i] * mp[i]) / (mll[i] - ml[i] * ml[i] + 1e-3f);
            b[i] = mp[i] - a[i] * ml[i];
        }
        a = blur(a, r);
        b = blur(b, r);
        float[] soft = blur(sure, r / 2), out = new float[n];
        for (int i = 0; i < n; i++) out[i] = Math.max(a[i] * light[i] + b[i], soft[i]);
        return blur(blur(out, 1), 1);
    }

    /** The average of the (2r+1) x (2r+1) points around each point. */
    private float[] blur(float[] a, int r) {
        if (r < 1) return a.clone();
        float[] t = new float[a.length], o = new float[a.length];
        for (int y = 0; y < gh; y++) {
            float sum = 0;
            int row = y * gw;
            for (int x = -r; x <= r; x++) sum += a[row + Math.max(0, Math.min(gw - 1, x))];
            for (int x = 0; x < gw; x++) {
                t[row + x] = sum / (2 * r + 1);
                sum += a[row + Math.min(gw - 1, x + r + 1)] - a[row + Math.max(0, x - r)];
            }
        }
        for (int x = 0; x < gw; x++) {
            float sum = 0;
            for (int y = -r; y <= r; y++) sum += t[Math.max(0, Math.min(gh - 1, y)) * gw + x];
            for (int y = 0; y < gh; y++) {
                o[y * gw + x] = sum / (2 * r + 1);
                sum += t[Math.min(gh - 1, y + r + 1) * gw + x] - t[Math.max(0, y - r) * gw + x];
            }
        }
        return o;
    }

    /** Little holes inside the shape (an eye, a shiny spot) are closed; a real gap (between an arm and the body) stays. */
    private void fillHoles(float[] cover) {
        int n = gw * gh, small = Math.max(12, n / 170);
        boolean[] seen = new boolean[n];
        int[] todo = new int[n];
        for (int s = 0; s < n; s++) {
            if (seen[s] || cover[s] >= 0.5f) continue;
            int from = 0, to = 0;
            boolean edge = false;
            todo[to++] = s;
            seen[s] = true;
            while (from < to) {
                int i = todo[from++], x = i % gw, y = i / gw;
                if (x == 0 || y == 0 || x == gw - 1 || y == gh - 1) edge = true;
                if (x > 0 && !seen[i - 1] && cover[i - 1] < 0.5f) { seen[i - 1] = true; todo[to++] = i - 1; }
                if (x < gw - 1 && !seen[i + 1] && cover[i + 1] < 0.5f) { seen[i + 1] = true; todo[to++] = i + 1; }
                if (y > 0 && !seen[i - gw] && cover[i - gw] < 0.5f) { seen[i - gw] = true; todo[to++] = i - gw; }
                if (y < gh - 1 && !seen[i + gw] && cover[i + gw] < 0.5f) { seen[i + gw] = true; todo[to++] = i + gw; }
            }
            if (edge || to > small) continue;
            for (int k = 0; k < to; k++) {
                int i = todo[k];
                for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
                    int x = i % gw + dx, y = i / gw + dy;
                    if (x >= 0 && y >= 0 && x < gw && y < gh) cover[y * gw + x] = 1f;
                }
            }
        }
    }
}
