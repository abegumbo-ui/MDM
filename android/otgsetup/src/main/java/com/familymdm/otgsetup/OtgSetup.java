package com.familymdm.otgsetup;

import android.content.Context;
import android.content.SharedPreferences;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Makes the Family MDM app the manager of another phone, over a USB cable, from this phone. The same steps as the
 * Windows program (FamilyMdmSetup.exe): look at the phone, install the app, switch off the account services of the
 * accounts that exist for a moment (Android refuses to hand over management while accounts exist), make the app the
 * device owner, and switch the account services back on. What was switched off is written down BEFORE it is touched and put
 * back in every case; "Put things back" does it again by hand.
 *
 * It talks to the phone through a Link: the ADB protocol over this phone's USB host port (UsbLink), or wireless debugging
 * over Wi-Fi (WifiLink), to another phone or to this very phone. The steps are the same either way.
 */
final class OtgSetup {
    interface Log {
        void line(String s);
    }

    static final String PACKAGE = "com.familymdm.agent";
    static final String ADMIN = PACKAGE + "/.AdminReceiver";
    // The test-only build. Android lets a test-only app become device owner even when the phone still has accounts
    // ("Non test-only owner can't be installed with existing accounts"), so nothing has to be switched off or removed.
    // Installed with "-t". Once it is the owner it updates itself to the normal, every-feature build.
    private static final String APK_URL = "https://github.com/abegumbo-ui/MDM/releases/download/latest/mdm-agent-enroll-test.apk";
    private static final String VERSION_URL = "https://github.com/abegumbo-ui/MDM/releases/download/latest/version.json";

    private final Context ctx;
    private final Log log;
    private volatile Link link;

    OtgSetup(Context ctx, Log log) {
        this.ctx = ctx.getApplicationContext();
        this.log = log;
    }

    private SharedPreferences prefs() {
        return ctx.getSharedPreferences("otgsetup", Context.MODE_PRIVATE);
    }

    // ---------------- the connection ----------------

    /** The cable was pulled or the person pressed Cancel: ends whatever is waiting on the other phone. */
    void abort() {
        disconnect();
    }

    private void disconnect() {
        Link l = link;
        link = null;
        if (l != null) l.close();
    }

    /** Runs a shell command on the other phone and returns what it printed. */
    private String shell(String cmd) throws Exception {
        Link l = link;
        if (l == null) throw new IOException("Stopped.");
        return l.shell(cmd);
    }


    // ---------------- what was switched off ----------------
    private List<String> readState(String key) {
        List<String> out = new ArrayList<>();
        String s = prefs().getString("off:" + key, "");
        if (!s.isEmpty()) for (String p : s.split(",")) if (p.matches("[A-Za-z0-9_.]+")) out.add(p);
        return out;
    }

    private void writeState(String key, List<String> pkgs) {
        SharedPreferences.Editor e = prefs().edit();
        if (pkgs.isEmpty()) e.remove("off:" + key);
        else e.putString("off:" + key, String.join(",", pkgs));
        e.commit();
    }

    // ---------------- phones set up before (for reconnecting without pairing again) ----------------

    /** Set for another phone reached over Wi-Fi: it is remembered, so it can be connected to again without pairing. */
    boolean remember;

    private static final String SAMSUNG = "com.osp.app.signin";

    /**
     * A Samsung account stops the hand-over even for the test-only build (seen on a Galaxy Tab S9 FE, Android 16); Google and other
     * accounts do not. Only the person can remove it, so the accounts screen is opened there and this waits (up to 10 minutes).
     */
    private boolean waitForSamsungAccountGone() throws Exception {
        log.line("That phone has a Samsung account, and Android will not hand it over while it does. On that phone: Settings > Accounts and backup > Manage accounts > Samsung account > Remove. You sign back in at the end. Waiting...");
        shell("am start -a android.settings.SYNC_SETTINGS");
        long end = System.currentTimeMillis() + 10 * 60_000L;
        while (System.currentTimeMillis() < end) {
            Thread.sleep(4000);
            String dump = shell("dumpsys account");
            // An empty or cut-off answer is not proof that it is gone.
            if (Parse.accountCount(dump) >= 0 && !Parse.accountTypes(dump).contains(SAMSUNG)) {
                log.line("OK  The Samsung account is off that phone.");
                return true;
            }
        }
        log.line("PROBLEM: the Samsung account is still on that phone, so nothing was installed. Remove it there and run this again.");
        return false;
    }

