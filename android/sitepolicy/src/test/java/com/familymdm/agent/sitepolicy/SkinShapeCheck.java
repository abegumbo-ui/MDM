package com.familymdm.agent.sitepolicy;

import java.util.ArrayList;
import java.util.List;

/** Checks the smooth skin cover off the phone, with made-up answers in place of the model's. */
public final class SkinShapeCheck {
    private static int bad;

    private static void check(boolean ok, String what) {
        System.out.println((ok ? "ok   " : "FAIL ") + what);
        if (!ok) bad++;
    }

    private static final int S = SkinShape.SIDE, K = SkinShape.KINDS;

    /** The model's answer: "kind" inside a circle (centre and size as shares of the picture), background around it. */
    private static float[] circle(float cx, float cy, float r, int kind) {
        float[] o = new float[S * S * K];
        for (int y = 0; y < S; y++) for (int x = 0; x < S; x++) {
            float dx = (x + 0.5f) / S - cx, dy = (y + 0.5f) / S - cy;
            o[(y * S + x) * K + (dx * dx + dy * dy < r * r ? kind : 0)] = 8f;
        }
        return o;
    }

    private static int[] plain(int w, int h, int colour) {
        int[] px = new int[w * h];
        java.util.Arrays.fill(px, colour);
        return px;
    }

