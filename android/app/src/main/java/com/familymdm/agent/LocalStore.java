package com.familymdm.agent;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

/**
 * The built-in server's storage (what Cloudflare KV is to the dashboard): one file in the app's private folder, held in
 * memory and written shortly after each change. Each value is the JSON record server.js keeps: {"v": value, "e": expires
 * (ms), "m": metadata, "b": 1 when the value is base64 bytes}. Shared by the Administrator screen and the background
 * check-in, so both always see the same thing.
 */
final class LocalStore {
    private LocalStore() {}

    private static TreeMap<String, String> map;
    private static File file;
    private static volatile boolean saving;

    private static synchronized TreeMap<String, String> load(Context c) {
        if (map != null) return map;
        file = new File(c.getApplicationContext().getFilesDir(), "localserver.json");
        map = new TreeMap<>();
        try {
            if (file.exists()) {
                byte[] b = java.nio.file.Files.readAllBytes(file.toPath());
                JSONObject o = new JSONObject(new String(b, StandardCharsets.UTF_8));
                for (java.util.Iterator<String> it = o.keys(); it.hasNext(); ) {
                    String k = it.next();
                    map.put(k, o.getString(k));
                }
            }
        } catch (Exception e) {
            android.util.Log.w("LocalStore", "could not read the built-in server's file: " + e);
        }
        return map;
    }

    static synchronized String get(Context c, String key) {
        return load(c).get(key);
    }

    static synchronized void put(Context c, String key, String record) {
        load(c).put(key, record);
        saveSoon();
    }

    static synchronized void delete(Context c, String key) {
        if (load(c).remove(key) != null) saveSoon();
    }

    /** Live keys starting with prefix, in order: [{name, e, m}]. */
    static synchronized String list(Context c, String prefix) {
        JSONArray out = new JSONArray();
        long now = System.currentTimeMillis();
        List<String> dead = new ArrayList<>();
        for (Map.Entry<String, String> en : load(c).tailMap(prefix == null ? "" : prefix).entrySet()) {
            if (prefix != null && !en.getKey().startsWith(prefix)) break;
            try {
                JSONObject r = new JSONObject(en.getValue());
                long e = r.optLong("e", 0);
                if (e > 0 && e <= now) {
                    dead.add(en.getKey());
                    continue;
                }
                JSONObject k = new JSONObject().put("name", en.getKey());
                if (e > 0) k.put("e", e);
                if (r.has("m")) k.put("m", r.get("m"));
                out.put(k);
            } catch (Exception ignored) {
            }
        }
        for (String k : dead) map.remove(k);
        if (!dead.isEmpty()) saveSoon();
        return out.toString();
    }

    private static void saveSoon() {
        if (saving) return;
        saving = true;
        new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> new Thread(LocalStore::save, "local-store").start(), 400);
    }

    private static void save() {
        String text;
        synchronized (LocalStore.class) {
            saving = false;
            JSONObject o = new JSONObject();
            try {
                for (Map.Entry<String, String> en : map.entrySet()) o.put(en.getKey(), en.getValue());
            } catch (Exception ignored) {
            }
            text = o.toString();
        }
        try {
            File tmp = new File(file.getPath() + ".tmp");
            try (FileOutputStream out = new FileOutputStream(tmp)) {
                out.write(text.getBytes(StandardCharsets.UTF_8));
                out.getFD().sync();
            }
            if (!tmp.renameTo(file)) throw new java.io.IOException("rename failed");
        } catch (Exception e) {
            android.util.Log.w("LocalStore", "could not save the built-in server's file: " + e);
        }
    }

    @SuppressWarnings("unused")
    static List<String> keys(Context c) {
        return Collections.unmodifiableList(new ArrayList<>(load(c).keySet()));
    }
}
