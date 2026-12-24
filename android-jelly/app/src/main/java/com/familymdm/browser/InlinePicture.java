package com.familymdm.browser;

import android.util.Base64;

/** A picture written as text ("data:image/jpeg;base64,..."), the way web pages carry small ones inside themselves. */
final class InlinePicture {
    private InlinePicture() {}

    static byte[] bytes(String dataUri) {
        int comma = dataUri.indexOf(',');
        String head = comma < 0 ? "" : dataUri.substring(0, comma), body = dataUri.substring(comma + 1);
        if (body.indexOf('%') >= 0) body = android.net.Uri.decode(body);
        return head.contains(";base64") || comma < 0 ? Base64.decode(body, Base64.DEFAULT) : body.getBytes(java.nio.charset.StandardCharsets.ISO_8859_1);
    }

    static String dataUri(byte[] picture) {
        boolean png = picture.length > 4 && (picture[0] & 0xFF) == 0x89 && picture[1] == 'P';
        return "data:image/" + (png ? "png" : "jpeg") + ";base64," + Base64.encodeToString(picture, Base64.NO_WRAP);
    }
}