    public static void main(String[] a) {
        int w = 400, h = 300, blue = 0xFF2040A0, wood = 0xFFC68E5A;
        int[] all = {0, 0, w, h};

        // Skin of any colour is covered, by what it is: here blue, as in a photo with odd light.
        SkinShape s = new SkinShape(w, h);
        s.add(circle(0.5f, 0.5f, 0.2f, 3), all);
        int[] px = plain(w, h, blue);
        float c = s.paint(px, null, null, "all");
        check(px[150 * w + 200] == SkinMask.GREY, "skin is covered whatever its colour");
        check(px[10 * w + 10] == blue && px[290 * w + 390] == blue, "the rest of the picture stays");
        check(c > 0.09f && c < 0.2f, "about the size of the skin is covered: " + c);

        // Smooth: along the edge the cover comes in softly, not in steps of a whole square.
        int soft = 0;
        for (int x = 0; x < w; x++) if (px[150 * w + x] != blue && px[150 * w + x] != SkinMask.GREY) soft++;
        check(soft >= 2 && soft < 60, "a soft edge: " + soft + " points");
        int same = 0, first = -1;
        for (int y = 100; y < 150; y++) {
            int x = 0;
            while (x < w && px[y * w + x] == blue) x++;
            if (x == first) same++;
            first = x;
        }
        check(same < 40, "the edge follows the round shape");

        // Skin-coloured things that are not a person stay.
        s = new SkinShape(w, h);
        s.add(circle(0.5f, 0.5f, 0.01f, 0), all);
        px = plain(w, h, wood);
        check(SkinMask.isSkin(wood) && s.paint(px, null, null, "all") == 0 && px[150 * w + 200] == wood, "wood and sand stay, although the colour is like skin");
        check(s.closer().length == 0, "nobody in the picture: one look is enough");
        for (int kind : new int[]{1, 4, 5}) {
            s = new SkinShape(w, h);
            s.add(circle(0.5f, 0.5f, 0.2f, kind), all);
            check(s.paint(plain(w, h, wood), null, null, "all") == 0, "hair, clothes and things people hold stay (" + kind + ")");
        }

        // Closer looks: at the people only, in squares that keep their shape, whatever the size of the picture.
        s = new SkinShape(1000, 600);
        s.add(circle(0.2f, 0.5f, 0.1f, 3), new int[]{0, 0, 1000, 600});
        int[][] parts = s.closer();
        check(parts.length == 1 && Math.abs(parts[0][2] - parts[0][3]) <= 2 && parts[0][0] > 40 && parts[0][0] + parts[0][2] < 380, "someone in one corner of a wide picture: looked at there, not squashed");
        s.add(circle(0.5f, 0.5f, 0.3f, 2), parts[0]);
        px = plain(1000, 600, blue);
        s.paint(px, null, null, "all");
        int fx = parts[0][0] + parts[0][2] / 2 - 60;
        check(px[300 * 1000 + 200] == SkinMask.GREY && px[300 * 1000 + fx] == SkinMask.GREY && px[300 * 1000 + 600] == blue, "both looks count");
        s = new SkinShape(200, 320);
        float[] standing = new float[S * S * K];
        for (int y = 0; y < S; y++) for (int x = 0; x < S; x++) standing[(y * S + x) * K + (x > 60 && x < 200 && y > 15 && y < 250 ? 4 : 0)] = 8f;
        s.add(standing, new int[]{0, 0, 200, 320});
        check(s.closer().length == 1, "a small tall picture of someone standing: one closer look that keeps its shape: " + s.closer().length);
        s = new SkinShape(800, 1280);
        s.add(standing, new int[]{0, 0, 800, 1280});
        check(s.closer().length == 2 || s.closer().length == 3, "the same in a large picture: looked at in pieces: " + s.closer().length);
        s = new SkinShape(300, 300);
        s.add(circle(0.5f, 0.5f, 0.45f, 3), new int[]{0, 0, 300, 300});
        check(s.closer().length == 0, "a face that fills a square picture: one look is enough");

        // A strip of leg between trousers and a sock: the model is in doubt, the colour is the same as the face's.
        int tan = 0xFFD9A588, shade = 0xFFC08F75, khaki = 0xFFB89A52;
        for (int strip : new int[]{shade, khaki}) for (int held : new int[]{0, 1}) {
            int[] legs = plain(w, h, khaki);
            for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
                if (y < h / 3) legs[y * w + x] = (x + y) % 3 == 0 ? shade : tan;
                if (y > h * 0.7 && y < h * 0.75) legs[y * w + x] = strip;
            }
            float[] doubt = new float[S * S * K];
            for (int y = 0; y < S; y++) for (int x = 0; x < S; x++) {
                int i = (y * S + x) * K;
                if (y < S / 3) doubt[i + 3] = 9;
                else {
                    doubt[i + 4] = 9; // clothes
                    if (y > S * 0.7 && y < S * 0.75) doubt[i + 2] = 7.2f; // perhaps skin
                    if (held == 1) doubt[i + 5] = 8.6f; // or something in the hand
                }
            }
            s = new SkinShape(w, h);
            s.add(doubt, all);
            s.paint(legs, null, null, "all");
            boolean covered = legs[(int) (h * 0.725) * w + w / 2] == SkinMask.GREY;
            check(covered == (strip == shade && held == 0) && legs[(int) (h * 0.5) * w + w / 2] == khaki, (strip == shade ? "the colour of their own skin" : "the colour of the trousers") + (held == 1 ? ", on a thing they hold" : "") + ": " + (covered ? "covered" : "stays"));
        }

        // Nearly only black and white: every spot against its surroundings.
        int[] hard = new int[S * S];
        for (int y = 0; y < S; y++) for (int x = 0; x < S; x++) hard[y * S + x] = x < S / 2 ? 0xFF050505 : (x + y) % 9 == 0 ? 0xFFE8E8E8 : 0xFFFAFAFA;
        int[] evened = SkinShape.even(hard);
        int white = evened[128 * S + 224] & 0xFF, spot = 0;
        for (int x = 210; x < 230; x++) spot = Math.max(spot, white - (evened[128 * S + x] & 0xFF));
        check(spot > 14 && white < 235 && (evened[128 * S + 40] & 0xFF) > 60, "small differences in the white part show, the black part is lighter: " + spot + ", " + white);
        s = new SkinShape(w, h);
        s.add(circle(0.5f, 0.5f, 0.2f, 3), all);
        check(!s.missed(java.util.Arrays.asList(new NudeDetect.Det("FACE", 0.9f, w * 0.45f, h * 0.45f, w * 0.1f, h * 0.1f))) && !s.missed(null), "a face the model saw too");
        check(s.missed(java.util.Arrays.asList(new NudeDetect.Det("FACE", 0.9f, 4, 4, w * 0.1f, h * 0.1f))), "a face the model missed");