    /** True when that phone now has this app as its manager. An answer can get lost on the way, so the phone itself is asked too. */
    private boolean setOwner() throws Exception {
        String r = shell("dpm set-device-owner " + ADMIN).trim();
        if (r.toLowerCase().contains("success") || Parse.deviceOwner(shell("dumpsys device_policy")).equals(PACKAGE)) return true;
        ownerAnswer = r;
        log.line("The phone said: " + (r.isEmpty() ? "(nothing)" : r));
        return false;
    }

    private String ownerAnswer = "";
    /** Set by makeOwner() when it asked the person to remove the Samsung account and they did. */
    boolean samsungAccountRemoved;

    /**
     * The same technique the other company uses: push a small helper that calls the hidden
     * forceUpdateUserSetupComplete(0) on IDevicePolicyManager via app_process, set
     * user_setup_complete=0, run dpm set-device-owner, then restore user_setup_complete=1.
     * Requires Android 12+ (API 31).
     */
    private boolean setOwnerViaSetupTrick(int sdk) throws Exception {
        if (sdk < 31) return false;
        String setupBefore = shell("settings get secure user_setup_complete").trim();
        if (!"1".equals(setupBefore)) return false; // phone not set up yet or already in a weird state
        try {
            // Push the helper DEX that calls forceUpdateUserSetupComplete via reflection.
            // The helper is a raw classes.dex bundled as an asset in the setup app, copied to the target
            // phone's /data/local/tmp and executed with app_process (which runs as shell uid 2000 and has
            // access to hidden system APIs).
            pushOwnerHelper();
            String probe = shell("CLASSPATH=/data/local/tmp/owner-helper.dex app_process /system/bin com.familymdm.otgsetup.OwnerHelper probe").trim();
            if (!probe.contains("OWNER_SETUP_SUPPORTED")) {
                log.line("Setup helper not supported on this phone (" + probe + ").");
                return false;
            }
            // Prepare: forceUpdateUserSetupComplete(0) to make DPM re-read the setup flag
            shell("CLASSPATH=/data/local/tmp/owner-helper.dex app_process /system/bin com.familymdm.otgsetup.OwnerHelper prepare");
            // Set the flag
            shell("settings put secure user_setup_complete 0");
            Thread.sleep(500);
            // Refresh the DPM cache after changing the flag
            shell("CLASSPATH=/data/local/tmp/owner-helper.dex app_process /system/bin com.familymdm.otgsetup.OwnerHelper refresh");
            // Recalculate account compatibility
            shell("CLASSPATH=/data/local/tmp/owner-helper.dex app_process /system/bin com.familymdm.otgsetup.OwnerHelper compatibility");
            if (setOwner()) return true;
        } finally {
            // Always restore setup complete flag
            shell("settings put secure user_setup_complete 1");
            try {
                String check = shell("settings get secure user_setup_complete").trim();
                if (!"1".equals(check)) shell("settings put secure user_setup_complete 1");
            } catch (Exception ignored) {}
            // Clean up helper
            try { shell("rm /data/local/tmp/owner-helper.dex"); } catch (Exception ignored) {}
        }
        return false;
    }

