package com.familymdm.agent;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;

import com.familymdm.agent.sitepolicy.SkinShape;

import org.json.JSONObject;

/**
 * "Cover skin" in videos: video_skin.js sends a small picture of the video several times a second and gets back where the skin is, from the same model as for
 * pictures (SkinModel). Asked by inspected browsers (https://ask.mdm.invalid/skin), our YouTube and our own Browser. The frame goes nowhere else and is not kept.
 */
public final class VideoSkin {
    private VideoSkin() {}

    /**
     * frame: "data:image/jpeg;base64,...", with "#n" behind it when nudity is to be looked for as well. The answer: {"w":64,"m":"base64, one byte a spot"}, with
     * "nude" when that was asked; {} when the model does not run here (the script then goes by colour alone).
     */
    public static String look(Context c, String frame) {
        try {
            if (frame == null || frame.length() > 400_000) return "{}";
            boolean nude = frame.endsWith("#n");
            int comma = frame.indexOf(',');
            byte[] jpg = Base64.decode(frame.substring(comma + 1, frame.length() - (nude ? 2 : 0)), Base64.DEFAULT);
            Bitmap b = BitmapFactory.decodeByteArray(jpg, 0, jpg.length);
            if (b == null) return "{}";
            JSONObject o = new JSONObject();
            byte[] spots = SkinModel.video(c, b);
            if (spots != null) o.put("w", SkinShape.VIDEO).put("m", Base64.encodeToString(spots, Base64.NO_WRAP));
            if (nude) o.put("nude", NudityCheck.score(c, b) >= PictureLevel.threshold(c, null));
            b.recycle();
            return o.toString();
        } catch (Throwable e) {
            return "{}";
        }
    }
}
