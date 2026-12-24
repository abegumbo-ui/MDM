package com.familymdm.agent;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;

import com.familymdm.agent.inspect.YoutubeInspector;
import com.familymdm.agent.sitepolicy.NudityPrep;
import com.familymdm.agent.sitepolicy.NudeDetect;
import com.familymdm.agent.sitepolicy.PictureKind;
import com.familymdm.agent.sitepolicy.SkinMask;
import com.familymdm.agent.sitepolicy.SkinShape;

import java.io.ByteArrayOutputStream;
import java.util.List;

/**
 * "Pictures in our Browser" for every browser that goes through Inspection (Chrome, Samsung
 * Internet, Edge...): each picture passes through here before the browser gets it, on the phone.
 * "nudity": a picture that may show nudity becomes plain grey. "skin": that, and the skin of people
 * covered by one smooth grey shape (SkinModel). "remove" says what else goes away completely: swimwear, short
 * clothes, any person (PictureKind). The same checks as our own Browser (PictureGuard there).
 */
final class ProxyPictureFilter implements YoutubeInspector.PictureFilter {
    private static final int MAX_SIDE = 1024, TINY = 48;
    private final Context c;
    private final boolean skin;
    private final String who, remove;

    ProxyPictureFilter(Context c, String mode, String who, String remove) {
        this.c = c;
        this.skin = "skin".equals(mode);
        this.who = who == null ? "all" : who;
        this.remove = PictureKind.above(remove) ? remove : "nudity";
    }

    @Override
    public byte[] filter(byte[] raw) {
        return filter(raw, null);
    }

    /** userAgent tells which browser asked: each can have its own picture level (PictureLevel). */
    @Override
    public byte[] filter(byte[] raw, String userAgent) {
        float cutOff = PictureLevel.threshold(c, PictureLevel.packageForUserAgent(userAgent));
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(raw, 0, raw.length, bounds);
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return grey(1, 1); // cannot be read, so cannot be checked
        if (bounds.outWidth < TINY && bounds.outHeight < TINY) return null; // icons
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inSampleSize = 1;
        while (Math.max(bounds.outWidth, bounds.outHeight) / (o.inSampleSize * 2) >= MAX_SIDE) o.inSampleSize *= 2;
        o.inMutable = true;
        Bitmap b = BitmapFactory.decodeByteArray(raw, 0, raw.length, o);
        if (b == null) return grey(bounds.outWidth, bounds.outHeight);
        int w = b.getWidth(), h = b.getHeight();
        float nudity = NudityCheck.score(c, b);
        if (nudity >= cutOff) return HiddenPicture.of(w, h);
        boolean levels = PictureKind.above(remove);
        if (!skin && !levels) return null;
        List<NudeDetect.Det> dets = NudeNetRunner.detect(c, b);
        SkinShape shape = SkinModel.first(c, b);
        // A level that cannot be checked on this phone removes the picture instead of letting it through.
        if (levels && (shape == null || dets == null || PictureKind.remove(remove, nudity, dets, shape.seen()))) return HiddenPicture.of(w, h);
        if (!skin || shape != null && PictureKind.nobody(nudity, dets, shape.seen())) return null;
        int[] px = new int[w * h];
        b.getPixels(px, 0, w, 0, 0, w, h);
        NudeDetect.People people = "all".equals(who) || dets == null ? null : new NudeDetect.People(dets);
        float covered = SkinModel.cover(c, b, shape, px, dets, people, who);
        if (covered < 0) covered = SkinMask.cover(px, w, h, people, who); // no model in this build: by colour, in squares
        if (covered <= 0) return null;
        b.setPixels(px, 0, w, 0, 0, w, h);
        return b.hasAlpha() ? png(b) : jpeg(b);
    }

    private static byte[] grey(int w, int h) {
        Bitmap one = Bitmap.createBitmap(new int[]{SkinMask.GREY}, 1, 1, Bitmap.Config.ARGB_8888);
        return png(Bitmap.createScaledBitmap(one, Math.max(1, Math.min(w, 2000)), Math.max(1, Math.min(h, 2000)), false));
    }

    /** Several times faster to make than PNG, and much smaller, for a photo without see-through parts. */
    private static byte[] jpeg(Bitmap b) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        b.compress(Bitmap.CompressFormat.JPEG, 88, out);
        return out.toByteArray();
    }

    private static byte[] png(Bitmap b) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        b.compress(Bitmap.CompressFormat.PNG, 100, out);
        return out.toByteArray();
    }
}
