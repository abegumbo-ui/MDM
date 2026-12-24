package com.familymdm.agent.sitepolicy;

import java.util.List;

/**
 * "Remove a picture that shows...": which pictures go away completely (dashboard: Pictures).
 *
 *   nudity   only what may show nudity (NudityPrep, not decided here)
 *   swim     also swimwear, underwear and no shirt
 *   short    also shorts, short skirts and bare shoulders
 *   women    nudity and swimwear, and any picture with a woman (a picture of men only stays when their faces are clear)
 *   people   any picture with a person in it
 *
 * Whether anyone is there at all is the person finder's word (PersonFinder on the phone, 0..1). What they wear is
 * weighed from three things: the nudity score, the body parts found, and how much of the picture is skin, clothes and
 * hair (SkinShape.seen). Worked out on about 200 ordinary photos (suits, football, runners, swimwear, markets, food,
 * animals, sand) and each checked on photos it was not worked out on: people are found about 98 times in 100, and about
 * 4 in 100 pictures without anyone are taken for one; swimwear is found about 9 in 10 and modest pictures almost never
 * go with it; short clothes about 8 in 10, with about 1 in 5 modest pictures (bare arms, mostly).
 *
 * Plain Java, checked off the phone by PictureKindCheck.
 */
public final class PictureKind {
    private PictureKind() {}

    public static final String[] LEVELS = {"nudity", "swim", "short", "women", "people"};

    /** Is this one of the levels that need more than the nudity score? */
    public static boolean above(String level) {
        return "swim".equals(level) || "short".equals(level) || "women".equals(level) || "people".equals(level);
    }

    /** Below this many points on both sides no checker can be trusted: they miss more than half of the people in a photo of 56 points. */
    public static final int TOO_SMALL = 72;

    /**
     * A photo, and not a logo or a drawing: hardly any flat areas, and many colours (or, in black and white, nearly every shade of grey).
     * Worked out on 163 photos made 45 to 72 points small (all of them seen as photos) and the signs of 40 well-known sites (1 taken for a photo).
     */
    public static boolean photo(int[] px, int w, int h) {
        java.util.BitSet colours = new java.util.BitSet(4096), greys = new java.util.BitSet(16);
        int flat = 0, pairs = 0, clear = 0;
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
            int p = px[y * w + x], r = p >> 16 & 255, g = p >> 8 & 255, b = p & 255;
            if (p >>> 24 < 250) clear++;
            colours.set((r >> 4) << 8 | (g >> 4) << 4 | b >> 4);
            greys.set((r + g + b) / 3 >> 4);
            if (x == 0) continue;
            int q = px[y * w + x - 1];
            pairs++;
            if (Math.abs((q >> 16 & 255) - r) <= 2 && Math.abs((q >> 8 & 255) - g) <= 2 && Math.abs((q & 255) - b) <= 2) flat++;
        }
        return clear < 0.02f * w * h && flat <= 0.6f * pairs && (colours.cardinality() >= 1.5 * Math.sqrt(w * (double) h) || greys.cardinality() >= 11);
    }

    /** From this much on, the person finder says someone is there; below NOBODY it is sure that no one is. */
    public static final float SOMEBODY = 0.25f, NOBODY = 0.15f;
    private static final float[] SWIM = {4.750f, 1.372f, 0.770f, 2.529f, 3.166f, 0.884f, -0.542f, -4.093f};
    private static final float[] SHORT = {-0.463f, 1.104f, 1.089f, 3.808f, 2.127f, 5.086f, -0.791f, -2.244f};

    private static float sum(float[] w, float... x) {
        float s = w[w.length - 1];
        for (int i = 0; i < x.length; i++) s += w[i] * x[i];
        return s;
    }

    private static float best(List<NudeDetect.Det> dets, String... labels) {
        float b = 0;
        if (dets != null) for (NudeDetect.Det d : dets) for (String l : labels) if (d.label.equals(l)) b = Math.max(b, d.score);
        return b;
    }

    /**
     * Is it safe to say that nobody is in the picture, so that nothing more has to be looked at (a cat, a plate, sand)?
     * Never when anything points at bare skin: a close-up without a face looks like nobody too. person: the person
     * finder's answer, below 0 when it could not look.
     */
    public static boolean nobody(float nudity, List<NudeDetect.Det> dets, float person) {
        if (dets == null || person < 0 || person >= NOBODY || nudity < 0 || nudity >= 0.05f) return false;
        for (NudeDetect.Det d : dets) if (d.label.endsWith("_EXPOSED") || d.label.startsWith("FACE")) return false;
        return true;
    }

    /** Can this level be decided without the (slow) look at skin and clothes? */
    public static boolean enough(String level, float person) {
        return "people".equals(level) && person >= SOMEBODY;
    }

    private static float dressed(float[] w, float nudity, List<NudeDetect.Det> dets, SkinShape.Seen s) {
        float person = Math.max(1e-4f, s.hair + s.body + s.face + s.clothes + s.other);
        return sum(w, (float) Math.sqrt(Math.max(0, nudity)), s.body / (s.body + s.clothes + 0.003f), Math.min(3f, (float) Math.log1p(s.body / (s.face + 0.002f))), s.body / person,
                best(dets, "BELLY_EXPOSED", "MALE_BREAST_EXPOSED", "FEMALE_BREAST_EXPOSED", "BUTTOCKS_EXPOSED"),
                best(dets, "ARMPITS_EXPOSED", "FEMALE_GENITALIA_COVERED", "FEET_EXPOSED"), Math.min(s.body, 0.1f) * 10);
    }

    static float swim(float nudity, List<NudeDetect.Det> dets, SkinShape.Seen s) {
        return dressed(SWIM, nudity, dets, s);
    }

    static float shortClothes(float nudity, List<NudeDetect.Det> dets, SkinShape.Seen s) {
        return dressed(SHORT, nudity, dets, s);
    }

    /**
     * Should this picture be removed at this level? In doubt between two kinds it goes: these are the levels of someone
     * who would rather lose a fine picture than see the wrong one.
     *
     * @param people whose faces are in it, for "women" (null: could not be told, so it goes)
     */
    public static boolean remove(String level, float nudity, List<NudeDetect.Det> dets, SkinShape.Seen s, float person, NudeDetect.People people) {
        if (!above(level)) return false;
        if (nudity >= 0.5f) return true;
        // Somebody, or a bare part so clear that it does not matter what the person finder thinks.
        if (person < SOMEBODY && best(dets, "BELLY_EXPOSED", "MALE_BREAST_EXPOSED", "FEMALE_BREAST_EXPOSED", "BUTTOCKS_EXPOSED") < 0.6f) return false;
        if ("people".equals(level) || swim(nudity, dets, s) > -0.5f) return true;
        if ("women".equals(level)) return people == null || !people.onlyMen();
        return "short".equals(level) && shortClothes(nudity, dets, s) > -0.5f;
    }
}
