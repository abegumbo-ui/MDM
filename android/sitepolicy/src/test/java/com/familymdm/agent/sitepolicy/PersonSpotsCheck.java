package com.familymdm.agent.sitepolicy;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;

/** Reading the person finder, and the signs of somebody unseen. Run by CI and by hand: java -cp ... PersonSpotsCheck */
public final class PersonSpotsCheck {
    private static void check(boolean ok, String what) {
        if (!ok) throw new AssertionError("FAILED: " + what);
        System.out.println("ok:   " + what);
    }

    private static NudeDetect.Det det(String label, float score, float x, float y, float w, float h) {
        return new NudeDetect.Det(label, score, x, y, w, h);
    }

    public static void main(String[] args) {
        float[] a = PersonSpots.squares();
        check(a.length / 4 == 19206, "as many squares as the model has answers: " + a.length / 4);
        float[] where = new float[a.length], sure = new float[a.length / 4];
        int i = 9 * (20 * 40 + 10); // the smallest squares: row 20, column 10
        sure[i] = 0.9f;
        sure[i + 9] = 0.6f; // the next square, the same person
        where[i * 4 + 2] = (float) Math.log(3); // three times as high
        where[(i + 9) * 4 + 2] = (float) Math.log(3);
        where[(i + 9) * 4 + 1] = -0.25f;
        sure[9 * 5] = 0.2f;
        List<NudeDetect.Det> l = PersonSpots.read(where, sure, new int[]{100, 0, 640, 640}, 0.3f);
        check(l.size() == 1 && l.get(0).score == 0.9f, "each once, and only the sure ones: " + l);
        NudeDetect.Det d = l.get(0);
        check(Math.abs(d.x + d.w / 2 - (100 + 84 * 2)) < 0.1 && Math.abs(d.y + d.h / 2 - 164 * 2) < 0.1 && Math.abs(d.w - 64) < 0.1 && Math.abs(d.h - 192) < 0.1, "in the picture's own pixels: " + d);
        int[][] parts = PersonSpots.corners(521, 359), last = {parts[parts.length - 1]};
        check(parts.length == 6 && last[0][0] + last[0][2] == 521 && last[0][1] + last[0][3] == 359 && parts[0][0] == 0 && PersonSpots.corners(150, 150).length == 0 && PersonSpots.corners(1500, 200).length == 0, "squares over the whole picture: " + parts.length);

        // A man alone, a couple, and a bride whose face was not found.
        NudeDetect.Det him = det("FACE_FEMALE", 0.9f, 100, 60, 50, 60), her = det("FACE_FEMALE", 0.9f, 260, 80, 50, 60), box = det("PERSON", 0.9f, 60, 50, 140, 400), box2 = det("PERSON", 0.7f, 220, 70, 140, 380);
        int[] man = {FaceKind.MAN};
        List<NudeDetect.Det> none = Collections.emptyList();
        check(!PersonSpots.somebodyElse(Arrays.asList(box), none, Arrays.asList(him), man, 0.01f, 400, 500), "a man alone");
        check(PersonSpots.somebodyElse(Arrays.asList(box, box2), none, Arrays.asList(him), man, 0.01f, 400, 500), "a second person without a face");
        check(PersonSpots.somebodyElse(Arrays.asList(box), Arrays.asList(det("FEMALE_BREAST_COVERED", 0.6f, 120, 200, 60, 50)), Arrays.asList(him), man, 0.01f, 400, 500), "a woman's figure and only his face");
        check(PersonSpots.somebodyElse(Arrays.asList(box), none, Arrays.asList(him), man, 0.03f, 400, 500), "more hair than his");
        check(!PersonSpots.somebodyElse(Arrays.asList(box, box2), Arrays.asList(det("FEMALE_BREAST_COVERED", 0.6f, 270, 200, 60, 50)), Arrays.asList(him, her), new int[]{FaceKind.MAN, FaceKind.WOMAN}, 0.05f, 400, 500), "both faces found: he may stay");
        check(PersonSpots.somebodyElse(Arrays.asList(box), none, none, new int[0], 0f, 400, 500), "a body and no face at all");
        System.out.println("PersonSpotsCheck OK");
    }
}
