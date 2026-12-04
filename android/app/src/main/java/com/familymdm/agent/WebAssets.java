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
 * Serves the app's own copy of the dashboard and its server code (assets/web, copied in at build time from ../src and
 * src/main/web) at https://lockguard.local/web/..., a made-up address that never goes to the internet. A real https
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
        if (!path.startsWith("/web/") || path.contains("..")) return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", headers, new ByteArrayInputStream(new byte[0]));
        try {
            InputStream in = c.getAssets().open(path.substring(1));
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
