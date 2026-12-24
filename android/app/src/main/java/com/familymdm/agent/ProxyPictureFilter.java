package com.familymdm.agent;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;

import com.familymdm.agent.inspect.YoutubeInspector;
import com.familymdm.agent.sitepolicy.NudityPrep;
import com.familymdm.agent.sitepolicy.PictureKind;
import com.familymdm.agent.sitepolicy.SkinMask;

import java.io.ByteArrayOutputStream;

/**
 * "Pictures in our Browser" for every browser that goes through Inspection (Chrome, Samsung
 * Internet, Edge...): each picture passes through here before the browser gets it, on the phone.
 * "nudity": a picture that may show nudity becomes plain grey. "skin": that, and the skin of people
 * covered by one smooth grey shape (SkinModel). "remove" says what else goes away completely: swimwear, short
 * clothes, women, any person (PictureCheck). The same checks as our own Browser (PictureGuard there).
 */
final class ProxyPictureFilter implements YoutubeInspector.PictureFilter {
    private static final int MAX_SIDE = 1024, TINY = 48, ICON = 24;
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

    private static volatile long installed;

    /** When this version of the app was installed: another one after each update. */
    private static long installed(Context c) {
        if (installed == 0) {
            try {
                installed = c.getPackageManager().getPackageInfo(c.getPackageName(), 0).lastUpdateTime;
            } catch (Exception e) {
                installed = 1;
            }
        }
        return installed;
    }

    /** Changes with every setting that changes what comes out, and with a new version of the app (better checkers). */
    @Override
    public String settings(String userAgent) {
        return installed(c) + "|" + skin + "|" + SkinModel.whole() + "|" + who + "|" + remove + "|" + PictureLevel.threshold(c, PictureLevel.packageForUserAgent(userAgent));
    }

    /** userAgent tells which browser asked: each can have its own picture level (PictureLevel). */
    @Override
    public byte[] filter(byte[] raw, String userAgent) {
        float cutOff = PictureLevel.threshold(c, PictureLevel.packageForUserAgent(userAgent));
        BitmapFactory.Options bounds = new BitmapFactory.Options();
        bounds.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(raw, 0, raw.length, bounds);
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return grey(1, 1); // cannot be read, so cannot be checked
        if (bounds.outWidth < ICON && bounds.outHeight < ICON) return null; // icons
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inSampleSize = 1;
        while (Math.max(bounds.outWidth, bounds.outHeight) / (o.inSampleSize * 2) >= MAX_SIDE) o.inSampleSize *= 2;
        o.inMutable = true;
        Bitmap b = BitmapFactory.decodeByteArray(raw, 0, raw.length, o);
        if (b == null) return grey(bounds.outWidth, bounds.outHeight);
        int w = b.getWidth(), h = b.getHeight();
        if (bounds.outWidth < TINY && bounds.outHeight < TINY || PictureCheck.tooSmall(bounds.outWidth, bounds.outHeight, skin, remove)) return after(PictureCheck.tiny(c, b, skin, remove), b, w, h);
        float nudity = NudityCheck.score(c, b);
        if (nudity >= cutOff) return HiddenPicture.of(w, h);
        return after(PictureCheck.look(c, b, nudity, skin, who, remove), b, w, h);
    }

    private static byte[] after(int what, Bitmap b, int w, int h) {
        switch (what) {
            case PictureCheck.GONE: return HiddenPicture.of(w, h);
            case PictureCheck.COVERED: return b.hasAlpha() ? png(b) : jpeg(b);
            default: return null;
        }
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
