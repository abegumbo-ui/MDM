package com.familymdm.agent;

import android.app.ActivityManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.FeatureInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.content.res.Resources;
import android.hardware.display.DisplayManager;
import android.os.Build;
import android.telephony.TelephonyManager;
import android.util.DisplayMetrics;
import android.view.Display;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.Proxy;
import java.net.URL;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;

/**
 * Checks for and installs updates of the apps already on this phone, in the background, with no
 * Google account: Google Play (through {@link PlayAnon}, LockGuard's own anonymous Play client)
 * for most apps, and F-Droid for open-source apps that came from there or aren't on Play.
 *
 * Only ever updates apps that are already installed: Android itself refuses an update that isn't
 * signed by the same developer as the installed app, and nothing new becomes installable here.
 */
public final class PlayUpdates {
    private PlayUpdates() {}

    /** Always checked regardless of the apps grid's own allow/block state -- these usually aren't
     * in it at all (no launcher icon), but Waze/Maps/Android Auto quietly depend on them staying current. */
    public static final List<String> CANDIDATE_PACKAGES = Collections.unmodifiableList(Arrays.asList(
            "com.waze",
            "com.google.android.apps.maps",
            "com.google.android.projection.gearhead",
            "com.google.android.gms",
            "com.google.android.gsf",
            "com.android.vending"));

    public static final class UpdateInfo {
        private final String pkg, label;
        private final long installedVersion, availableVersion;
        final String source;
        /** Download size, 0 when unknown. */
        final long size;

        UpdateInfo(String pkg, String label, long installedVersion, long availableVersion, String source, long size) {
            this.size = size;
            this.pkg = pkg;
            this.label = label;
            this.installedVersion = installedVersion;
            this.availableVersion = availableVersion;
            this.source = source;
        }

        public String getPkg() { return pkg; }
        public String getLabel() { return label; }
        public long getInstalledVersion() { return installedVersion; }
        public long getAvailableVersion() { return availableVersion; }
        public long getSize() { return size; }
    }

    public interface Callback<T> {
        void onResult(T value, String error);
    }

    private static final String FDROID_INSTALLER = "org.fdroid.fdroid";
    private static final long SESSION_MS = 8L * 60 * 60 * 1000;

    // ----- public entry points (same shape the screens already use) -----

    public static void checkForUpdates(Context context, List<String> eligiblePackages, Callback<List<UpdateInfo>> callback) {
        Context c = context.getApplicationContext();
        new Thread(() -> {
            try {
                callback.onResult(check(c, eligiblePackages), null);
            } catch (Exception e) {
                callback.onResult(null, message(e));
            }
        }, "update-check").start();
    }

    /** How far one update has got (called from the update's own thread; see UpdateQueue). */
    interface Progress {
        /** Throws to stop the download (the user pressed X). */
        void downloaded(long done, long total) throws IOException;

        void installing();
    }

    // ----- checking -----

    private static List<UpdateInfo> check(Context c, List<String> eligible) throws Exception {
        PackageManager pm = c.getPackageManager();
        Map<String, Long> installed = new LinkedHashMap<>();
        List<String> fromFdroid = new ArrayList<>();
        for (String pkg : eligible) {
            if (pkg.equals(c.getPackageName())) continue;
            if (UpdateQueue.otherKey(c, pkg)) continue; // not from Google Play: its update can't install over it
            try {
                installed.put(pkg, versionOf(pm.getPackageInfo(pkg, 0)));
                if (FDROID_INSTALLER.equals(installerOf(pm, pkg))) fromFdroid.add(pkg);
            } catch (Exception ignored) {
                // not installed on this phone -- nothing to update
            }
        }
        List<UpdateInfo> out = new ArrayList<>();
        if (installed.isEmpty()) return out;

        List<String> forPlay = new ArrayList<>();
        for (String pkg : installed.keySet()) if (!fromFdroid.contains(pkg)) forPlay.add(pkg);
        Map<String, PlayAnon.AppInfo> onPlay = Collections.emptyMap();
        Exception playError = null;
        if (!forPlay.isEmpty()) {
            try {
                onPlay = withSession(c, (play, s) -> play.details(s, forPlay));
            } catch (Exception e) {
                playError = e;
            }
        }
        for (String pkg : forPlay) {
            PlayAnon.AppInfo a = onPlay.get(pkg);
            if (a == null) continue;
            if (a.versionCode > installed.get(pkg)) {
                out.add(new UpdateInfo(pkg, labelOf(pm, pkg, a.name), installed.get(pkg), a.versionCode, "play", a.size));
            }
        }
        // F-Droid: apps installed from it, plus anything Google Play didn't know.
        List<String> forFdroid = new ArrayList<>(fromFdroid);
        if (playError == null) for (String pkg : forPlay) if (!onPlay.containsKey(pkg)) forFdroid.add(pkg);
        for (String pkg : forFdroid) {
            try {
                long vc = fdroidVersion(pkg);
                if (vc > installed.get(pkg)) out.add(new UpdateInfo(pkg, labelOf(pm, pkg, null), installed.get(pkg), vc, "fdroid", 0));
            } catch (Exception ignored) {
                // not on F-Droid either
            }
        }
        if (playError != null && out.isEmpty()) throw playError;
        return out;
    }

