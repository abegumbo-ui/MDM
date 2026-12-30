package com.familymdm.web;

import android.content.ContentValues;
import android.content.Context;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.webkit.URLUtil;
import android.widget.Toast;

import org.mozilla.geckoview.WebResponse;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Locale;
import java.util.Map;

/** Files a page gives, into Downloads. Apps do not come in this way: they go through LockGuard. */
final class Downloads {
    private Downloads() {}

    private static void say(Context c, String words) {
        new Handler(Looper.getMainLooper()).post(() -> Toast.makeText(c, words, Toast.LENGTH_LONG).show());
    }

    private static String header(WebResponse r, String name) {
        for (Map.Entry<String, String> h : r.headers.entrySet()) if (h.getKey().equalsIgnoreCase(name)) return h.getValue();
        return null;
    }

    static void save(Context any, WebResponse r) {
        Context c = any.getApplicationContext();
        String type = header(r, "content-type");
        if (type != null) type = type.split(";")[0].trim();
        String name = URLUtil.guessFileName(r.uri, header(r, "content-disposition"), type).replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_");
        if (name.toLowerCase(Locale.ROOT).matches(".*\\.(apk|apks|xapk|apkm|aab)$") || "application/vnd.android.package-archive".equals(type)) {
            say(c, "Apps cannot be downloaded here.");
            close(r.body);
            return;
        }
        if (r.body == null) return;
        String mime = type;
        say(c, "Saving " + name + " in Downloads.");
        new Thread(() -> {
            Uri to = null;
            try (InputStream in = r.body) {
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                    if (mime != null && !mime.isEmpty()) v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                    v.put(MediaStore.MediaColumns.IS_PENDING, 1);
                    to = c.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    try (OutputStream o = c.getContentResolver().openOutputStream(to)) {
                        copy(in, o);
                    }
                    v.clear();
                    v.put(MediaStore.MediaColumns.IS_PENDING, 0);
                    c.getContentResolver().update(to, v, null, null);
                } else {
                    try (OutputStream o = new FileOutputStream(new File(c.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), name))) {
                        copy(in, o);
                    }
                }
                say(c, name + " is in Downloads.");
            } catch (Exception e) {
                if (to != null) c.getContentResolver().delete(to, null, null); // half a file helps nobody
                say(c, name + " could not be saved.");
            }
        }, "download").start();
    }

    private static void copy(InputStream in, OutputStream o) throws java.io.IOException {
        byte[] b = new byte[65536];
        for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
    }

    private static void close(InputStream in) {
        try {
            if (in != null) in.close();
        } catch (java.io.IOException ignored) {
        }
    }
}
