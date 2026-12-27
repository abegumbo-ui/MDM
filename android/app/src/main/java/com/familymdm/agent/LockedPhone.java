package com.familymdm.agent;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.provider.Telephony;
import android.telecom.TelecomManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * What still opens while the whole phone is locked for a time (bedtime, the day's time used up, "Lock" on the dashboard): the apps the parent chose,
 * shown on the locked screen (LockActivity), and nothing else. Android itself keeps every other app shut then, also from inside an open one: no share menu,
 * no messages from the phone app unless Messages was chosen. (It used to be the list of home-screen mode, with messages and the file picker on it.)
 */
final class LockedPhone {
    private LockedPhone() {}

    /** The chosen apps, by package. "phone" and "messages" stand for whichever app does that on this phone. Phone, when nothing was chosen. */
    static List<String> apps(Context c) {
        JSONArray a = DayView.policy(c).optJSONArray("lockApps");
        List<String> out = new ArrayList<>();
        if (a == null) a = new JSONArray().put("phone");
        for (int i = 0; i < a.length(); i++) {
            String p = a.optString(i);
            if ("phone".equals(p)) p = dialer(c);
            else if ("messages".equals(p)) p = Telephony.Sms.getDefaultSmsPackage(c);
            if (p != null && !p.isEmpty() && !out.contains(p) && c.getPackageManager().getLaunchIntentForPackage(p) != null) out.add(p);
        }
        return out;
    }

    private static String dialer(Context c) {
        try {
            return c.getSystemService(TelecomManager.class).getDefaultDialerPackage();
        } catch (Exception e) {
            return null;
        }
    }

    /** Everything Android may show while it is locked. */
    static String[] packages(Context c) {
        Set<String> s = new LinkedHashSet<>();
        s.add(c.getPackageName());
        List<String> apps = apps(c);
        s.addAll(apps);
        // The screen of a call, also one that comes in.
        s.add("com.android.server.telecom");
        s.add("com.android.phone"); // the emergency keypad
        boolean own = false;
        for (String p : new String[] {"com.samsung.android.incallui", "com.android.incallui"}) if (here(c, p)) {
            s.add(p);
            own = true;
        }
        String dialer = dialer(c);
        if (dialer != null && !own) s.add(dialer); // here it is a part of the phone app
        // Samsung's phone app shows its contacts with the Contacts app.
        if (dialer != null && apps.contains(dialer)) for (String p : new String[] {"com.samsung.android.app.contacts", "com.google.android.contacts", "com.android.contacts"}) if (here(c, p)) s.add(p);
        return s.toArray(new String[0]);
    }

    private static boolean here(Context c, String pkg) {
        try {
            c.getPackageManager().getApplicationInfo(pkg, 0);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /** Opens one of them from the locked screen; one that is closed by its own hours shows its page. */
    static void open(Activity a, String pkg) {
        if (shut(a, pkg)) {
            AppBlockedActivity.show(a, pkg);
            return;
        }
        Intent i = a.getPackageManager().getLaunchIntentForPackage(pkg);
        try {
            if (i != null) a.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception e) {
            Say.it(a, "It did not open.", true);
        }
    }

    static boolean shut(Context c, String pkg) {
        return Protection.crashes(c, pkg) || Agent.getSet(c, "hidden").contains(pkg);
    }

    /** The phone's own emergency keypad: it only calls for help. */
    static void emergency(Activity a) {
        try {
            Intent i = null;
            if (Build.VERSION.SDK_INT >= 29) try {
                i = (Intent) TelecomManager.class.getMethod("createLaunchEmergencyDialerIntent", String.class).invoke(a.getSystemService(TelecomManager.class), (Object) null);
            } catch (Exception ignored) {
            }
            a.startActivity((i != null ? i : new Intent("com.android.phone.EmergencyDialer.DIAL")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception e) {
            Say.it(a, "The emergency keypad did not open. Turn the screen off and on, and press Emergency call there.", true);
        }
    }

    /** "Black and white at bedtime" (on unless the parent switched it off): is it that time? */
    static boolean gray(Context c) {
        JSONObject p = DayView.policy(c);
        return p.optBoolean("bedGray", true) && Actions.timedLockActive(c) && ScreenTime.lockIsOurs(c) && Agent.prefs(c).getString("lockMsg", "").startsWith("Bedtime");
    }
}
