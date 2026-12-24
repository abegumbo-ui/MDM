package com.familymdm.browser;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Shader;
import android.os.SystemClock;
import android.util.Log;

import com.familymdm.agent.sitepolicy.FaceKind;
import com.familymdm.agent.sitepolicy.NudeDetect;
import com.familymdm.agent.sitepolicy.PersonSpots;
import com.familymdm.agent.sitepolicy.PictureKind;
import com.familymdm.agent.sitepolicy.SkinMask;
import com.familymdm.agent.sitepolicy.SkinShape;

import java.io.InputStream;
import java.util.List;

/**
 * What happens to a picture that passed the nudity check: it goes away completely (swimwear, short clothes, a woman, any
 * person), its skin is covered, or it stays as it is. The app (Chrome and the other browsers) and our Browser each have
 * this same file. The quick checks come first, so a picture without anybody in it is done early.
 */
final class PictureCheck {
    private PictureCheck() {}

    static final int AS_IS = 0, COVERED = 1, GONE = 2;
    private static final int MOST_FACES = 6;
    private static FaceKind faces;
    private static boolean noFaces;

    /**
     * @param b      the picture (it can be changed); its skin is painted over in place when the answer is COVERED
     * @param nudity what the nudity check said, -1 when it could not look
     * @param who    whose skin: "all", "women" or "men"
     * @param remove which pictures go away completely (PictureKind.LEVELS)
     */
    static int look(Context c, Bitmap b, float nudity, boolean skin, String who, String remove) {
        boolean levels = PictureKind.above(remove);
        if (!skin && !levels) return AS_IS;
        long start = SystemClock.elapsedRealtime();
        List<NudeDetect.Det> dets = NudeNetRunner.detect(c, b);
        List<NudeDetect.Det> persons = PersonFinder.find(c, b);
        // Whoever wants people gone completely also wants the two far away in a landscape gone.
        if (persons != null && PersonFinder.best(persons) < PictureKind.SOMEBODY && (skin && SkinModel.whole() || "people".equals(remove) || "women".equals(remove))) persons.addAll(PersonFinder.findFar(c, b));
        float person = PersonFinder.best(persons);
        long quick = SystemClock.elapsedRealtime();
        // A level that cannot be checked on this phone removes the picture instead of letting it through.
        if (levels && (dets == null || person < 0)) return GONE;
        if (PictureKind.nobody(nudity, dets, person)) return AS_IS;
        if (PictureKind.enough(remove, person)) return GONE;
        // Clearly bare private parts: covering is not enough, whatever was chosen.
        if (dets != null) for (NudeDetect.Det d : dets) if (SkinMask.isPrivateExposed(d)) return GONE;
        boolean tell = "women".equals(remove) || skin && !"all".equals(who);
        List<NudeDetect.Det> small = tell || skin ? FaceFinder.find(c, b) : null;
        SkinShape shape = SkinModel.first(c, b);
        NudeDetect.People people = tell && dets != null && shape != null ? people(c, b, dets, small, persons, shape.seen().hair) : null;
        if (levels && (shape == null || PictureKind.remove(remove, nudity, dets, shape.seen(), person, people))) return GONE;
        if (!skin) return AS_IS;
        int w = b.getWidth(), h = b.getHeight();
        int[] px = new int[w * h];
        b.getPixels(px, 0, w, 0, 0, w, h);
        float covered = SkinModel.cover(c, b, shape, px, dets, small, persons, people, who);
        Log.d("PictureCheck", w + "x" + h + ": " + (quick - start) + " + " + (SystemClock.elapsedRealtime() - quick) + " ms"); // the quick checks, then the skin
        if (covered < 0 && SkinModel.whole()) return GONE; // no model, no outline
        if (covered < 0) covered = SkinMask.cover(px, w, h, people, who) + SkinMask.coverDetected(px, w, h, dets, people, who); // no model: by colour, in squares
        if (covered <= 0) return AS_IS;
        b.setPixels(px, 0, w, 0, 0, w, h);
        return COVERED;
    }

    /** Whoever does not want people to be seen at all does not see photos either that are too small to check. */
    static boolean tooSmall(int w, int h, boolean skin, String remove) {
        return w < PictureKind.TOO_SMALL && h < PictureKind.TOO_SMALL && (skin && SkinModel.whole() || "people".equals(remove) || "women".equals(remove));
    }

