package com.familymdm.agent;

import android.content.Context;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * Serves the dashboard and its server code (fetched from the Raspberry Pi, see Dash) and the small pages that start them
 * (assets/web, from src/main/web) at https://lockguard.local/web/..., a made-up address that never goes to the internet. A real https
 * address is needed so the page counts as secure (the server code uses the browser's crypto) and its modules load.
 */
final class WebAssets {
    private WebAssets() {}

    static final String ORIGIN = "https://lockguard.local";

    /** The answer for a request to lockguard.local, or null for anything else (that goes out as usual). */
    static WebResourceResponse answer(Context c, WebResourceRequest req) {
        Uri u = req.getUrl();
        if (!"lockguard.local".equals(u.getHost())) return null;
        String path = u.getPath() == null ? "" : u.getPath();
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        // The apps' own icons, straight from the phone (the dashboard's server has them; the copy in the app has no server).
        if (path.startsWith("/api/icon/")) {
            try {
                android.content.pm.PackageManager pm = c.getPackageManager();
                android.graphics.drawable.Drawable d = pm.getApplicationIcon(pm.getApplicationInfo(path.substring(10), android.content.pm.PackageManager.MATCH_UNINSTALLED_PACKAGES));
                android.graphics.Bitmap b = android.graphics.Bitmap.createBitmap(96, 96, android.graphics.Bitmap.Config.ARGB_8888);
                d.setBounds(0, 0, 96, 96);
                d.draw(new android.graphics.Canvas(b));
                java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
                b.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, out);
                headers.put("Cache-Control", "max-age=3600");
                return new WebResourceResponse("image/png", null, 200, "OK", headers, new ByteArrayInputStream(out.toByteArray()));
            } catch (Exception e) {
                return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", headers, new ByteArrayInputStream(new byte[0]));
            }
        }
        if (!path.startsWith("/web/") || path.contains("..")) return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", headers, new ByteArrayInputStream(new byte[0]));
        try {
            InputStream in = path.startsWith("/web/src/") ? Dash.open(c, path.substring(9)) : c.getAssets().open(path.substring(1));
            return new WebResourceResponse(mime(path), "UTF-8", 200, "OK", headers, in);
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", headers, new ByteArrayInputStream(new byte[0]));
        }
    }

    private static String mime(String path) {
        if (path.endsWith(".js") || path.endsWith(".mjs")) return "text/javascript";
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".json")) return "application/json";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".svg")) return "image/svg+xml";
        return "application/octet-stream";
    }
}
