package com.familymdm.agent.sitepolicy;

import java.util.List;

/**
 * "Remove a picture that shows...": which pictures go away completely (dashboard: Pictures).
 *
 *   nudity   only what may show nudity (NudityPrep, not decided here)
 *   swim     also swimwear, underwear and no shirt
 *   short    also shorts, short skirts and bare shoulders
 *   people   any picture with a person in it
 *
 * Three checkers on the phone each say something about the picture: the nudity score, the body parts found, and how
 * much of it is skin, clothes and hair (SkinShape.seen). The numbers below weigh those against each other. They were
 * worked out on about 200 ordinary photos (suits, football, runners, swimwear, markets, food, animals, sand) and each
 * checked on photos it was not worked out on: swimwear is found about 9 times in 10 and modest pictures almost never go
 * with it; short clothes are found about 8 in 10, and about 1 in 5 modest pictures (bare arms, mostly) goes with them.
 *
 * Plain Java, checked off the phone by PictureKindCheck.
 */
public final class PictureKind {
    private PictureKind() {}

    public static final String[] LEVELS = {"nudity", "swim", "short", "people"};

    /** Is this one of the levels that need more than the nudity score? */
    public static boolean above(String level) {
        return "swim".equals(level) || "short".equals(level) || "people".equals(level);
    }

    private static final float[] PERSON = {1.742f, 2.211f, -0.928f, 0.350f, -0.002f, 0.315f, 0.217f, 1.520f, 1.193f, 0.975f, 1.798f, -3.032f};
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

    /** How sure it is that there is a real person in the picture: 0 is about even, higher is surer. */
    public static float person(List<NudeDetect.Det> dets, SkinShape.Seen s) {
        float part = 0;
        if (dets != null) for (NudeDetect.Det d : dets) // backs of things are often taken for a behind: not counted
            if (!d.label.startsWith("FACE") && !d.label.startsWith("BUTT") && !d.label.startsWith("ANUS")) part = Math.max(part, d.score);
        float skin = s.body + s.face;
        float whole = (float) Math.cbrt(Math.min(s.hair, 0.01f) * Math.min(s.face, 0.01f) * Math.min(s.clothes, 0.02f)) * 70;
        return sum(PERSON, best(dets, "FACE_FEMALE", "FACE_MALE"), part, (float) Math.sqrt(skin), Math.min(skin, 0.05f) * 20, Math.min(s.face, 0.02f) * 50,
                Math.min(s.hair, 0.01f) * 100, Math.min(s.clothes, 0.05f) * 20, whole, s.sure, s.verySure, s.kinds / 4f);
    }

    /**
     * Is it safe to say that nobody is in the picture, so that "cover skin" can leave it alone (a cat, a plate, sand)?
     * Never when anything points at bare skin: a close-up without a face looks like nobody too.
     */
    public static boolean nobody(float nudity, List<NudeDetect.Det> dets, SkinShape.Seen s) {
        if (dets == null || s == null || nudity < 0 || nudity >= 0.05f) return false;
        for (NudeDetect.Det d : dets) if (d.label.endsWith("_EXPOSED") || d.label.startsWith("FACE")) return false;
        return person(dets, s) <= -0.5f;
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
     */
    public static boolean remove(String level, float nudity, List<NudeDetect.Det> dets, SkinShape.Seen s) {
        if (!above(level)) return false;
        if (nudity >= 0.5f) return true;
        float person = person(dets, s);
        if ("people".equals(level) && person > -0.5f) return true;
        if (person <= -1f) return false; // nobody there: carrots, plates and sand can look like skin
        if (swim(nudity, dets, s) > -0.5f) return true;
        return "short".equals(level) && shortClothes(nudity, dets, s) > -0.5f;
    }
}