        // "The whole person": clothes and hair too, only the outline is left.
        s = new SkinShape(w, h);
        float[] dressed = circle(0.5f, 0.6f, 0.28f, 4), head = circle(0.5f, 0.25f, 0.1f, 3);
        for (int y = 0; y < S; y++) for (int x = 0; x < S; x++) if (head[(y * S + x) * K + 3] > head[(y * S + x) * K]) System.arraycopy(head, (y * S + x) * K, dressed, (y * S + x) * K, K);
        s.add(dressed, all);
        px = plain(w, h, wood);
        s.paint(px, null, null, null, "all", true);
        check(px[(int) (h * 0.6) * w + w / 2] == SkinMask.GREY && px[(int) (h * 0.25) * w + w / 2] == SkinMask.GREY && px[(int) (h * 0.6) * w + 4] == wood, "the whole person is covered, what is around them stays");
        px = plain(w, h, wood);
        s.paint(px, null, null, "all");
        check(px[(int) (h * 0.6) * w + w / 2] == wood, "without it the clothes stay");
        // In a group photo the model sees nobody; the face finder does.
        s = new SkinShape(w, h);
        s.add(circle(0.5f, 0.5f, 0.001f, 0), all);
        px = plain(w, h, wood);
        s.paint(px, null, java.util.Arrays.asList(new NudeDetect.Det("FACE", 0.9f, w * 0.5f, h * 0.2f, 10, 12)), null, "all", true);
        check(px[(int) (h * 0.2f + 45) * w + w / 2 + 5] == SkinMask.GREY && px[(int) (h * 0.2f + 45) * w + w / 2 + 60] == wood, "the body under a small face");
        // Only women: he stays, clothes and all, she does not. When it cannot be told, it is covered.
        java.util.List<NudeDetect.Det> two2 = java.util.Arrays.asList(new NudeDetect.Det("FACE_FEMALE", 0.9f, 100, 50, 40, 50), new NudeDetect.Det("FACE_FEMALE", 0.9f, 260, 50, 40, 50), new NudeDetect.Det("FACE_FEMALE", 0.9f, 420, 50, 40, 50));
        NudeDetect.People who = new NudeDetect.People(two2, new int[]{FaceKind.WOMAN, FaceKind.MAN, FaceKind.UNSURE});
        check(who.coverWhole(120, 300, "women") && !who.coverWhole(280, 300, "women") && who.coverWhole(440, 300, "women") && who.coverWhole(900, 300, "women"), "women only");
        check(!who.coverWhole(120, 300, "men") && who.coverWhole(280, 300, "men") && who.coverWhole(440, 300, "men") && who.coverWhole(120, 300, "all"), "men only");

        // Two answers compared (the processor's and the graphics chip's).
        float[] one = circle(0.5f, 0.5f, 0.2f, 3), two = one.clone();
        check(SkinShape.different(one, two) == 0, "the same answer");
        for (int i = 0; i < S * K * 26; i += K) two[i + 4] = 30;
        check(Math.abs(SkinShape.different(one, two) - 26f / 256) < 0.001f, "a tenth of the points differ: " + SkinShape.different(one, two));
        java.util.Arrays.fill(two, Float.NaN);
        check(SkinShape.different(one, two) == 1, "nonsense is never the same");