    // ----- updating one app -----

    /** Downloads and installs one app's update; runs on the caller's thread (see UpdateQueue). */
    static String update(Context c, String pkg, Progress progress) throws Exception {
        PackageManager pm = c.getPackageManager();
        long mine;
        boolean fresh = false; // not on the phone yet: a new install (from the store, or sent from the dashboard)
        try {
            mine = versionOf(pm.getPackageInfo(pkg, android.content.pm.PackageManager.MATCH_UNINSTALLED_PACKAGES));
        } catch (PackageManager.NameNotFoundException e) {
            mine = -1;
            fresh = true;
        }
        final boolean isNew = fresh;
        boolean fdroidFirst = FDROID_INSTALLER.equals(installerOf(pm, pkg));
        File dir = new File(c.getCacheDir(), "app-update-" + pkg);
        deleteAll(dir);
        //noinspection ResultOfMethodCallIgnored
        dir.mkdirs();
        try {
            if (!fdroidFirst) {
                Map<String, PlayAnon.AppInfo> found = withSession(c, (play, s) -> play.details(s, Collections.singletonList(pkg)));
                PlayAnon.AppInfo app = found.get(pkg);
                if (app != null) {
                    if (app.versionCode <= mine) return labelOf(pm, pkg, app.name) + " is already up to date.";
                    PlayAnon.Delivery d = withSession(c, (play, s) -> play.delivery(s, app));
                    long total = 0;
                    for (PlayAnon.AppFile f : d.files) total += f.size;
                    needSpace(dir, total);
                    List<File> files = new ArrayList<>();
                    long before = 0;
                    final long all = total;
                    for (PlayAnon.AppFile f : d.files) {
                        final long base = before;
                        files.add(download(f.url, d.cookies, new File(dir, safeName(f.name)), f.size,
                                n -> progress.downloaded(base + n, all)));
                        before += f.size;
                    }
                    if (isNew && asksPlay(c, files)) Agent.addEvent(c, "app", app.name + " checks itself with the Play Store each time it opens. If it says \"Something went wrong\" or asks for the Play Store: open the Play Store for a while and let them install it from there.");
                    progress.installing();
                    Installer.installMultiple(c, files);
                    if (isNew) return "Installing " + app.name + ".";
                    return "Updating " + labelOf(pm, pkg, app.name) + " to " + (app.versionName.isEmpty() ? "build " + app.versionCode : app.versionName) + ".";
                }
            }
            long vc = fdroidVersion(pkg);
            if (vc <= mine) return labelOf(pm, pkg, null) + " is already up to date.";
            needSpace(dir, 0);
            File apk = download("https://f-droid.org/repo/" + pkg + "_" + vc + ".apk", Collections.emptyMap(),
                    new File(dir, "base.apk"), -1, null);
            progress.installing();
            Installer.installMultiple(c, Collections.singletonList(apk));
            return "Updating " + labelOf(pm, pkg, null) + " from F-Droid (build " + vc + ").";
        } finally {
            deleteAll(dir);
        }
    }

