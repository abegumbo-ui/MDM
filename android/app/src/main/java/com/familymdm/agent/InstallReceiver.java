package com.familymdm.agent;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.widget.Toast;

/** Receives the final status of an install/uninstall and queues it for the next report. */
public class InstallReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        String message = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
        String pkg = intent.getStringExtra(PackageInstaller.EXTRA_PACKAGE_NAME);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirm = intent.getParcelableExtra(Intent.EXTRA_INTENT);
            if (confirm != null) {
                confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try {
                    context.startActivity(confirm);
                } catch (Exception ignored) {
                }
            }
            return;
        }
        boolean ok = status == PackageInstaller.STATUS_SUCCESS;
        boolean uninstall = "uninstall".equals(intent.getStringExtra("kind"));
        if (ok && !uninstall && !"held".equals(intent.getStringExtra("kind"))) AppOrigin.notHeld(context, pkg); // from the dashboard or Google Play
        String text = (pkg == null ? "" : pkg + ": ") + (ok ? "done" : (message == null ? "failed (status " + status + ")" : message));
        Agent.addResult(context, "pkg-" + System.currentTimeMillis(), uninstall ? "uninstall-result" : "install-result", ok, text);
        if (!ok && !uninstall && pkg != null) UpdateQueue.installFailed(context, pkg, message == null ? "" : message);
        boolean shown = !uninstall && InstallingActivity.answered(intent.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, -1), ok, status, message);
        // A second copy of an install that's already going (or done): nothing went wrong, so nothing to show or delete.
        if (!ok && !uninstall && message != null && message.contains("DUPLICATE_PACKAGE")) return;
        // Our own update failed to install: drop the saved file, so the next try downloads a fresh copy.
        if (!ok && !uninstall && context.getPackageName().equals(pkg)) {
            java.io.File[] fs = context.getFilesDir().listFiles();
            if (fs != null) for (java.io.File f : fs) if (f.getName().startsWith("update-")) f.delete();
        }
        // An app update from the Apps screen shows its own result on its row; no extra pop-up.
        if (!shown && (uninstall || pkg == null || UpdateQueue.get(pkg) == null)) Toast.makeText(context, ok ? (uninstall ? "App uninstalled" : "App installed")
                : (uninstall ? "Uninstall failed: " : "Install failed: ") + text, Toast.LENGTH_LONG).show();
        // "Unknown sources" stays blocked during the agent's own installs. If Android here refused one as blocked while it
        // was, this phone goes back to lifting every install restriction for the agent's installs (once, noted in the log).
        if (!ok && !uninstall && status == PackageInstaller.STATUS_FAILURE_BLOCKED && !Agent.prefs(context).getBoolean("installLiftAll", false)) {
            Agent.prefs(context).edit().putBoolean("installLiftAll", true).apply();
            Agent.addEvent(context, "restriction", "Android on this phone blocked an install by LockGuard while installs from unknown sources were blocked: "
                    + "from now on they are paused for LockGuard's own installs too. Send the app again.");
        }
        Installer.closeWindow(context); // the install/uninstall restrictions come back now
        // Installed from the dashboard with "give it every permission": done now, in the background.
        long wanted = Agent.prefs(context).getLong("grantAllAfterInstall", 0);
        if (ok && !uninstall && pkg != null && !pkg.equals(context.getPackageName()) && System.currentTimeMillis() - wanted < 60 * 60 * 1000L) {
            Agent.prefs(context).edit().putLong("grantAllAfterInstall", 0).apply();
            final Context app = context.getApplicationContext();
            final String p = pkg;
            new Thread(() -> {
                String r = PermissionGrant.grantAll(app, p, true);
                Agent.addResult(app, "perm-" + System.currentTimeMillis(), "grantAll", true, r);
            }, "grant-all").start();
        }
    }
}
