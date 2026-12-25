package com.familymdm.agent;

import android.content.Context;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.os.Handler;
import android.os.Looper;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/**
 * Apps that install by themselves through Android's installer directly (their own update button, like Parsha Recorder),
 * instead of handing the file over (those come to InstallCatcherActivity). LockGuard cannot get such a file, so:
 *  - an app with "May update itself" on (selfUpdateApps): the moment it starts its own install, "unknown sources" is lifted
 *    for a few minutes (PolicyApplier.liftedForWindow) and Android lets it through; Android still asks the child to tap
 *    Update. Ahead of that, once per app, LockGuard switches its "Install unknown apps" on (that switch is greyed out while
 *    unknown sources is blocked, so the block is lifted for that minute too);
 *  - any other app: the dashboard is asked ("tried to install by itself"), with "Let it update itself".
 *
 * A file manager or a browser that installs a file is not updating itself: what counts is the app in the file. Android names it once the file has been read,
 * a moment after the install began (2026-12-25: the parent was asked about "Files by Google", said yes, and something else came in). The parent is asked
 * about that app, and their yes lets in only that one: whatever else is installed in the minutes that are open for it waits like a new app.
 */
final class SelfUpdates {
    private SelfUpdates() {}

    /** Android's own installers and stores: their installs are not "an app installing by itself". */
    private static final Set<String> SYSTEM = new HashSet<>(Arrays.asList("com.android.vending", "com.google.android.packageinstaller",
            "com.android.packageinstaller", "com.android.shell", "android", "com.sec.android.app.samsungapps", "com.google.android.gms",
            "com.samsung.android.app.updatecenter", "com.android.bluetooth"));
    private static PackageInstaller.SessionCallback callback;
    private static final long WINDOW_MS = 3 * 60_000L;

    static Set<String> allowed(Context c) {
        Set<String> out = new HashSet<>();
        try {
            JSONArray a = new JSONObject(Agent.prefs(c).getString("policy", "{}")).optJSONArray("selfUpdateApps");
            for (int i = 0; a != null && i < a.length(); i++) out.add(a.optString(i));
        } catch (Exception ignored) {
        }
        return out;
    }

    /** Watches every install session on the phone (once; from each policy apply). */
    static synchronized void start(Context c) {
        if (callback != null) return;
        final Context app = c.getApplicationContext();
        callback = new PackageInstaller.SessionCallback() {
            @Override
            public void onCreated(int sessionId) {
                seen(app, sessionId);
            }

            @Override
            public void onBadgingChanged(int sessionId) {
            }

            @Override
            public void onActiveChanged(int sessionId, boolean active) {
            }

            @Override
            public void onProgressChanged(int sessionId, float progress) {
            }

            @Override
            public void onFinished(int sessionId, boolean success) {
            }
        };
        try {
            app.getPackageManager().getPackageInstaller().registerSessionCallback(callback, new Handler(Looper.getMainLooper()));
        } catch (Exception e) {
            callback = null;
        }
    }

    private static void seen(Context c, int sessionId) {
        try {
            PackageInstaller.SessionInfo info = c.getPackageManager().getPackageInstaller().getSessionInfo(sessionId);
            if (info == null) return;
            String installer = info.getInstallerPackageName();
            if (installer == null || installer.equals(c.getPackageName()) || SYSTEM.contains(installer)) return;
            if (AppFiles.SELF.equals(AppFiles.mode(c))) return; // app files may be installed here
            String label = labelOf(c, installer);
            if (allowed(c).contains(installer)) {
                Agent.prefs(c).edit().putLong("selfUpdateWindowUntil", System.currentTimeMillis() + WINDOW_MS).apply();
                new Thread(() -> PolicyApplier.applyStored(c), "self-update-open").start();
                // Blocked again the moment the window ends, not at the next routine pass.
                new Handler(Looper.getMainLooper()).postDelayed(() -> new Thread(() -> PolicyApplier.applyStored(c), "self-update-close").start(), WINDOW_MS + 1500);
                Agent.addEvent(c, "install", label + " is updating itself (allowed): unknown sources lifted for 3 minutes");
                return;
            }
            if (System.currentTimeMillis() < Agent.prefs(c).getLong("letInUntil", 0)) return; // the parent just said yes
            find(c, sessionId, installer, label, 0);
        } catch (Exception ignored) {
        }
    }