    /**
     * A very small picture (a round one on a button): too small for the other checkers, but the face finder sees the faces
     * in it, so only those count. Whose face it is cannot be told at this size, so it counts as anybody's.
     */
    static int tiny(Context c, Bitmap b, boolean skin, String remove) {
        boolean levels = "people".equals(remove) || "women".equals(remove);
        if (!skin && !levels) return AS_IS;
        int w = b.getWidth(), h = b.getHeight();
        int[] px = new int[w * h];
        b.getPixels(px, 0, w, 0, 0, w, h);
        if (tooSmall(w, h, skin, remove) && PictureKind.photo(px, w, h)) return GONE;
        List<NudeDetect.Det> found = FaceFinder.find(c, b);
        if (found == null || found.isEmpty()) return AS_IS;
        if (levels) return GONE;
        float covered = SkinModel.cover(c, b, SkinModel.first(c, b), px, null, found, null, null, "all");
        if (covered < 0) return GONE; // no skin model here
        if (covered == 0) return AS_IS;
        b.setPixels(px, 0, w, 0, 0, w, h);
        return COVERED;
    }

    private static synchronized FaceKind faces(Context c) {
        if (faces == null && !noFaces) {
            try (InputStream in = c.getAssets().open("facekind.bin")) {
                faces = FaceKind.read(in);
            } catch (Throwable e) {
                noFaces = true;
                Log.w("PictureCheck", "the man/woman checker could not start", e);
            }
        }
        return faces;
    }

    /**
     * Whose faces are in the picture; null when that cannot be told, or when somebody may be there whose face was not found (a bride looking down in
     * front of the groom): then everyone counts. small: the face finder's own faces, or null; hair: how much of the picture is hair.
     */
    private static NudeDetect.People people(Context c, Bitmap b, List<NudeDetect.Det> dets, List<NudeDetect.Det> small, List<NudeDetect.Det> persons, float hair) {
        FaceKind f = faces(c);
        if (f == null) return null;
        try {
            List<NudeDetect.Det> found = NudeDetect.People.faces(dets, 40);
            // Each finder misses some: somebody only one of them sees must not count as part of the man next to her.
            if (small != null) next:
            for (NudeDetect.Det s : small) {
                for (NudeDetect.Det d : found) if (Math.abs(s.x + s.w / 2 - d.x - d.w / 2) < 0.6f * d.w && Math.abs(s.y + s.h / 2 - d.y - d.h / 2) < 0.6f * d.h) continue next;
                found.add(s);
            }
            int[] kinds = new int[found.size()];
            for (int i = 0; i < kinds.length; i++) {
                NudeDetect.Det d = found.get(i);
                float size = Math.max(d.w, d.h), one = size < FaceKind.SIDE * 0.5f || i >= MOST_FACES ? -1 : f.man(face(b, d, FaceKind.GROW, false));
                if (one < 0) kinds[i] = FaceKind.UNSURE;
                else if (FaceKind.of(one, size) != FaceKind.MAN) kinds[i] = FaceKind.of(one, size);
                else kinds[i] = FaceKind.of(new float[]{one, f.man(face(b, d, FaceKind.GROW, true)), f.man(face(b, d, 1.35f, false)), f.man(face(b, d, 1.35f, true))}, size);
            }
            if (persons == null || PersonSpots.somebodyElse(persons, dets, found, kinds, hair, b.getWidth(), b.getHeight())) return null;
            return new NudeDetect.People(found, kinds);
        } catch (Throwable e) {
            Log.w("PictureCheck", "faces could not be told apart", e);
            return null;
        }
    }

    /** A face cut out of the picture, with some of what is around it (grow), as the man/woman checker wants it. */
    private static int[] face(Bitmap b, NudeDetect.Det d, float grow, boolean mirrored) {
        float side = Math.max(d.w, d.h) * grow, k = FaceKind.SIDE / side;
        Matrix m = new Matrix();
        m.setTranslate(-(d.x + d.w / 2 - side / 2), -(d.y + d.h / 2 - side / 2));
        m.postScale(k, k);
        if (mirrored) m.postScale(-1, 1, FaceKind.SIDE / 2f, 0);
        BitmapShader s = new BitmapShader(b, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
        s.setLocalMatrix(m);
        Paint p = new Paint(Paint.FILTER_BITMAP_FLAG);
        p.setShader(s);
        Bitmap face = Bitmap.createBitmap(FaceKind.SIDE, FaceKind.SIDE, Bitmap.Config.ARGB_8888);
        new Canvas(face).drawPaint(p);
        int[] px = new int[FaceKind.SIDE * FaceKind.SIDE];
        face.getPixels(px, 0, FaceKind.SIDE, 0, 0, FaceKind.SIDE, FaceKind.SIDE);
        face.recycle();
        return px;
    }
}