    /** Does this app ask the Play Store for a licence whenever it opens (Google's own protection)? Then it may only work when the Play Store itself installed it. */
    private static boolean asksPlay(Context c, List<File> files) {
        for (File f : files) {
            try {
                PackageInfo pi = c.getPackageManager().getPackageArchiveInfo(f.getPath(), PackageManager.GET_ACTIVITIES);
                if (pi == null || pi.activities == null) continue;
                for (android.content.pm.ActivityInfo a : pi.activities) if ("com.pairip.licensecheck.LicenseActivity".equals(a.name)) return true;
            } catch (Exception ignored) {
            }
        }
        return false;
    }

    /** Store details (name, icon, category, age rating, ...) for the store screen. */
    static Map<String, PlayAnon.StoreApp> storeDetails(Context c, List<String> pkgs) throws IOException {
        return withSession(c, (play, s) -> play.storeDetails(s, pkgs));
    }

    // ----- Google Play session (anonymous; kept 8 hours, renewed once if Google turns it down) -----

    private interface PlayCall<T> {
        T run(PlayAnon play, PlayAnon.Session s) throws IOException;
    }

    private static synchronized <T> T withSession(Context c, PlayCall<T> call) throws IOException {
        PlayAnon play = new PlayAnon(device(c), locale());
        SharedPreferences p = Agent.prefs(c);
        PlayAnon.Session s = null;
        long at = p.getLong("playAnonAt", 0);
        String gsf = p.getString("playAnonGsf", null);
        String cfg = p.getString("playAnonCfg", null);
        if (gsf != null && cfg != null && System.currentTimeMillis() - at < SESSION_MS) {
            s = new PlayAnon.Session(gsf, cfg, p.getString("playAnonCk", ""));
        }
        if (s != null) {
            try {
                return call.run(play, s);
            } catch (PlayAnon.PlayError e) {
                if (e.status == 429) {
                    // Google wants a short pause: wait once, then try the same request again.
                    try {
                        Thread.sleep(30_000);
                    } catch (InterruptedException ie) {
                        throw e;
                    }
                    return call.run(play, s);
                }
                if (e.status != 400 && e.status != 401 && e.status != 403) throw e;
                // the saved registration went stale -- register again below
            }
        }
        s = play.register();
        p.edit().putString("playAnonGsf", s.gsfId).putString("playAnonCfg", s.deviceConfigToken)
                .putString("playAnonCk", s.checkinToken).putLong("playAnonAt", System.currentTimeMillis()).apply();
        return call.run(play, s);
    }

    private static Locale locale() {
        Locale l = Locale.getDefault();
        return l.getCountry().isEmpty() ? Locale.US : l;
    }

