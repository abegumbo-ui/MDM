package com.familymdm.agent;

import android.accessibilityservice.AccessibilityService;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.SystemClock;
import android.view.accessibility.AccessibilityNodeInfo;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.Proxy;
import java.net.URL;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * "Websites as apps": a website the parent picked on the dashboard gets its own icon on the home screen and opens by itself, without an address bar,
 * in LockGuard's own browser (SiteAppActivity). It does not need Chrome, so it keeps working while the browsers are closed.
 * Android asks before an icon goes on the home screen; LockGuard presses "Add" itself, and only while the home screen is in front.
 */
final class SiteApps {
    private SiteApps() {}

    static final class Site {
        final String id, url, name;
        final long at;

        Site(JSONObject o) {
            id = o.optString("id");
            url = o.optString("url");
            name = o.optString("name");
            at = o.optLong("at");
        }
    }

    static List<Site> list(Context c) {
        List<Site> out = new ArrayList<>();
        try {
            JSONArray a = new JSONObject(Agent.prefs(c).getString("policy", "{}")).optJSONArray("siteApps");
            for (int i = 0; a != null && i < a.length(); i++) {
                Site s = new Site(a.getJSONObject(i));
                if (!s.id.isEmpty() && s.url.startsWith("https://")) out.add(s);
            }
        } catch (Exception ignored) {
        }
        return out;
    }

    static Site byId(Context c, String id) {
        for (Site s : list(c)) if (s.id.equals(id)) return s;
        return null;
    }

    private static String shortcutId(String id) {
        return "siteapp:" + id;
    }

    /** Which ones have their icon on the home screen (for the dashboard). */
    static JSONArray report(Context c) {
        JSONArray out = new JSONArray();
        for (String id : pinned(c)) out.put(id);
        return out;
    }

    private static Set<String> pinned(Context c) {
        Set<String> out = new HashSet<>();
        try {
            for (ShortcutInfo s : c.getSystemService(ShortcutManager.class).getPinnedShortcuts())
                if (s.getId().startsWith("siteapp:") && s.isEnabled()) out.add(s.getId().substring(8));
        } catch (Exception ignored) { // the phone was not unlocked yet since it started
        }
        return out;
    }

    /** With every policy: icons of websites that were taken off stop opening; new ones wait for the home screen. */
    static void apply(Context c) {
        try {
            Set<String> on = pinned(c);
            for (Site s : list(c)) on.remove(s.id);
            if (!on.isEmpty()) {
                List<String> gone = new ArrayList<>();
                for (String id : on) gone.add(shortcutId(id));
                c.getSystemService(ShortcutManager.class).disableShortcuts(gone, "This app was removed.");
            }
        } catch (Exception ignored) {
        }
        waiting = !list(c).isEmpty();
        BlockAccessibilityService s = BlockAccessibilityService.running();
        if (s != null) s.main(() -> kick(s));
    }

    /** Something may still have to go on the home screen (kick() is called on every screen change, so it asks this first). */
    private static volatile boolean waiting;
    private static volatile boolean fetching;

