package com.familymdm.agent;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.app.admin.DevicePolicyManager;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** Silent install/uninstall through PackageInstaller (allowed without prompts for the device owner). */
final class Installer {
    static final String ACTION = "com.familymdm.agent.INSTALL_RESULT";

    private Installer() {}

    /**
     * The agent is the device owner, so it must be able to install, update and uninstall even when the
     * "block installs / unknown sources / uninstalls" restrictions are on for everyone else. They are paused
     * for two minutes (or until the result arrives), then put back by the next policy pass.
     */
    static void openWindow(Context c) {
        openWindow(c, "install");
    }

    /** kind: "install" lifts only "block all installs"; "uninstall" the uninstall ones (PolicyApplier.liftedForWindow). */
    static void openWindow(Context c, String kind) {
        Agent.prefs(c).edit().putLong("installWindowUntil", System.currentTimeMillis() + 2 * 60 * 1000)
                .putString("installWindowKind", kind).apply();
        PolicyApplier.applyStored(c);
    }

    static void closeWindow(Context c) {
        Agent.prefs(c).edit().putLong("installWindowUntil", 0).apply();
        PolicyApplier.applyStored(c);
    }

    static String installFromUrl(Context c, String url) throws IOException {
        return installFromUrl(c, url, null);
    }

    /** bearer: the device token, when the file is served by the dashboard itself (uploaded APKs). */
    /** How far a download has got (bytes so far, of total; total is -1 when unknown). */
    interface Progress {
        void at(long done, long total);
    }

    static String installFromUrl(Context c, String url, String bearer) throws IOException {
        return installFromUrl(c, url, bearer, null);
    }