    private void pushOwnerHelper() throws Exception {
        // Read the helper DEX from assets, base64-encode it, and write it to the target phone
        // in chunks via shell (the Link interface only has shell and install, no raw file push).
        ByteArrayOutputStream raw = new ByteArrayOutputStream();
        try (InputStream in = ctx.getAssets().open("owner-helper.dex")) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) raw.write(buf, 0, n);
        }
        String b64 = android.util.Base64.encodeToString(raw.toByteArray(), android.util.Base64.NO_WRAP);
        // Write in chunks to avoid shell line length limits
        shell("rm -f /data/local/tmp/owner-helper.dex /data/local/tmp/owner-helper.b64");
        int chunkSize = 4096;
        for (int i = 0; i < b64.length(); i += chunkSize) {
            String chunk = b64.substring(i, Math.min(i + chunkSize, b64.length()));
            String op = i == 0 ? ">" : ">>";
            shell("echo -n '" + chunk + "' " + op + " /data/local/tmp/owner-helper.b64");
        }
        shell("base64 -d /data/local/tmp/owner-helper.b64 > /data/local/tmp/owner-helper.dex");
        shell("rm /data/local/tmp/owner-helper.b64");
    }

    private boolean makeOwner(int sdk, String key) throws Exception {
        log.line("Making Family MDM the manager of that phone...");

        // 1. Direct attempt
        if (setOwner()) return true;
        if (ownerAnswer.toLowerCase().contains("already an admin")) {
            log.line("An earlier try left the app half registered. Clearing that and trying again...");
            shell("am start -n " + PACKAGE + "/.MainActivity --ez dropAdmin true");
            Thread.sleep(4000);
            if (setOwner()) return true;
        }

        // 2. The setup helper (user_setup_complete method, Android 12+)
        log.line("Trying the setup helper...");
        if (setOwnerViaSetupTrick(sdk)) return true;

        if (!ownerAnswer.toLowerCase().contains("account")) {
            log.line("PROBLEM: that phone would not make Family MDM its manager. What it answered is in the details.");
            return false;
        }

        // 3. Samsung account: can't be disabled from a computer, ask the person to remove it
        String dump = shell("dumpsys account");
        if (Parse.accountTypes(dump).contains(SAMSUNG)) {
            if (!waitForSamsungAccountGone()) return false;
            samsungAccountRemoved = true;
            dump = shell("dumpsys account"); // re-read after Samsung is gone
            if (setOwner()) return true;
        }

        // 4. Disable account services (Google etc.), try again, re-enable them
        int accountCount = Parse.accountCount(dump);
        if (accountCount <= 0) {
            log.line("PROBLEM: that phone will not hand over management. No accounts were found to disable.");
            return false;
        }
        Map<String, String> authMap = Parse.authenticators(dump);
        List<String> toSwitchOff = new ArrayList<>();
        List<String> alreadyOff = Parse.packages(shell("pm list packages -d --user 0"));
        for (String type : Parse.accountTypes(dump)) {
            String pkg = authMap.get(type);
            if (pkg != null && !pkg.equals(PACKAGE) && !toSwitchOff.contains(pkg) && !alreadyOff.contains(pkg))
                toSwitchOff.add(pkg);
        }
        if (toSwitchOff.isEmpty()) {
            // Couldn't figure out which services to switch off — take all authenticators
            for (String pkg : authMap.values())
                if (!pkg.equals(PACKAGE) && !toSwitchOff.contains(pkg) && !alreadyOff.contains(pkg))
                    toSwitchOff.add(pkg);
        }
        if (toSwitchOff.isEmpty()) {
            log.line("PROBLEM: that phone will not hand over management because of accounts, but no account services were found to switch off.");
            return false;
        }

        writeState(key, toSwitchOff); // written BEFORE anything is touched
        log.line("Switching off account services for a moment (" + toSwitchOff.size() + ")...");
        List<String> refused = new ArrayList<>();
        for (String pkg : toSwitchOff) {
            String answer = shell("pm disable-user --user 0 " + pkg);
            if (!answer.toLowerCase().contains("disabled-user")) refused.add(pkg);
        }
        if (!refused.isEmpty()) {
            log.line("PROBLEM: Android would not let this switch off: " + String.join(", ", refused)
                    + ". Remove the matching accounts on the phone (Settings > Accounts), run this again, and add them back afterwards.");
            putBack(key);
            return false;
        }
        // Try again now that account services are off
        if (setOwner()) {
            log.line("OK  Family MDM is now the manager of that phone.");
            putBack(key);
            return true;
        }
        putBack(key);
        log.line("PROBLEM: that phone still would not hand over management even after switching off account services.");
        return false;
    }

    /** Connects to each phone on the Wi-Fi that was paired before, only to read its name, and remembers it. Changes nothing there. */
    static int findPaired(Context c, java.util.function.BooleanSupplier stop, Log log) throws Exception {
        java.util.Set<String> tried = new java.util.HashSet<>();
        int found = 0;
        log.line("Looking for phones you paired before...");
        long end = System.currentTimeMillis() + 15_000L;
        while (System.currentTimeMillis() < end && !stop.getAsBoolean()) {
            for (WifiLink.Found f : WifiLink.discover(c, WifiLink.CONNECT, WifiLink.Want.otherPhone(null), 5, stop)) {
                if (!tried.add(f.host + ":" + f.port)) continue;
                try {
                    WifiLink l = WifiLink.connect(c, f.host, f.port);
                    try {
                        OtgSetup s = new OtgSetup(c, log);
                        String model = l.shell("getprop ro.product.model").trim();
                        s.rememberDevice(l.shell("getprop ro.serialno").trim(), model);
                        log.line("OK  Found " + model + ".");
                        found++;
                    } finally {
                        l.close();
                    }
                } catch (Exception notPaired) {
                    // another device on the Wi-Fi that this app was never paired with
                }
            }
            Thread.sleep(500);
        }
        if (found == 0) log.line("PROBLEM: no phone you paired before was found. On that phone, turn on Wireless debugging and use the same Wi-Fi. Otherwise use the QR code.");
        return found;
    }

    /** Remembers a phone that was set up (newest first, at most eight), so it can be reconnected to later. */
    private void rememberDevice(String serial, String model) {
        if (serial == null || serial.isEmpty() || !serial.matches("[A-Za-z0-9_.\\-]+")) return;
        String name = (model == null || model.isEmpty() ? serial : model.replace("\t", " ").replace("\n", " "));
        List<String> lines = new ArrayList<>();
        lines.add(serial + "\t" + name);
        for (String[] d : knownDevices(ctx)) if (!d[0].equals(serial) && lines.size() < 8) lines.add(d[0] + "\t" + d[1]);
        prefs().edit().putString("known", String.join("\n", lines)).commit();
    }

    /** The phones set up before: each entry is {serial, friendly name}, newest first. */
    static List<String[]> knownDevices(Context c) {
        List<String[]> out = new ArrayList<>();
        String s = c.getSharedPreferences("otgsetup", Context.MODE_PRIVATE).getString("known", "");
        if (!s.isEmpty()) for (String line : s.split("\n")) {
            int tab = line.indexOf('\t');
            if (tab > 0) out.add(new String[]{line.substring(0, tab), line.substring(tab + 1)});
        }
        return out;
    }

    /** Forgets a remembered phone. */
    static void forgetDevice(Context c, String serial) {
        List<String> lines = new ArrayList<>();
        for (String[] d : knownDevices(c)) if (!d[0].equals(serial)) lines.add(d[0] + "\t" + d[1]);
        SharedPreferences p = c.getSharedPreferences("otgsetup", Context.MODE_PRIVATE);
        if (lines.isEmpty()) p.edit().remove("known").commit();
        else p.edit().putString("known", String.join("\n", lines)).commit();
    }

    /** Switches back on what was switched off on that phone. True when nothing is left off. */
    private boolean putBack(String key) throws Exception {
        List<String> pkgs = readState(key);
        if (pkgs.isEmpty()) return true;
        log.line("Putting the other phone's account services back on (" + pkgs.size() + ")...");
        for (String p : pkgs) {
            shell("pm enable --user 0 " + p);
            shell("pm enable " + p);
        }
        List<String> stillOff = Parse.packages(shell("pm list packages -d --user 0"));
        List<String> left = new ArrayList<>();
        for (String p : pkgs) if (stillOff.contains(p)) left.add(p);
        writeState(key, left);
        if (left.isEmpty()) {
            log.line("OK  Everything is back on.");
            return true;
        }
        log.line("PROBLEM: still switched off: " + String.join(", ", left) + ". Connect the phone again and press 'Put things back'.");
        return false;
    }

    /** "Put things back" by hand. */
    boolean restore(Link.Opener opener) {
        try {
            link = opener.open(log);
            String key = link.key();
            if (readState(key).isEmpty()) {
                log.line("OK  Nothing is switched off on that phone.");
                return true;
            }
            prefs().edit().remove("retry:" + key).commit();
            return putBack(key);
        } catch (Exception e) {
            log.line("PROBLEM: " + e.getMessage());
            return false;
        } finally {
            disconnect();
        }
    }
    // ---------------- the app file ----------------

    private File getApk() throws Exception {
        log.line("Downloading the newest Family MDM app...");
        File apk = new File(ctx.getCacheDir(), "mdm-agent-enroll-test.apk");
        download(APK_URL, apk);
        String want = null;
        try {
            File vf = new File(ctx.getCacheDir(), "version.json");
            download(VERSION_URL, vf);
            ByteArrayOutputStream text = new ByteArrayOutputStream();
            try (InputStream in = new FileInputStream(vf)) {
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0) text.write(buf, 0, n);
            }
            Matcher m = Pattern.compile("\"enrollTestSha256\"\\s*:\\s*\"([^\"]+)\"").matcher(text.toString("UTF-8"));
            if (m.find()) want = m.group(1);
        } catch (IOException ignored) {
        }
        if (want != null) {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            try (InputStream in = new FileInputStream(apk)) {
                byte[] buf = new byte[65536];
                int n;
                while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
            }
            if (!Parse.checksumMatches(md.digest(), want)) {
                apk.delete();
                throw new IOException("The downloaded app does not match its published checksum. Nothing was installed.");
            }
            log.line("OK  The app matches its published checksum.");
        }
        return apk;
    }

    private static void download(String url, File to) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(20000);
        c.setReadTimeout(60000);
        c.setInstanceFollowRedirects(true);
        if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode() + " for " + url);
        try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(to)) {
            byte[] buf = new byte[65536];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        } finally {
            c.disconnect();
        }
    }

    /** Installs the app on the other phone by streaming the file (Android 7 and newer). */
    private String install(File apk) throws Exception {
        return link.install(apk);
    }

    /** The newest build number from version.json, or -1 if it cannot be read. */
    private int latestBuild() {
        try {
            File vf = new File(ctx.getCacheDir(), "version.json");
            download(VERSION_URL, vf);
            ByteArrayOutputStream text = new ByteArrayOutputStream();
            try (InputStream in = new FileInputStream(vf)) {
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0) text.write(buf, 0, n);
            }
            Matcher m = Pattern.compile("\"versionCode\"\\s*:\\s*(\\d+)").matcher(text.toString("UTF-8"));
            if (m.find()) return Integer.parseInt(m.group(1));
        } catch (Exception ignored) {
        }
        return -1;
    }

    /** The build number from a "dumpsys package" block's versionName (0.3.1830 -> 1830), or -1. */
    private static int buildOf(String dumpsysPackage) {
        Matcher m = Pattern.compile("versionName=\\d+\\.\\d+\\.(\\d+)").matcher(dumpsysPackage);
        return m.find() ? Integer.parseInt(m.group(1)) : -1;
    }
    // ---------------- the whole thing ----------------

    /** Tries to remove a previous device owner that left its state behind (the app is gone or broken). */
    private boolean clearPreviousOwner(String owner, int sdk) throws Exception {
        // Check if the old owner's app is still installed
        String installed = shell("pm list packages " + owner).trim();
        if (installed.contains(owner)) {
            // The old app is still there. Try to remove it as device owner via dpm.
            log.line("The old manager '" + owner + "' is still installed. Trying to remove it...");
            String r = shell("dpm remove-active-admin " + owner + "/.AdminReceiver 2>&1; dpm remove-active-admin " + owner + "/.DeviceAdminReceiver 2>&1").trim();
            log.line("  " + (r.isEmpty() ? "(no output)" : r));
        }
        if (sdk >= 31) return true; // makeOwner's setup helper can override a stale owner
        // On older Android, check if the owner is actually gone now
        String check = Parse.deviceOwner(shell("dumpsys device_policy"));
        if (check.isEmpty() || check.equals(PACKAGE)) return true;
        return false;
    }

    boolean run(Link.Opener opener, String code, String server, boolean dryRun) {
        String key = null;
        log.line("---- Family MDM phone setup " + (dryRun ? "(only checking, nothing will be changed)" : "") + " ----");
        boolean connected = false;
        try {
            link = opener.open(log);
            key = link.key();
            connected = true;
            String model = shell("getprop ro.product.model").trim(), release = shell("getprop ro.build.version.release").trim();
            String serial = shell("getprop ro.serialno").trim();
            int sdk = 0;
            try {
                sdk = Integer.parseInt(shell("getprop ro.build.version.sdk").trim());
            } catch (NumberFormatException ignored) {
            }
            log.line("OK  Phone found: " + model + ", Android " + release);
            if (remember) rememberDevice(serial, model); // also when the setup stops halfway: then it is needed most

            boolean retry = prefs().getBoolean("retry:" + key, false);
            if (!dryRun && !retry && !readState(key).isEmpty()) putBack(key); // from an earlier run

            String owner = Parse.deviceOwner(shell("dumpsys device_policy"));
            boolean ownerIsUs = owner.equals(PACKAGE);
            if (!owner.isEmpty() && !ownerIsUs && dryRun) {
                log.line("PROBLEM: '" + owner + "' manages that phone now. Only one app can, so it has to be removed first. Nothing was changed.");
                return false;
            }
            if (!owner.isEmpty() && !ownerIsUs) {
                log.line("That phone was managed by '" + owner + "'. Trying to take over...");
                if (!clearPreviousOwner(owner, sdk)) {
                    log.line("PROBLEM: could not remove the previous manager '" + owner + "'. Factory reset the phone and try again.");
                    return false;
                }
                // Re-check after clearing
                owner = Parse.deviceOwner(shell("dumpsys device_policy"));
                ownerIsUs = owner.equals(PACKAGE);
                if (!owner.isEmpty() && !ownerIsUs && sdk < 31) {
                    log.line("PROBLEM: '" + owner + "' is still the manager and this phone is below Android 12. Factory reset or remove '" + owner + "' first.");
                    return false;
                }
            }
            if (ownerIsUs) log.line("OK  Family MDM already manages that phone.");
            if (!ownerIsUs) {
                int users = Parse.userCount(shell("pm list users"));
                if (users > 1) {
                    log.line("PROBLEM: that phone has " + users + " users (a guest, a second user or a work profile). Android only allows management with a single user. Remove the extra users, then run this again. Nothing was changed.");
                    return false;
                }
                log.line("OK  That phone has a single user.");
            }

            samsungAccountRemoved = false;

            if (dryRun) {
                boolean samsung = !ownerIsUs && Parse.accountTypes(shell("dumpsys account")).contains(SAMSUNG);
                if (samsung) log.line("NOTE: that phone has a Samsung account. The setup will try to work around it; if that fails, it asks to remove it temporarily.");
                log.line("Only checking: the app would be installed" + (ownerIsUs ? " (already there)" : "") + ", " + (ownerIsUs ? "" : "made the manager, ") + "and started.");
                log.line("Nothing was changed on that phone.");
                return true;
            }

            if (!retry) {
                // Android only lets a *test-only* app become device owner while the phone still has accounts. So the app
                // on that phone has to be the test-only build. If it already has the newest test-only copy there is nothing
                // to download; otherwise any old copy is removed first and the test-only build is installed fresh
                // (reinstalling the test-only build over an ordinary copy does not turn the test-only flag on).
                // A phone LockGuard already manages has the full app, which keeps itself up to date.
                boolean needInstall = !ownerIsUs;
                if (!ownerIsUs) {
                    String info = shell("dumpsys package " + PACKAGE);
                    boolean installed = info.contains("versionName=");
                    boolean testOnly = info.contains("TEST_ONLY");
                    int have = buildOf(info);
                    int want = latestBuild();
                    if (installed && testOnly && have > 0 && have == want) {
                        log.line("OK  That phone already has the newest app (build " + have + ") - no download needed.");
                        needInstall = false;
                    } else if (installed) {
                        log.line("Removing an old copy of the app first...");
                        shell("pm uninstall " + PACKAGE);
                    }
                }
                if (needInstall) {
                    File apk = getApk();
                    log.line("Installing the app on that phone (" + (apk.length() / 1024 / 1024) + " MB, over " + link.how() + ")...");
                    String res = install(apk);
                    if (!res.toLowerCase().contains("success")) {
                        log.line("PROBLEM: that phone refused the app: " + res.trim());
                        if (res.contains("USER_RESTRICTED")) log.line("On Samsung: switch off Settings > Security and privacy > Auto Blocker; on Xiaomi switch on 'Install via USB' in Developer options.");
                        if (res.contains("UPDATE_INCOMPATIBLE")) log.line("A copy of the app signed differently is already on that phone. Uninstall it there first.");
                        return false;
                    }
                    log.line("OK  App installed.");
                }
            }

            if (!ownerIsUs) {
                // The test-only app is allowed to become device owner with accounts still on the phone, so nothing
                // is switched off or removed first.
                if (!makeOwner(sdk, key)) return false;
                log.line("OK  Family MDM is now the manager of that phone.");
            }

            // The rights Android only gives over this connection: with them LockGuard switches its own accessibility and usage access on (and
            // back on), so nobody has to tap through Settings on the new phone.
            log.line("Giving Family MDM its permissions...");
            String[][] rights = {
                    {"change protected settings", "pm grant " + PACKAGE + " android.permission.WRITE_SECURE_SETTINGS"},
                    {"usage access (screen time)", "appops set " + PACKAGE + " GET_USAGE_STATS allow"},
                    {"show over other apps", "appops set " + PACKAGE + " SYSTEM_ALERT_WINDOW allow"},
                    {"unrestricted battery", "dumpsys deviceidle whitelist +" + PACKAGE}};
            for (String[] r : rights) {
                String said = shell(r[1]).trim();
                boolean bad = said.toLowerCase().contains("exception") || said.toLowerCase().contains("error");
                log.line(bad ? "That phone refused: " + r[0] + ". The app will ask for it on the phone." : "OK  " + r[0]);
            }

            StringBuilder extras = new StringBuilder();
            if (code != null && code.matches("[A-Za-z0-9-]{4,40}")) extras.append(" --es code ").append(code);
            if (server != null && server.matches("https?://[A-Za-z0-9.\\-:/_]+")) extras.append(" --es server ").append(server);
            shell("am start -n " + PACKAGE + "/.MainActivity" + extras);
            log.line("OK  The app was started on that phone.");
            log.line("DONE. The other phone is set up. If you typed a code it joins the dashboard on its own; otherwise open the app there and enter the code.");
            if (samsungAccountRemoved) {
                shell("am start -a android.settings.ADD_ACCOUNT_SETTINGS --esa account_types " + SAMSUNG);
                log.line("Last step: sign in to the Samsung account again on that phone. Its sign-in screen is open there.");
            }
            return true;
        } catch (Exception e) {
            log.line("PROBLEM: " + (e.getMessage() == null ? e.toString() : e.getMessage()));
            return false;
        } finally {
            if (connected && key != null && !dryRun) {
                try {
                    putBack(key);
                } catch (Exception ignored) {
                }
            }
            disconnect();
        }
    }
}