    /** The home screen came to the front: is there an icon to put on it? At most twice for each time it was asked for on the dashboard. */
    static void kick(BlockAccessibilityService s) {
        if (!waiting || adding() || fetching || !s.atHome() || PermissionGrant.busy() || RemoteControl.active()) return;
        List<Site> all = list(s);
        Set<String> on = pinned(s);
        for (final Site x : all) {
            final String key = "siteAppTry:" + x.id + ":" + x.at;
            if (on.contains(x.id) || Agent.prefs(s).getInt(key, 0) >= 2) continue;
            fetching = true;
            new Thread(() -> {
                try {
                    icon(s, x);
                } finally {
                    fetching = false;
                }
                s.main(() -> {
                    if (!s.atHome() || adding()) return; // something else was opened meanwhile: the next time
                    Agent.prefs(s).edit().putInt(key, Agent.prefs(s).getInt(key, 0) + 1).apply();
                    s.startActivity(new Intent(s, SiteAppAddActivity.class).putExtra("id", x.id).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                });
            }, "site-app-icon").start();
            return;
        }
        waiting = false;
    }

    // ---------- putting it on the home screen ----------

    private static volatile long askedAt;
    private static volatile String askedName;

    static boolean adding() {
        return askedAt != 0 && SystemClock.elapsedRealtime() - askedAt < 12_000;
    }

    /** From SiteAppAddActivity, which is in front (Android wants that). False: this home screen takes no icons from apps. */
    static boolean pin(Context c, Site x) {
        ShortcutManager sm = c.getSystemService(ShortcutManager.class);
        if (sm == null || !sm.isRequestPinShortcutSupported()) return false;
        try {
            sm.enableShortcuts(Collections.singletonList(shortcutId(x.id))); // it was there before and was taken off
        } catch (Exception ignored) {
        }
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse("lockguard-site:" + x.id), c, SiteAppActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        ShortcutInfo info = new ShortcutInfo.Builder(c, shortcutId(x.id)).setShortLabel(x.name).setLongLabel(x.name).setIntent(open).setIcon(Icon.createWithAdaptiveBitmap(icon(c, x))).build();
        askedName = x.name;
        askedAt = SystemClock.elapsedRealtime();
        return sm.requestPinShortcut(info, null);
    }

    static boolean isPinned(Context c, String id) {
        return pinned(c).contains(id);
    }

    static void doneAdding() {
        askedAt = 0;
    }

    /** For the accessibility service while an icon is being added: presses "Add" on Android's own question, only when it names this very app. */
    static void onScreen(AccessibilityService s) {
        String name = askedName;
        if (!adding() || name == null) return;
        try {
            AccessibilityNodeInfo root = s.getRootInActiveWindow();
            if (root == null || s.getPackageName().equals(String.valueOf(root.getPackageName()))) return;
            List<AccessibilityNodeInfo> named = root.findAccessibilityNodeInfosByText(name);
            if (named == null || named.isEmpty()) return;
            for (AccessibilityNodeInfo b : root.findAccessibilityNodeInfosByText("Add")) {
                String t = String.valueOf(b.getText()).trim().toLowerCase(Locale.ROOT);
                if (!t.equals("add") && !t.equals("add to home screen") && !t.equals("add automatically")) continue;
                AccessibilityNodeInfo n = b;
                for (int up = 0; up < 3 && n != null && !n.isClickable(); up++) n = n.getParent();
                if (n != null && n.isClickable() && n.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                    askedName = null; // once only: every further press puts one more icon on the home screen
                    return;
                }
            }
        } catch (Exception ignored) {
        }
    }

    // ---------- its icon ----------

    /** The website's own icon on a white tile, kept on the phone; its first letter when it has none. Not on the main thread the first time. */
    static Bitmap icon(Context c, Site x) {
        File f = new File(c.getFilesDir(), "siteapp-" + x.id + "-" + x.at + ".png");
        Bitmap had = f.exists() ? BitmapFactory.decodeFile(f.getPath()) : null;
        if (had != null) return had;
        Bitmap own = android.os.Looper.myLooper() == android.os.Looper.getMainLooper() ? null : download(x.url);
        int size = 432;
        Bitmap b = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(b);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        if (own != null) {
            cv.drawColor(Color.WHITE);
            int pad = 80;
            cv.drawBitmap(own, null, new Rect(pad, pad, size - pad, size - pad), p);
        } else {
            cv.drawColor(0xFF1B5FC1);
            p.setColor(Color.WHITE);
            p.setTextSize(200);
            p.setTextAlign(Paint.Align.CENTER);
            p.setFakeBoldText(true);
            cv.drawText(x.name.isEmpty() ? "?" : x.name.substring(0, 1).toUpperCase(Locale.ROOT), size / 2f, size / 2f + 70, p);
            return b; // not kept: next time the website may answer
        }
        try (FileOutputStream o = new FileOutputStream(f)) {
            b.compress(Bitmap.CompressFormat.PNG, 100, o);
        } catch (Exception ignored) {
        }
        return b;
    }

    private static final Pattern LINK = Pattern.compile("<link\\b[^>]*>", Pattern.CASE_INSENSITIVE);
    private static final Pattern HREF = Pattern.compile("href\\s*=\\s*[\"']([^\"']+)[\"']", Pattern.CASE_INSENSITIVE);
    private static final Pattern SIZE = Pattern.compile("sizes\\s*=\\s*[\"'](\\d+)x", Pattern.CASE_INSENSITIVE);

    private static Bitmap download(String page) {
        String best = null;
        int bestSize = 0;
        byte[] html = get(page, 400_000);
        Matcher m = LINK.matcher(html == null ? "" : new String(html, java.nio.charset.StandardCharsets.UTF_8));
        while (m.find()) {
            String l = m.group(), low = l.toLowerCase(Locale.ROOT);
            Matcher h = HREF.matcher(l), z = SIZE.matcher(l);
            if (!low.contains("icon") || low.contains("mask-icon") || low.contains(".svg") || !h.find()) continue;
            int size = z.find() ? Integer.parseInt(z.group(1).length() > 4 ? "0" : z.group(1)) : low.contains("apple-touch-icon") ? 180 : 16;
            if (size > bestSize) {
                bestSize = size;
                best = h.group(1);
            }
        }
        for (String u : new String[]{best, "/apple-touch-icon.png", "/favicon.ico"}) {
            if (u == null) continue;
            try {
                byte[] raw = get(new URL(new URL(page), u).toString(), 2_000_000);
                Bitmap b = raw == null ? null : BitmapFactory.decodeByteArray(raw, 0, raw.length);
                if (b != null && b.getWidth() >= 32) return b;
            } catch (Exception ignored) {
            }
        }
        return null;
    }

    private static byte[] get(String url, int max) {
        if (!url.startsWith("https://")) return null;
        HttpURLConnection h = null;
        try {
            h = (HttpURLConnection) new URL(url).openConnection(Proxy.NO_PROXY);
            h.setConnectTimeout(8000);
            h.setReadTimeout(8000);
            if (h.getResponseCode() != 200) return null;
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            try (InputStream in = h.getInputStream()) {
                for (int n; (n = in.read(buf)) > 0 && o.size() < max; ) o.write(buf, 0, n);
            }
            return o.toByteArray();
        } catch (Exception e) {
            return null;
        } finally {
            if (h != null) h.disconnect();
        }
    }
}
