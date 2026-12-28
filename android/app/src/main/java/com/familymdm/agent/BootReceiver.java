package com.familymdm.agent;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) Tamper.onBoot(context);
        // Updated: whatever this version newly needs, it gives itself now, not at the next hourly look.
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) {
            final Context app = context.getApplicationContext();
            Agent.prefs(app).edit().putLong("selfGrantAt", System.currentTimeMillis()).apply();
            new Thread(() -> PermissionGrant.grantAll(app, app.getPackageName(), true, false), "grant-after-update").start();
        }
        Agent.startServiceIfEnrolled(context);
        // LockGuard was just updated from its Updates page: open that page again, so the person sees it worked.
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) {
            long asked = Agent.prefs(context).getLong("reopenUpdatesAt", 0);
            boolean home = Agent.prefs(context).getBoolean("reopenHome", false);
            Agent.prefs(context).edit().remove("reopenUpdatesAt").remove("reopenHome").apply();
            if (asked > 0 && System.currentTimeMillis() - asked < 10 * 60_000L) {
                try {
                    context.startActivity(new Intent(context, home ? MainActivity.class : UpdatesActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                } catch (Exception ignored) {
                }
            }
        }
    }
}