    /** This phone's real description, the same things the Play Store app itself reports. */
    private static PlayAnon.Device device(Context c) {
        PlayAnon.Device d = new PlayAnon.Device();
        d.fingerprint = nz(Build.FINGERPRINT);
        d.hardware = nz(Build.HARDWARE);
        d.brand = nz(Build.BRAND);
        d.radio = nz(Build.getRadioVersion());
        d.bootloader = nz(Build.BOOTLOADER);
        d.device = nz(Build.DEVICE);
        d.model = nz(Build.MODEL);
        d.manufacturer = nz(Build.MANUFACTURER);
        d.product = nz(Build.PRODUCT);
        d.buildId = nz(Build.ID);
        d.release = nz(Build.VERSION.RELEASE);
        d.sdk = Build.VERSION.SDK_INT;
        PackageManager pm = c.getPackageManager();
        try {
            d.gsfVersion = (int) versionOf(pm.getPackageInfo("com.google.android.gms", 0));
        } catch (Exception ignored) {
        }
        try {
            PackageInfo v = pm.getPackageInfo("com.android.vending", 0);
            d.vendingVersion = (int) versionOf(v);
            if (v.versionName != null && !v.versionName.isEmpty()) d.vendingVersionString = v.versionName;
        } catch (Exception ignored) {
        }
        try {
            TelephonyManager tm = (TelephonyManager) c.getSystemService(Context.TELEPHONY_SERVICE);
            if (tm != null) {
                if (!nz(tm.getNetworkOperator()).isEmpty()) d.cellOperator = tm.getNetworkOperator();
                if (!nz(tm.getSimOperator()).isEmpty()) d.simOperator = tm.getSimOperator();
            }
        } catch (Exception ignored) {
        }
        d.timeZone = TimeZone.getDefault().getID();
        Configuration cfg = c.getResources().getConfiguration();
        d.touchScreen = cfg.touchscreen;
        d.keyboard = cfg.keyboard;
        d.navigation = cfg.navigation;
        d.screenLayout = cfg.screenLayout & Configuration.SCREENLAYOUT_SIZE_MASK;
        d.hasHardKeyboard = cfg.keyboard == Configuration.KEYBOARD_QWERTY || cfg.keyboard == Configuration.KEYBOARD_12KEY;
        d.hasFiveWayNavigation = cfg.navigation == Configuration.NAVIGATION_DPAD;
        try {
            DisplayManager dm = (DisplayManager) c.getSystemService(Context.DISPLAY_SERVICE);
            Display display = dm.getDisplay(Display.DEFAULT_DISPLAY);
            DisplayMetrics m = new DisplayMetrics();
            display.getRealMetrics(m);
            d.width = Math.min(m.widthPixels, m.heightPixels);
            d.height = Math.max(m.widthPixels, m.heightPixels);
            d.density = m.densityDpi;
        } catch (Exception ignored) {
        }
        ActivityManager am = (ActivityManager) c.getSystemService(Context.ACTIVITY_SERVICE);
        if (am != null) {
            try {
                d.glEsVersion = am.getDeviceConfigurationInfo().reqGlEsVersion;
            } catch (Exception ignored) {
            }
            ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
            am.getMemoryInfo(mi);
            if (mi.totalMem > 0) d.totalMemory = mi.totalMem;
            d.lowRam = am.isLowRamDevice();
        }
        d.cores = Runtime.getRuntime().availableProcessors();
        d.abis = new ArrayList<>(Arrays.asList(Build.SUPPORTED_ABIS));
        String[] libs = pm.getSystemSharedLibraryNames();
        if (libs != null) d.sharedLibraries = new ArrayList<>(Arrays.asList(libs));
        FeatureInfo[] features = pm.getSystemAvailableFeatures();
        if (features != null) for (FeatureInfo f : features) if (f.name != null) d.features.add(f.name);
        for (String l : Resources.getSystem().getAssets().getLocales()) {
            if (l != null && !l.isEmpty()) d.locales.add(l.replace('-', '_'));
        }
        return d;
    }

    // ----- F-Droid -----

