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
    private static final String APK_URL = "https://github.com/abegumbo-ui/MDM/releases/download/latest/mdm-agent-enroll.apk";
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
        return link.shell(cmd);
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
        File apk = new File(ctx.getCacheDir(), "mdm-agent-enroll.apk");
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
            Matcher m = Pattern.compile("\"enrollSha256\"\\s*:\\s*\"([^\"]+)\"").matcher(text.toString("UTF-8"));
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
    // ---------------- the whole thing ----------------

    /**
     * On Android 12+, setting user_setup_complete to 0 makes Android think the phone is in initial setup.
     * In that state dpm set-device-owner works regardless of accounts or previous owners.
     * Afterwards it is set back to 1 so the phone returns to normal.
     */
    private boolean setOwnerViaSetupTrick(int sdk) throws Exception {
        if (sdk < 31) return false; // only Android 12+
        String before = shell("settings get secure user_setup_complete").trim();
        if (!"1".equals(before) && !"0".equals(before)) return false; // unexpected value, don't touch it
        log.line("Putting the phone into setup mode for a moment...");
        shell("settings put secure user_setup_complete 0");
        try {
            String r = shell("dpm set-device-owner " + ADMIN);
            if (r.toLowerCase().contains("success")) {
                log.line("OK  Family MDM is now the manager of that phone.");
                return true;
            }
            log.line("Setup mode did not help: " + r.trim());
            return false;
        } finally {
            shell("settings put secure user_setup_complete 1");
            log.line("OK  Phone is back to normal mode.");
        }
    }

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
        // On Android 12+, the setup trick can override a stale owner
        if (sdk >= 31) return true; // let setOwnerViaSetupTrick handle it
        // On older Android, check if the owner is actually gone now
        String check = Parse.deviceOwner(shell("dumpsys device_policy"));
        if (check.isEmpty() || check.equals(PACKAGE)) return true;
        return false;
    }

    boolean run(Link.Opener opener, String code, String server, boolean dryRun) {
        String key = null;
        log.line("---- Family MDM phone setup " + (dryRun ? "(only checking, nothing will be changed)" : "") + " ----");
        boolean connected = false;
        boolean keepOff = false;
        try {
            link = opener.open(log);
            key = link.key();
            connected = true;
            String model = shell("getprop ro.product.model").trim(), release = shell("getprop ro.build.version.release").trim();
            int sdk = 0;
            try {
                sdk = Integer.parseInt(shell("getprop ro.build.version.sdk").trim());
            } catch (NumberFormatException ignored) {
            }
            log.line("OK  Phone found: " + model + ", Android " + release);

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

            if (dryRun) {
                log.line("Only checking: the app would be installed" + (ownerIsUs ? " (already there)" : "") + ", " + (ownerIsUs ? "" : "made the manager, ") + "and started.");
                log.line("Nothing was changed on that phone.");
                return true;
            }

            if (!retry) {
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

            if (!ownerIsUs) {
                // Android 12+: use the setup trick (no account disabling, no reboots)
                boolean owned = false;
                if (sdk >= 31 && !retry) {
                    owned = setOwnerViaSetupTrick(sdk);
                }
                if (!owned) {
                    // Fall back to the old way: disable account services, then set-device-owner
                    String dump = shell("dumpsys account");
                    int accounts = Parse.accountCount(dump);
                    List<String> toSwitchOff = new ArrayList<>();
                    if (accounts != 0) {
                        Map<String, String> map = Parse.authenticators(dump);
                        List<String> wanted = new ArrayList<>();
                        for (String type : Parse.accountTypes(dump)) {
                            String pkg = map.get(type);
                            if (pkg != null && !wanted.contains(pkg)) wanted.add(pkg);
                        }
                        if (wanted.isEmpty()) for (String pkg : map.values()) if (!wanted.contains(pkg)) wanted.add(pkg);
                        List<String> alreadyOff = Parse.packages(shell("pm list packages -d --user 0"));
                        for (String pkg : wanted) if (!pkg.equals(PACKAGE) && !alreadyOff.contains(pkg)) toSwitchOff.add(pkg);
                    }
                    if (retry) toSwitchOff = readState(key);
                    log.line(accounts == 0 ? "OK  That phone has no accounts." : "That phone has " + (accounts < 0 ? "some" : String.valueOf(accounts)) + " account(s). For a moment these services are switched off and then back on: "
                            + (toSwitchOff.isEmpty() ? "(none found)" : String.join(", ", toSwitchOff)));
                    if (!retry && !toSwitchOff.isEmpty()) {
                        writeState(key, toSwitchOff);
                        log.line("Switching off the account services for a moment. Do not unplug the phone or switch off Wi-Fi.");
                        for (String p : toSwitchOff) shell("pm disable-user --user 0 " + p);
                    }
                    log.line("Making Family MDM the manager of that phone...");
                    String r = shell("dpm set-device-owner " + ADMIN);
                    if (!r.toLowerCase().contains("success")) {
                        log.line("The phone said: " + r.trim());
                        if (sdk >= 34 && !retry && !toSwitchOff.isEmpty()) {
                            keepOff = true;
                            prefs().edit().putBoolean("retry:" + key, true).commit();
                            log.line("NEXT: restart the OTHER phone now (hold its power button > Restart), unlock it, connect it again (cable, or Wi-Fi with Wireless debugging on) and press the button once more. The account services stay off until then, and are switched back on at the end.");
                            return false;
                        }
                        prefs().edit().remove("retry:" + key).commit();
                        log.line("PROBLEM: the phone would not make Family MDM its manager. The account services are being put back. If the message mentions accounts, remove them in that phone's Settings > Accounts and run this again.");
                        return false;
                    }
                    log.line("OK  Family MDM is now the manager of that phone.");
                    prefs().edit().remove("retry:" + key).commit();
                    putBack(key);
                }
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
            return true;
        } catch (Exception e) {
            log.line("PROBLEM: " + (e.getMessage() == null ? e.toString() : e.getMessage()));
            return false;
        } finally {
            if (connected && key != null && !dryRun && !keepOff) {
                try {
                    putBack(key);
                } catch (Exception ignored) {
                }
            }
            disconnect();
        }
    }
}
