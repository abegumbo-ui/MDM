package com.familymdm.otgsetup;

import android.os.Build;
import android.os.IBinder;
import android.os.Looper;
import java.io.IOException;
import java.lang.reflect.InvocationTargetException;

/**
 * Runs on the TARGET phone via app_process to call hidden DevicePolicyManager APIs.
 * Pushed as a DEX to /data/local/tmp and executed: CLASSPATH=/data/local/tmp/owner-helper.dex app_process /system/bin com.familymdm.otgsetup.OwnerHelper <command>
 */
public final class OwnerHelper {
    private static Object policy;
    private static Class<?> policyClass;

    public static void main(String[] args) {
        int exit = 1;
        try {
            if (android.os.Process.myUid() != 2000) throw new IOException("ADB shell uid 2000 required");
            if (Build.VERSION.SDK_INT < 31) throw new IOException("Requires Android 12+");

            IBinder binder = (IBinder) Class.forName("android.os.ServiceManager")
                    .getMethod("getService", String.class).invoke(null, "device_policy");
            policyClass = Class.forName("android.app.admin.IDevicePolicyManager");
            policy = Class.forName("android.app.admin.IDevicePolicyManager$Stub")
                    .getMethod("asInterface", IBinder.class).invoke(null, binder);

            String cmd = args.length > 0 ? args[0] : "";
            switch (cmd) {
                case "probe":
                    System.out.println("OWNER_SETUP_SUPPORTED api=" + Build.VERSION.SDK_INT);
                    break;
                case "prepare":
                case "refresh":
                    policyClass.getMethod("forceUpdateUserSetupComplete", Integer.TYPE).invoke(policy, 0);
                    System.out.println(cmd.equals("prepare") ? "INTERNAL_OWNER_READY" : "SETUP_CACHE_REFRESHED");
                    break;
                case "compatibility":
                    try {
                        policyClass.getMethod("calculateHasIncompatibleAccounts", new Class[0]).invoke(policy, new Object[0]);
                        Thread.sleep(2500);
                    } catch (NoSuchMethodException ignored) {}
                    System.out.println("ACCOUNT_CACHE_REFRESHED");
                    break;
                default:
                    throw new IOException("Unknown command: " + cmd);
            }
            exit = 0;
        } catch (Throwable t) {
            while (t instanceof InvocationTargetException && t.getCause() != null) t = t.getCause();
            System.err.println("OWNER_SETUP_FAILED: " + t.getClass().getSimpleName() + ": " + t.getMessage());
        }
        System.exit(exit);
    }
}
