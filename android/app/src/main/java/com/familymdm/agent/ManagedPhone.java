package com.familymdm.agent;

import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.os.Build;
import android.util.Log;

import org.json.JSONObject;

/**
 * What changes on a phone only because it is managed, and is put right here: Android switches Google's backup off on every managed phone until the manager
 * switches it on again, and says "contact your IT admin" on everything that is closed. Also "the USB port only charges" (off unless the parent chooses it).
 */
final class ManagedPhone {
    private ManagedPhone() {}

    private static final String TAG = "ManagedPhone";

    /** What Android's "Action not allowed" box says: the parent's own words from the dashboard, or ours. */
    static String words(Context c) {
        return words(DayView.policy(c));
    }

    private static String words(JSONObject policy) {
        String own = policy.optString("closedWords", "").trim();
        return own.isEmpty() ? "This is set by your parent. You can ask in LockGuard." : own;
    }

    /** With every policy; only what is not that way yet is changed. */
    static void apply(Context c, DevicePolicyManager dpm, ComponentName admin, JSONObject policy) {
        try {
            boolean backup = policy.optBoolean("phoneBackup", true);
            if (dpm.isBackupServiceEnabled(admin) != backup) {
                dpm.setBackupServiceEnabled(admin, backup);
                Agent.addEvent(c, "app", backup ? "Google backup can be used on this phone again (Android switches it off on a managed phone)" : "Google backup is off");
            }
        } catch (Exception e) {
            Log.w(TAG, "backup: " + e);
        }
        try {
            String own = policy.optString("closedWords", "").trim(), shortWords = words(policy);
            if (!shortWords.contentEquals(String.valueOf(dpm.getShortSupportMessage(admin)))) {
                dpm.setShortSupportMessage(admin, shortWords);
                dpm.setLongSupportMessage(admin, !own.isEmpty() ? own : "Your parent looks after this phone with LockGuard. To ask for something, open LockGuard and tap Ask.");
            }
        } catch (Exception e) {
            Log.w(TAG, "words: " + e);
        }
        usb(c, dpm, policy.optBoolean("usbChargeOnly", false));
    }

    /** Can this phone's USB port be told to only charge? (Android 12 and up, and the phone has to support it.) */
    static boolean usbCan(Context c) {
        try {
            return Build.VERSION.SDK_INT >= 31 && Agent.dpm(c).canUsbDataSignalingBeDisabled();
        } catch (Exception e) {
            return false;
        }
    }

    private static void usb(Context c, DevicePolicyManager dpm, boolean chargeOnly) {
        if (!usbCan(c)) return;
        try {
            if (dpm.isUsbDataSignalingEnabled() != chargeOnly) return; // already that way
            dpm.setUsbDataSignalingEnabled(!chargeOnly);
            Agent.addEvent(c, "restriction", chargeOnly ? "The USB port only charges now" : "The USB port works normally again");
        } catch (Exception e) {
            Log.w(TAG, "usb: " + e);
        }
    }

    /** "All restrictions off", or the phone is let go. */
    static void release(Context c, DevicePolicyManager dpm, ComponentName admin, boolean stays) {
        usb(c, dpm, false);
        if (stays) return;
        try {
            dpm.setShortSupportMessage(admin, null);
            dpm.setLongSupportMessage(admin, null);
        } catch (Exception ignored) {
        }
    }
}
