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

    private static final NudeDetect.People MEN = who(FaceKind.MAN), MIXED = who(FaceKind.MAN, FaceKind.WOMAN), SMALL = who(FaceKind.UNSURE), NO_FACE = who();

    private static NudeDetect.People who(int... kinds) {
        List<NudeDetect.Det> f = new ArrayList<>();
        for (int i = 0; i < kinds.length; i++) f.add(new NudeDetect.Det("FACE_FEMALE", 0.9f, 100 * i, 10, 20, 20));
        return new NudeDetect.People(f, kinds);
    }

    /** What goes: the levels that remove the picture, in order ("" keeps it everywhere). */
    private static void photo(String what, String goesAt, double nudity, double person, NudeDetect.People people, List<NudeDetect.Det> d, SkinShape.Seen s) {
        StringBuilder at = new StringBuilder();
        for (String l : PictureKind.LEVELS) if (PictureKind.remove(l, (float) nudity, d, s, (float) person, people)) at.append(at.length() == 0 ? "" : " ").append(l);
        check(at.toString().equals(goesAt), what + ": " + (at.length() == 0 ? "stays" : "goes at " + at));
    }

    private static boolean near(float a, double b) {
        return Math.abs(a - b) < 0.03;
    }

    public static void main(String[] a) {
        java.util.Random any = new java.util.Random(7);
        int n = 54;
        int[] photo = new int[n * n], grey = new int[n * n], logo = new int[n * n], cut = new int[n * n];
        for (int y = 0; y < n; y++) for (int x = 0; x < n; x++) {
            int v = (int) (110 + 90 * Math.sin(x / 7.0) * Math.cos(y / 9.0)) + any.nextInt(24), k = y * n + x;
            photo[k] = 0xFF000000 | v << 16 | Math.min(255, v / 2 + y) << 8 | Math.min(255, 40 + x * 2 + any.nextInt(20));
            grey[k] = 0xFF000000 | Math.min(255, 4 * Math.abs(x - y) + any.nextInt(12)) * 0x10101;
            logo[k] = (x - 27) * (x - 27) + (y - 27) * (y - 27) < 400 ? 0xFFE53935 : 0xFFFFFFFF;
            cut[k] = x < 8 ? 0 : photo[k];
        }
        check(PictureKind.photo(photo, n, n) && PictureKind.photo(grey, n, n) && !PictureKind.photo(logo, n, n) && !PictureKind.photo(cut, n, n), "a tiny photo is told from a logo");
        List<NudeDetect.Det> builder = dets("FACE_MALE", 0.65, "MALE_BREAST_EXPOSED", 0.46, "ARMPITS_EXPOSED", 0.24, "BELLY_EXPOSED", 0.62, "FEMALE_GENITALIA_COVERED", 0.25, "FEET_EXPOSED", 0.46);
        SkinShape.Seen builderSeen = seen(0.0006, 0.1521, 0.0093, 0.0032, 0, 0.794, 0.242, 3), suit = seen(0.1219, 0.0367, 0.3997, 0.1475, 0.0173, 0.866, 0.708, 4), nothing = seen(0, 0, 0, 0, 0, 0, 0, 0);
        photo("a bodybuilder on stage", "swim short women people", 0.535, 0.9, MEN, builder, builderSeen);
        check(near(PictureKind.swim(0.535f, builder, builderSeen), 6.91) && near(PictureKind.shortClothes(0.535f, builder, builderSeen), 7.76), "the same numbers as where they were worked out");
        photo("a beach volleyball player", "swim short women people", 0.156, 0.9, MIXED, dets("FACE_FEMALE", 0.63, "FEMALE_BREAST_COVERED", 0.42, "BELLY_EXPOSED", 0.71, "FEMALE_GENITALIA_COVERED", 0.34), seen(0.0379, 0.0802, 0.0114, 0.0463, 0.0202, 0.789, 0.367, 4));
        photo("the same sport from far away", "swim short women people", 0.091, 0.7, NO_FACE, dets(), seen(0.0153, 0.0879, 0.0009, 0.0075, 0.0214, 0.777, 0.388, 3));
        photo("a violinist with bare arms", "short women people", 0.056, 0.9, MIXED, dets("FACE_FEMALE", 0.7, "FEMALE_BREAST_COVERED", 0.29), seen(0.0165, 0.08, 0.0206, 0.147, 0.0208, 0.849, 0.677, 4));
        photo("a man in a suit", "people", 0, 0.9, MEN, dets("FACE_FEMALE", 0.79), suit);
        photo("a man and a woman in suits", "women people", 0, 0.9, MIXED, dets("FACE_FEMALE", 0.79), suit);
        photo("someone in a suit, the face too small to tell", "women people", 0, 0.9, SMALL, dets("FACE_FEMALE", 0.79), suit);
        photo("someone from behind", "women people", 0, 0.9, NO_FACE, dets(), suit);
        photo("the faces could not be looked at", "women people", 0, 0.9, null, dets(), suit);
        photo("a house", "", 0, 0.03, NO_FACE, dets(), nothing);
        photo("carrots, which look like skin", "", 0.081, 0.06, NO_FACE, dets(), seen(0.0115, 0.6591, 0.1895, 0.1214, 0.0004, 0.755, 0.326, 4));
        photo("a bare belly close up, no person found", "swim short women people", 0.2, 0.1, NO_FACE, dets("BELLY_EXPOSED", 0.7), seen(0, 0.6, 0, 0.1, 0, 0.8, 0.5, 2));
        check(PictureKind.enough("people", 0.5f) && !PictureKind.enough("people", 0.2f) && !PictureKind.enough("women", 0.9f), "only \"any person\" is decided by the person finder alone");
        check(PictureKind.nobody(0, dets(), 0.06f), "a cat: nothing more to look at");
        check(!PictureKind.nobody(0, dets("FACE_FEMALE", 0.4), 0.06f) && !PictureKind.nobody(0, dets(), 0.3f), "a face, or a person: looked at");
        check(!PictureKind.nobody(0.3f, dets(), 0.02f) && !PictureKind.nobody(0, dets("BELLY_EXPOSED", 0.3), 0.02f), "a close-up of bare skin without a face: looked at");
        check(!PictureKind.nobody(0, null, 0.02f) && !PictureKind.nobody(-1, dets(), 0.02f) && !PictureKind.nobody(0, dets(), -1), "what could not be checked is looked at");
        check(!PictureKind.remove("nudity", 0.99f, builder, builderSeen, 0.9f, MEN) && !PictureKind.remove(null, 0.99f, builder, builderSeen, 0.9f, MEN), "nudity itself is decided by its own check, not here");
        check(PictureKind.remove("swim", 0.6f, null, nothing, 0, null), "half sure of nudity is enough from swimwear up");

        // Whose skin is covered, with the faces told apart.
        NudeDetect.People two = who(FaceKind.MAN, FaceKind.WOMAN); // the man at 0..20, the woman at 100..120
        check(!two.cover(10, 60, "women") && two.cover(110, 60, "women") && two.cover(10, 60, "men") && !two.cover(110, 60, "men"), "women only / men only follow the faces");
        check(two.cover(400, 60, "women") && two.cover(400, 60, "men") && SMALL.cover(10, 60, "men") && SMALL.cover(10, 60, "women"), "in doubt it is covered");
        List<NudeDetect.Det> many = dets("FACE_MALE", 0.9, "BELLY_EXPOSED", 0.9, "FACE_FEMALE", 0.3);
        check(NudeDetect.People.faces(many, 6).size() == 2 && NudeDetect.People.faces(many, 1).size() == 1 && NudeDetect.People.faces(null, 6).isEmpty(), "only faces are looked at, not too many");
        if (bad > 0) System.exit(1);
    }
}