        // Little holes are closed, a real gap stays.
        s = new SkinShape(w, h);
        float[] ring = circle(0.5f, 0.5f, 0.3f, 3);
        for (int y = 0; y < S; y++) for (int x = 0; x < S; x++) {
            float dx = (x + 0.5f) / S - 0.5f, dy = (y + 0.5f) / S - 0.5f, d2 = (x + 0.5f) / S - 0.35f;
            if (dx * dx + dy * dy < 0.018f * 0.018f) { ring[(y * S + x) * K + 3] = 0; ring[(y * S + x) * K] = 8f; }
            if (d2 * d2 + dy * dy < 0.09f * 0.09f) { ring[(y * S + x) * K + 3] = 0; ring[(y * S + x) * K] = 8f; }
        }
        s.add(ring, all);
        px = plain(w, h, blue);
        s.paint(px, null, null, "all");
        check(px[150 * w + 200] == SkinMask.GREY, "a little hole is closed");
        check(px[150 * w + 140] == blue, "a real gap stays");

        // "Women only": the skin of someone who is clearly a man stays; in doubt it is covered.
        List<NudeDetect.Det> faces = new ArrayList<>();
        faces.add(new NudeDetect.Det("FACE_MALE", 0.9f, 180, 130, 40, 40));
        NudeDetect.People people = new NudeDetect.People(faces);
        s = new SkinShape(w, h);
        s.add(circle(0.5f, 0.5f, 0.05f, 3), all);
        check(s.paint(plain(w, h, blue), null, people, "women") == 0, "women only: a man's skin stays");
        s = new SkinShape(w, h);
        s.add(circle(0.5f, 0.5f, 0.05f, 3), all);
        check(s.paint(plain(w, h, blue), null, people, "men") > 0, "men only: it is covered");

        // A bare body part the other detector found is covered even if the model saw nothing.
        List<NudeDetect.Det> bare = new ArrayList<>();
        bare.add(new NudeDetect.Det("BELLY_EXPOSED", 0.8f, 100, 100, 60, 50));
        s = new SkinShape(w, h);
        s.add(circle(0.5f, 0.5f, 0.01f, 0), all);
        px = plain(w, h, blue);
        s.paint(px, bare, null, "all");
        check(px[125 * w + 130] == SkinMask.GREY && px[125 * w + 300] == blue, "a bare part from the other detector is covered");

        // Black-and-white pictures are known, and looked at in warm tones too.
        int[] greyPhoto = new int[1000], almost = new int[1000], brown = new int[1000];
        for (int i = 0; i < 1000; i++) {
            int v = i % 256;
            greyPhoto[i] = 0xFF000000 | v * 0x010101;
            brown[i] = 0xFF000000 | Math.min(255, 20 + v * 9 / 10) << 16 | (10 + v * 8 / 10) << 8 | v * 6 / 10;
            almost[i] = i % 10 == 0 ? 0xFFC06040 : greyPhoto[i];
        }
        int[] warm = SkinShape.warm(new int[]{0xFF808080, 0xFFFFFFFF, 0x00101010});
        check(SkinShape.oneTone(greyPhoto) && SkinShape.oneTone(brown) && !SkinShape.oneTone(almost) && !SkinShape.oneTone(plain(10, 10, wood)), "a black-and-white or old brown photo is told from a colour one");
        check(((warm[0] >> 16) & 0xFF) > ((warm[0] >> 8) & 0xFF) && ((warm[0] >> 8) & 0xFF) > (warm[0] & 0xFF) && ((warm[1] >> 16) & 0xFF) == 255 && (warm[2] >>> 24) == 0, "warm tones: redder, never past white, see-through stays");

        // See-through parts of a picture stay see-through.
        s = new SkinShape(60, 50);
        s.add(circle(0.5f, 0.5f, 0.3f, 3), new int[]{0, 0, 60, 50});
        px = plain(60, 50, 0x00FFFFFF);
        s.paint(px, null, null, "all");
        check((px[25 * 60 + 30] >>> 24) == 0, "see-through stays see-through");

        if (bad > 0) System.exit(1);
    }
}