    /** The version F-Droid recommends for a package (throws if F-Droid doesn't have it). */
    private static long fdroidVersion(String pkg) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL("https://f-droid.org/api/v1/packages/" + pkg).openConnection(Proxy.NO_PROXY);
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(20000);
        try {
            if (conn.getResponseCode() != 200) throw new Exception("not on F-Droid");
            JSONObject o = new JSONObject(readText(conn.getInputStream()));
            long vc = o.optLong("suggestedVersionCode", 0);
            if (vc <= 0) {
                JSONArray arr = o.optJSONArray("packages");
                if (arr != null && arr.length() > 0) vc = arr.getJSONObject(0).optLong("versionCode", 0);
            }
            if (vc <= 0) throw new Exception("F-Droid has no version of it");
            return vc;
        } finally {
            conn.disconnect();
        }
    }

    // ----- small helpers -----

    private interface Bytes {
        void soFar(long n) throws IOException;
    }

    /** The server said no (HTTP 4xx or 5xx), or the person pressed Cancel: nothing to try again. */
    private static final class Final extends IOException {
        Final(String m) {
            super(m);
        }
    }

    /**
     * Downloads a file. When the connection breaks off (Wi-Fi to mobile data, a lift, a tunnel) it waits a moment and carries on where it stopped, as
     * long as there is some progress; five times in a row without any and it gives up.
     */
    private static File download(String url, Map<String, String> cookies, File out, long expected, Bytes onBytes) throws IOException {
        long have = 0;
        for (int stuck = 0; ; ) {
            final long from = have;
            try {
                have = piece(url, cookies, out, have, expected, onBytes);
                if (expected <= 0 || have == expected) return out;
                throw new IOException("the download of " + out.getName() + " was cut off");
            } catch (Final e) {
                throw new IOException(e.getMessage());
            } catch (IOException e) {
                have = out.exists() ? out.length() : 0;
                stuck = have > from ? 0 : stuck + 1;
                if (stuck >= 5 || (expected > 0 && have > expected)) throw e; // more than there should be: another file than the one asked for
                try {
                    Thread.sleep(1500L * (stuck + 1));
                } catch (InterruptedException ie) {
                    throw e;
                }
            }
        }
    }

    /** The rest of the file from here on; returns how much of it there is now. */
    private static long piece(String url, Map<String, String> cookies, File out, long have, long expected, Bytes onBytes) throws IOException {
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection(Proxy.NO_PROXY);
        conn.setConnectTimeout(20000);
        conn.setReadTimeout(60000);
        if (have > 0) conn.setRequestProperty("Range", "bytes=" + have + "-");
        if (!cookies.isEmpty()) {
            StringBuilder sb = new StringBuilder();
            for (Map.Entry<String, String> e : cookies.entrySet()) {
                if (sb.length() > 0) sb.append("; ");
                sb.append(e.getKey()).append('=').append(e.getValue());
            }
            conn.setRequestProperty("Cookie", sb.toString());
        }
        try {
            int code = conn.getResponseCode();
            if (code >= 400) throw new Final("download failed for " + out.getName() + " (HTTP " + code + ")");
            boolean rest = code == 206;
            long n = rest ? have : 0; // 200: the whole file again
            try (InputStream in = conn.getInputStream(); OutputStream o = new FileOutputStream(out, rest)) {
                byte[] buf = new byte[65536];
                int r;
                while ((r = in.read(buf)) != -1) {
                    o.write(buf, 0, r);
                    n += r;
                    if (onBytes == null) continue;
                    try {
                        onBytes.soFar(n);
                    } catch (IOException stop) {
                        throw new Final(stop.getMessage());
                    }
                }
            }
            return n;
        } finally {
            conn.disconnect();
        }
    }

    /** Refuses to start when the phone is too full, instead of filling it up halfway through. */
    private static void needSpace(File dir, long bytes) throws Exception {
        long free = dir.getUsableSpace();
        long need = Math.max(bytes * 2, 50L * 1024 * 1024) + 200L * 1024 * 1024;
        if (free < need) {
            throw new Exception("there isn't enough free space on the phone (needs about "
                    + (need / (1024 * 1024)) + " MB, has " + (free / (1024 * 1024)) + " MB)");
        }
    }

    private static String readText(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (InputStream is = in) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = is.read(buf)) != -1) out.write(buf, 0, n);
        }
        return out.toString("UTF-8");
    }

    private static long versionOf(PackageInfo info) {
        return Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode;
    }

    @SuppressWarnings("deprecation")
    private static String installerOf(PackageManager pm, String pkg) {
        try {
            return pm.getInstallerPackageName(pkg);
        } catch (Exception e) {
            return null;
        }
    }

    private static String labelOf(PackageManager pm, String pkg, String fallback) {
        try {
            CharSequence l = pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0));
            if (l != null && l.length() > 0) return l.toString();
        } catch (Exception ignored) {
        }
        return fallback == null || fallback.isEmpty() ? pkg : fallback;
    }

    private static String safeName(String name) {
        String s = name.replaceAll("[^A-Za-z0-9._-]", "_");
        return s.isEmpty() ? "part.apk" : s;
    }

    private static void deleteAll(File f) {
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) deleteAll(k);
        //noinspection ResultOfMethodCallIgnored
        f.delete();
    }

    private static String nz(String s) {
        return s == null ? "" : s;
    }

    static String message(Exception e) {
        if (e instanceof java.net.UnknownHostException || e instanceof java.net.SocketTimeoutException
                || e instanceof java.net.ConnectException) {
            return "no internet connection to Google Play right now";
        }
        return e.getMessage() == null ? e.toString() : e.getMessage();
    }
}
