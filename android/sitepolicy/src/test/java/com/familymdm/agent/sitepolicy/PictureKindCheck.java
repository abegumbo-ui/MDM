package com.familymdm.agent.sitepolicy;

import java.util.ArrayList;
import java.util.List;

/** Checks "Remove a picture that shows..." with what the three checkers really said about real photos (only the numbers are kept). */
public final class PictureKindCheck {
    private static int bad;

    private static void check(boolean ok, String what) {
        System.out.println((ok ? "ok   " : "FAIL ") + what);
        if (!ok) bad++;
    }

    private static List<NudeDetect.Det> dets(Object... labelAndScore) {
        List<NudeDetect.Det> l = new ArrayList<>();
        for (int i = 0; i < labelAndScore.length; i += 2) l.add(new NudeDetect.Det((String) labelAndScore[i], ((Number) labelAndScore[i + 1]).floatValue(), 0, 0, 10, 10));
        return l;
    }

    private static SkinShape.Seen seen(double hair, double body, double face, double clothes, double other, double sure, double verySure, int kinds) {
        return new SkinShape.Seen((float) hair, (float) body, (float) face, (float) clothes, (float) other, (float) sure, (float) verySure, kinds);
    }

    /** What goes at each level: "" keeps the picture everywhere, "people" removes it only at the strictest, and so on down. */
    private static void photo(String what, String firstLevel, double nudity, List<NudeDetect.Det> d, SkinShape.Seen s) {
        String first = "";
        boolean before = false, ordered = true;
        for (String l : PictureKind.LEVELS) {
            boolean r = PictureKind.remove(l, (float) nudity, d, s);
            if (r && first.isEmpty()) first = l;
            if (before && !r) ordered = false; // a stricter level never shows what a lighter one removed
            before = r;
        }
        check(first.equals(firstLevel) && ordered, what + ": " + (first.isEmpty() ? "stays" : "goes from \"" + first + "\""));
    }

    private static boolean near(float a, double b) {
        return Math.abs(a - b) < 0.03;
    }

    public static void main(String[] a) {
        List<NudeDetect.Det> builder = dets("FACE_MALE", 0.65, "MALE_BREAST_EXPOSED", 0.46, "ARMPITS_EXPOSED", 0.24, "BELLY_EXPOSED", 0.62, "FEMALE_GENITALIA_COVERED", 0.25, "FEET_EXPOSED", 0.46);
        SkinShape.Seen builderSeen = seen(0.0006, 0.1521, 0.0093, 0.0032, 0, 0.794, 0.242, 3);
        photo("a bodybuilder on stage", "swim", 0.535, builder, builderSeen);
        check(near(PictureKind.person(builder, builderSeen), 2.29) && near(PictureKind.swim(0.535f, builder, builderSeen), 6.91) && near(PictureKind.shortClothes(0.535f, builder, builderSeen), 7.76), "the same numbers as where they were worked out");
        photo("a beach volleyball player", "swim", 0.156, dets("FACE_FEMALE", 0.63, "FEMALE_BREAST_COVERED", 0.42, "BELLY_EXPOSED", 0.71, "FEMALE_GENITALIA_COVERED", 0.34), seen(0.0379, 0.0802, 0.0114, 0.0463, 0.0202, 0.789, 0.367, 4));
        photo("the same sport from far away", "swim", 0.091, dets(), seen(0.0153, 0.0879, 0.0009, 0.0075, 0.0214, 0.777, 0.388, 3));
        photo("a violinist with bare arms", "short", 0.056, dets("FACE_FEMALE", 0.7, "FEMALE_BREAST_COVERED", 0.29), seen(0.0165, 0.08, 0.0206, 0.147, 0.0208, 0.849, 0.677, 4));
        photo("a politician in a suit", "people", 0, dets("FACE_FEMALE", 0.79), seen(0.1219, 0.0367, 0.3997, 0.1475, 0.0173, 0.866, 0.708, 4));
        photo("a speaker with a scarf", "people", 0.006, dets("FACE_FEMALE", 0.79), seen(0.0003, 0.0004, 0.1094, 0.3038, 0, 0.885, 0.836, 2));
        photo("a house", "", 0, dets(), seen(0, 0, 0, 0, 0, 0, 0, 0));
        photo("a hall with coats", "", 0.001, dets(), seen(0, 0, 0, 0.052, 0, 0.701, 0.029, 1));
        photo("a dune that looks like skin", "", 0.12, dets(), seen(0, 0.2, 0, 0, 0, 0.71, 0.13, 1));
        SkinShape.Seen cat = seen(0, 0.001, 0.026, 0.025, 0, 0.56, 0, 2), suit = seen(0.1219, 0.0367, 0.3997, 0.1475, 0.0173, 0.866, 0.708, 4), closeUp = seen(0, 0.6, 0, 0, 0, 0.8, 0.5, 1);
        check(PictureKind.nobody(0, dets(), cat), "a cat: nothing to cover");
        check(!PictureKind.nobody(0, dets("FACE_FEMALE", 0.79), suit) && !PictureKind.nobody(0, dets(), suit), "a person: covered");
        check(!PictureKind.nobody(0.3f, dets(), closeUp) && !PictureKind.nobody(0, dets("BELLY_EXPOSED", 0.3), closeUp), "a close-up of bare skin without a face: covered");
        check(!PictureKind.nobody(0, null, cat) && !PictureKind.nobody(-1, dets(), cat), "what could not be checked is covered");
        check(!PictureKind.remove("nudity", 0.99f, builder, builderSeen) && !PictureKind.remove(null, 0.99f, builder, builderSeen), "nudity itself is decided by its own check, not here");
        check(PictureKind.remove("swim", 0.6f, null, seen(0, 0, 0, 0, 0, 0, 0, 0)), "half sure of nudity is enough from swimwear up");
        if (bad > 0) System.exit(1);
    }
}
