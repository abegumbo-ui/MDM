package com.familymdm.agent;

import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * App files another app tried to install (an app updating itself, an APK downloaded in a browser): LockGuard is the
 * phone's handler for "install this file" (a device-owner rule, see PolicyApplier), so the file comes here instead of
 * Android's installer. It is kept in LockGuard's own storage until the parent approves it from the dashboard, or the
 * child enters a one-time install code; then LockGuard installs it itself (allowed for the device owner even with
 * "unknown sources" blocked). Nothing is installed without one of the two.
 */
final class HeldInstalls {
    private HeldInstalls() {}

    private static final String PREF = "heldInstalls";
    private static final long MAX_BYTES = 2_000_000_000L;

    private static File dir(Context c) {
        File d = new File(c.getFilesDir(), "held");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    static JSONArray list(Context c) {
        try {
            return new JSONArray(Agent.prefs(c).getString(PREF, "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    static JSONObject find(Context c, String id) {
        JSONArray l = list(c);
        for (int i = 0; i < l.length(); i++) {
            JSONObject o = l.optJSONObject(i);
            if (o != null && id.equals(o.optString("id"))) return o;
        }
        return null;
    }

    private static void save(Context c, JSONArray l) {
        Agent.prefs(c).edit().putString(PREF, l.toString()).apply();
    }

    /** Copies the file in and notes what it is. Returns the held entry ({id, pkg, label, version, from}). */
    static JSONObject hold(Context c, Uri uri, String fromPkg) throws Exception {
        return hold(c, uri, fromPkg, null);
    }

    static JSONObject hold(Context c, Uri uri, String fromPkg, Installer.Progress progress) throws Exception {
        long size = -1;
        try (android.content.res.AssetFileDescriptor d = c.getContentResolver().openAssetFileDescriptor(uri, "r")) {
            if (d != null) size = d.getLength();
        } catch (Exception ignored) { // only for the bar
        }
        String id = Long.toString(System.currentTimeMillis(), 36) + Integer.toString((int) (Math.random() * 1296), 36);
        File f = new File(dir(c), id + ".apk");
        long total = 0;
        try (InputStream in = c.getContentResolver().openInputStream(uri); OutputStream out = new FileOutputStream(f)) {
            if (in == null) throw new Exception("the file could not be read");
            byte[] buf = new byte[65536];
            for (int n; (n = in.read(buf)) > 0; ) {
                total += n;
                if (total > MAX_BYTES) throw new Exception("the file is too big");
                out.write(buf, 0, n);
                if (progress != null) progress.at(total, size);
            }
        } catch (Exception e) {
            f.delete();
            throw e;
        }
        PackageManager pm = c.getPackageManager();
        PackageInfo pi = pm.getPackageArchiveInfo(f.getAbsolutePath(), 0);
        if (pi == null) {
            f.delete();
            throw new Exception("this is not an app file");
        }
        String label = pi.packageName;
        try {
            ApplicationInfo ai = pi.applicationInfo;
            ai.sourceDir = f.getAbsolutePath();
            ai.publicSourceDir = f.getAbsolutePath();
            label = String.valueOf(ai.loadLabel(pm));
        } catch (Exception ignored) {
        }
        String fromLabel = fromPkg;
        try {
            if (fromPkg != null) fromLabel = String.valueOf(pm.getApplicationLabel(pm.getApplicationInfo(fromPkg, 0)));
        } catch (Exception ignored) {
        }
        boolean update = false;
        try {
            pm.getPackageInfo(pi.packageName, PackageManager.MATCH_UNINSTALLED_PACKAGES); // a hidden app is installed too
            update = true;
        } catch (Exception ignored) {
        }
        JSONObject o = new JSONObject().put("id", id).put("pkg", pi.packageName).put("label", label)
                .put("version", pi.versionName == null ? "" : pi.versionName).put("update", update)
                .put("from", fromLabel == null ? "" : fromLabel).put("size", total).put("at", System.currentTimeMillis());
        JSONArray l = list(c), keep = new JSONArray();
        // One waiting file per app: a newer try replaces the older one.
        for (int i = 0; i < l.length(); i++) {
            JSONObject x = l.optJSONObject(i);
            if (x != null && pi.packageName.equals(x.optString("pkg"))) new File(dir(c), x.optString("id") + ".apk").delete();
            else if (x != null) keep.put(x);
        }
        keep.put(o);
        save(c, keep);
        return o;
    }

    /**
     * "May update itself" on the dashboard (selfUpdateApps): a new version of such an app, already on the phone, is installed
     * at once without asking. Android itself only accepts it when it is signed like the installed app, so no other app can
     * come in this way.
     */
    static boolean selfUpdateAllowed(Context c, JSONObject held) {
        if (held == null || !held.optBoolean("update")) return false;
        try {
            JSONArray a = new JSONObject(Agent.prefs(c).getString("policy", "{}")).optJSONArray("selfUpdateApps");
            for (int i = 0; a != null && i < a.length(); i++) if (held.optString("pkg").equals(a.optString(i))) return true;
        } catch (Exception ignored) {
        }
        return false;
    }

    /** What the dashboard is told: "Foo 2.1 (update) · from Bar". */
    /** The held app's own icon, read from its file (or the installed copy if it is an update); null if neither works. */
    static android.graphics.drawable.Drawable icon(Context c, JSONObject o) {
        PackageManager pm = c.getPackageManager();
        try {
            String path = new File(dir(c), o.optString("id") + ".apk").getPath();
            android.content.pm.PackageInfo pi = pm.getPackageArchiveInfo(path, 0);
            if (pi != null && pi.applicationInfo != null) {
                pi.applicationInfo.sourceDir = path;
                pi.applicationInfo.publicSourceDir = path;
                return pi.applicationInfo.loadIcon(pm);
            }
        } catch (Throwable ignored) {
        }
        return UpdateWatch.iconOf(c, o.optString("pkg"));
    }

    static String describe(JSONObject o) {
        String v = o.optString("version");
        String from = o.optString("from");
        return o.optString("label") + (v.isEmpty() ? "" : " " + v) + (o.optBoolean("update") ? " (update)" : "") + (from.isEmpty() ? "" : " · from " + from);
    }

    /** Installs a held file (approved from the dashboard, or with a one-time code). */
    static String install(Context c, String id) throws Exception {
        return install(c, id, null, null);
    }

    static String install(Context c, String id, java.util.function.IntConsumer session, Installer.Progress progress) throws Exception {
        JSONObject o = find(c, id);
        File f = new File(dir(c), id + ".apk");
        if (o == null || !f.exists()) return "that app file is no longer on the phone";
        String msg;
        AppOrigin.held(c, o.optString("pkg")); // a yes to a file somebody opened here does not say where the file came from
        try (InputStream in = new FileInputStream(f)) {
            msg = Installer.installFromStream(c, in, "held", f.length(), session, progress);
        }
        drop(c, id);
        Agent.addEvent(c, "install", "Installing " + describe(o) + (AppFiles.SELF.equals(AppFiles.mode(c)) ? "" : " (approved)"));
        return o.optString("label") + ": " + msg;
    }

    /** Like every request, one that nobody answered for a day goes away, and its file with it. */
    static void expire(Context c) {
        if ("[]".equals(Agent.prefs(c).getString(PREF, "[]"))) return;
        JSONArray l = list(c);
        for (int i = 0; i < l.length(); i++) {
            JSONObject x = l.optJSONObject(i);
            if (x == null || System.currentTimeMillis() - x.optLong("at") < AskLog.DAY) continue;
            drop(c, x.optString("id"));
            Agent.addEvent(c, "install", "No answer for a day, so this app file was removed: " + describe(x));
        }
    }

    static String drop(Context c, String id) {
        new File(dir(c), id + ".apk").delete();
        JSONArray l = list(c), keep = new JSONArray();
        for (int i = 0; i < l.length(); i++) {
            JSONObject x = l.optJSONObject(i);
            if (x != null && !id.equals(x.optString("id"))) keep.put(x);
        }
        save(c, keep);
        return "removed";
    }
}