    static String installFromUrl(Context c, String url, String bearer, Progress progress) throws IOException {
        if (url == null || !url.startsWith("https://")) throw new IOException("APK link must start with https://");
        // NO_PROXY: with browser inspection on, the phone's system proxy is this app's own inspection proxy, whose certificate this
        // app's own downloads (GitHub, the dashboard) deliberately do not trust. Without this the update download failed with
        // 'Trust anchor for certification path not found'.
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection(java.net.Proxy.NO_PROXY);
        conn.setConnectTimeout(20000);
        conn.setReadTimeout(60000);
        if (bearer != null) conn.setRequestProperty("authorization", "Bearer " + bearer);
        if (conn.getResponseCode() >= 400) {
            conn.disconnect();
            throw new IOException("download failed (HTTP " + conn.getResponseCode() + ")");
        }
        // Any size: the app goes straight from the download into Android's installer (no copy in between), so it needs
        // its own size free once, plus room for Android to unpack it.
        long size = conn.getContentLengthLong();
        long free = new android.os.StatFs(c.getFilesDir().getAbsolutePath()).getAvailableBytes();
        if (size > 0 && size * 2 + 200L * 1024 * 1024 > free) {
            conn.disconnect();
            throw new IOException("not enough space on the phone: the app is " + (size / 1048576) + " MB and only " + (free / 1048576) + " MB is free");
        }
        openWindow(c);
        PackageInstaller pi = c.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params =
                new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        if (size > 0) params.setSize(size);
        PackageInstaller.Session session = null;
        try {
            int id = pi.createSession(params);
            session = pi.openSession(id);
            try (InputStream in = conn.getInputStream(); OutputStream out = session.openWrite("apk", 0, size > 0 ? size : -1)) {
                byte[] buf = new byte[65536];
                int n;
                long done = 0, lastTold = 0;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n);
                    done += n;
                    if (progress != null && done - lastTold >= 256 * 1024) {
                        lastTold = done;
                        progress.at(done, size);
                    }
                }
                if (progress != null) progress.at(done, size);
                session.fsync(out);
            }
            openWindow(c); // a big download can take longer than the window: give the install its own two minutes
            session.commit(resultIntent(c, id, "install"));
        } catch (IOException | RuntimeException e) {
            if (session != null) session.abandon();
            closeWindow(c);
            throw e;
        } finally {
            if (session != null) session.close();
            conn.disconnect();
        }
        return "install started";
    }

    /** One update download at a time (pressing Update again while it downloads joins nothing new). */
    private static final Object SAVED_LOCK = new Object();

    /**
     * LockGuard's own update: downloaded into a file kept on the phone (filesDir/update-<build>.apk), so a download that
     * finished but was not installed (the app closed, the install screen dismissed) is used again instead of downloading
     * it all over, and a half-finished one carries on where it stopped. Older builds' files are removed.
     */
    static String installSaved(Context c, String url, int build, Progress progress) throws IOException {
        if (url == null || !url.startsWith("https://")) throw new IOException("APK link must start with https://");
        synchronized (SAVED_LOCK) {
            // Never two installs of the same update at once (the automatic update and the Update button, or two checks):
            // Android refuses the second as INSTALL_FAILED_DUPLICATE_PACKAGE. And nothing to do when it's already in.
            if (Updater.currentBuild(c) >= build) return "LockGuard is already on build " + Updater.currentBuild(c);
            long now = System.currentTimeMillis();
            if (build == selfBuild && now - selfAt < 3 * 60_000L) return "the update to build " + build + " is already installing";
            java.io.File dir = c.getFilesDir();
            java.io.File done = new java.io.File(dir, "update-" + build + ".apk");
            java.io.File part = new java.io.File(dir, "update-" + build + ".part");
            java.io.File[] old = dir.listFiles();
            if (old != null) for (java.io.File f : old) {
                String n = f.getName();
                if (n.startsWith("update-") && !n.equals(done.getName()) && !n.equals(part.getName())) f.delete();
            }
            if (!done.exists() || done.length() == 0) {
                long have = part.exists() ? part.length() : 0;
                HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection(java.net.Proxy.NO_PROXY);
                conn.setConnectTimeout(20000);
                conn.setReadTimeout(60000);
                if (have > 0) conn.setRequestProperty("Range", "bytes=" + have + "-");
                try {
                    int code = conn.getResponseCode();
                    if (code >= 400 && code != 416) throw new IOException("download failed (HTTP " + code + ")");
                    boolean resumed = code == 206;
                    if (!resumed) have = 0; // the server sent the whole file: start the file again
                    long rest = code == 416 ? 0 : conn.getContentLengthLong();
                    long size = rest > 0 ? have + rest : -1;
                    long free = new android.os.StatFs(dir.getAbsolutePath()).getAvailableBytes();
                    if (rest > 0 && rest + (size > 0 ? size : rest) + 200L * 1024 * 1024 > free)
                        throw new IOException("not enough space on the phone: the update is " + (size / 1048576) + " MB and only " + (free / 1048576) + " MB is free");
                    if (code != 416) {
                        try (InputStream in = conn.getInputStream(); OutputStream out = new java.io.FileOutputStream(part, resumed)) {
                            byte[] buf = new byte[65536];
                            int n;
                            long got = have, lastTold = 0;
                            while ((n = in.read(buf)) > 0) {
                                out.write(buf, 0, n);
                                got += n;
                                if (progress != null && got - lastTold >= 256 * 1024) {
                                    lastTold = got;
                                    progress.at(got, size);
                                }
                            }
                            if (progress != null) progress.at(got, size);
                        }
                    }
                    if (size > 0 && part.length() != size) throw new IOException("the download stopped early; press Update again to carry on");
                    if (!part.renameTo(done)) throw new IOException("could not save the update");
                } finally {
                    conn.disconnect();
                }
            } else if (progress != null) {
                progress.at(done.length(), done.length()); // already downloaded: straight to installing
            }
            selfBuild = build;
            selfAt = System.currentTimeMillis();
            try (InputStream in = new java.io.FileInputStream(done)) {
                return installFromStream(c, in);
            }
        }
    }

    private static int selfBuild;
    private static long selfAt;

    /** Installs an APK read from a stream (for example one picked with the system file picker). */
    static String installFromStream(Context c, InputStream in) throws IOException {
        return installFromStream(c, in, "install");
    }

    /** kind: what InstallReceiver is told; "held" for a file somebody opened on the phone. */
    static String installFromStream(Context c, InputStream in, String kind) throws IOException {
        return installFromStream(c, in, kind, -1, null, null);
    }

    /** session: told the number of the install, by which InstallReceiver names it too. */
    static String installFromStream(Context c, InputStream in, String kind, long size, java.util.function.IntConsumer told, Progress progress) throws IOException {
        openWindow(c);
        PackageInstaller pi = c.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params =
                new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        int id = pi.createSession(params);
        if (told != null) told.accept(id);
        PackageInstaller.Session session = pi.openSession(id);
        try {
            try (OutputStream out = session.openWrite("apk", 0, -1)) {
                byte[] buf = new byte[16384];
                long total = 0;
                int n;
                while ((n = in.read(buf)) > 0) {
                    total += n;
                    out.write(buf, 0, n);
                    if (progress != null) progress.at(total, size);
                }
                session.fsync(out);
            }
            session.commit(resultIntent(c, id, kind));
        } catch (IOException | RuntimeException e) {
            session.abandon();
            closeWindow(c);
            throw e;
        } finally {
            session.close();
        }
        return "install started";
    }

    /** Installs or updates an app that ships as a base APK plus split APKs in one atomic session --
     * the normal shape of a Play Store "app bundle" install (see PlayUpdates). Every file commits
     * together or not at all, same as a single-APK install. */
    static String installMultiple(Context c, java.util.List<File> apkFiles) throws IOException {
        openWindow(c);
        PackageInstaller pi = c.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params =
                new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        int id = pi.createSession(params);
        PackageInstaller.Session session = pi.openSession(id);
        try {
            for (File f : apkFiles) {
                try (OutputStream out = session.openWrite(f.getName(), 0, f.length()); InputStream in = new FileInputStream(f)) {
                    byte[] buf = new byte[16384];
                    int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                    session.fsync(out);
                }
            }
            session.commit(resultIntent(c, id, "install"));
        } catch (IOException | RuntimeException e) {
            session.abandon();
            closeWindow(c);
            throw e;
        } finally {
            session.close();
            for (File f : apkFiles) {
                //noinspection ResultOfMethodCallIgnored
                f.delete();
            }
        }
        return "install started";
    }

    static String uninstall(Context c, String packageName) throws Exception {
        PackageManager pm = c.getPackageManager();
        DevicePolicyManager dpm = Agent.dpm(c);
        try {
            ApplicationInfo ai = pm.getApplicationInfo(packageName, PackageManager.MATCH_UNINSTALLED_PACKAGES);
            boolean system = (ai.flags & ApplicationInfo.FLAG_SYSTEM) != 0 && (ai.flags & ApplicationInfo.FLAG_UPDATED_SYSTEM_APP) == 0;
            if (system) throw new Exception("that is a system app and cannot be uninstalled; use Block to hide it instead");
        } catch (PackageManager.NameNotFoundException e) {
            throw new Exception("that app is not on the phone");
        }
        // An app the agent had hidden has to be switched back on before Android will uninstall it.
        if (dpm.isApplicationHidden(Agent.admin(c), packageName)) {
            dpm.setApplicationHidden(Agent.admin(c), packageName, false);
            java.util.Set<String> hidden = Agent.getSet(c, "hidden");
            hidden.remove(packageName);
            Agent.putSet(c, "hidden", hidden);
        }
        openWindow(c, "uninstall");
        try {
            pm.getPackageInstaller().uninstall(packageName, resultIntent(c, packageName.hashCode(), "uninstall"));
        } catch (RuntimeException e) {
            closeWindow(c);
            throw e;
        }
        return "uninstall started";
    }

    private static android.content.IntentSender resultIntent(Context c, int requestCode, String kind) {
        Intent i = new Intent(c, InstallReceiver.class).setAction(ACTION).putExtra("kind", kind);
        PendingIntent pending = PendingIntent.getBroadcast(
                c, requestCode, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE);
        return pending.getIntentSender();
    }
}