    /** Which app is in it? Looked at again and again for a minute, until Android knows. */
    private static void find(final Context c, final int sessionId, final String installer, final String label, final int tries) {
        PackageInstaller.SessionInfo info = null;
        try {
            info = c.getPackageManager().getPackageInstaller().getSessionInfo(sessionId);
        } catch (Exception ignored) {
        }
        String app = info == null ? null : info.getAppPackageName();
        if (app == null && info != null && tries < 230) {
            new Handler(Looper.getMainLooper()).postDelayed(() -> find(c, sessionId, installer, label, tries + 1), tries < 80 ? 25 : 400); // a refusal ends it within a blink
            return;
        }
        boolean opener = BrowserSites.isBrowser(installer) || (installer + " " + label).toLowerCase(java.util.Locale.ROOT).matches(".*(?:file|browser|explorer|documentsui|download|messag|whatsapp|telegram|drive).*");
        if (installer.equals(app) || app == null && !opener) {
            itself(c, installer, label);
            return;
        }
        String file = BlockAccessibilityService.fileTapped(), name = info != null && info.getAppLabel() != null ? info.getAppLabel().toString() : file != null ? file : app == null ? "An app file" : app;
        Agent.addFileRequest(c, app == null ? installer : app, name, label, app != null);
        Agent.addEvent(c, "install", "Tried to install " + name + (app == null || app.equals(name) ? "" : " (" + app + ")") + " with " + label + ": waits for you");
        ClosedNote.say(c, 5998, name + " needs your parent's OK", "They were asked just now.");
        AgentService.requestSync();
    }

    /** The parent said yes. app: the only one that may come in; null when Android never named it (then it waits once more, under its real name). */
    static String letIn(Context c, String app, String name) {
        long until = System.currentTimeMillis() + LET_IN_MS;
        android.content.SharedPreferences.Editor e = Agent.prefs(c).edit().putLong("letInUntil", until).putLong("selfUpdateWindowUntil", until);
        e.putString("letInApp", app == null ? "" : app).apply();
        PolicyApplier.applyStored(c);
        new Handler(Looper.getMainLooper()).postDelayed(() -> new Thread(() -> PolicyApplier.applyStored(c), "let-in-close").start(), LET_IN_MS + 1500);
        ClosedNote.say(c, 5998, (name == null || name.isEmpty() ? "The app" : name) + " may be installed now", "Open the file again in the next 15 minutes.");
        return "open for 15 minutes; they have to open the file again";
    }

    private static final long LET_IN_MS = 15 * 60_000L;

    static boolean letIn(Context c, String pkg) {
        return pkg.equals(Agent.prefs(c).getString("letInApp", "")) && System.currentTimeMillis() < Agent.prefs(c).getLong("letInUntil", 0) + 60_000L;
    }

    /** Did this app come in through such an opening, without being the one it was opened for? */
    static boolean slippedIn(Context c, String pkg) {
        if (System.currentTimeMillis() > Agent.prefs(c).getLong("selfUpdateWindowUntil", 0) + 60_000L || AppFiles.SELF.equals(AppFiles.mode(c)) || letIn(c, pkg)) return false;
        String by = null;
        try {
            by = c.getPackageManager().getInstallerPackageName(pkg);
        } catch (Exception ignored) {
        }
        return !c.getPackageName().equals(by) && !"com.android.vending".equals(by) && !"com.sec.android.app.samsungapps".equals(by);
    }

    /** An app's own update button. */
    private static void itself(Context c, String installer, String label) {
        try {
            // Not allowed: Android will refuse it. The parent hears about it once per app per hour.
            long last = Agent.prefs(c).getLong("selfInstallAsked:" + installer, 0);
            if (System.currentTimeMillis() - last < 3600_000L) return;
            Agent.prefs(c).edit().putLong("selfInstallAsked:" + installer, System.currentTimeMillis()).apply();
            Agent.addAppRequest(c, "selfinstall", installer, label);
            Agent.addEvent(c, "install", label + " tried to install an app by itself: refused (unknown sources is blocked)");
            AgentService.requestSync();
        } catch (Exception ignored) {
        }
    }

    private static String labelOf(Context c, String pkg) {
        try {
            PackageManager pm = c.getPackageManager();
            return String.valueOf(pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)));
        } catch (Exception e) {
            return pkg;
        }
    }

    /**
     * Once per app with "May update itself": its "Install unknown apps" switch is turned on (with unknown sources lifted for that
     * minute, or Settings shows it greyed out). Tried again every 30 minutes until it is on.
     */
    static void prepare(Context c) {
        for (String pkg : allowed(c)) {
            if (pkg.isEmpty() || PermissionGrant.hasInstallSwitch(c, pkg)) continue;
            String key = "selfUpdatePrep:" + pkg;
            // A new LockGuard version tries again at once (it may be the one that gets it right).
            long ver = 0;
            try {
                android.content.pm.PackageInfo me = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
                ver = android.os.Build.VERSION.SDK_INT >= 28 ? me.getLongVersionCode() : me.versionCode;
            } catch (Exception ignored) {
            }
            boolean newVersion = Agent.prefs(c).getLong(key + ":ver", 0) != ver;
            if (!newVersion && System.currentTimeMillis() - Agent.prefs(c).getLong(key, 0) < 30 * 60_000L) continue;
            Agent.prefs(c).edit().putLong(key + ":ver", ver).apply();
            Agent.prefs(c).edit().putLong(key, System.currentTimeMillis()).apply();
            // Queued; the block is lifted only when the page is actually opened (the phone may be locked until then).
            PermissionGrant.grantInstallSwitch(c, pkg);
            return; // one at a time
        }
    }
}
