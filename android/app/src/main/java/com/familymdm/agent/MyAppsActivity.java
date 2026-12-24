package com.familymdm.agent;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.drawable.Drawable;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Set;
import java.util.TreeMap;

/**
 * Apps: a short page of rows, each opening a page of its own: the app store, the updates, the apps with a time limit, the new ones waiting for the
 * parent's OK, and the locked ones (AppListActivity), where a closed app can be asked for or opened with a code.
 */
public class MyAppsActivity extends Screen {
    static Intent open(Context c) {
        return new Intent(c, MyAppsActivity.class);
    }

    /** "Installing now", looked at every 2 seconds while this page is open. */
    private Ui.Col installing;
    private final android.os.Handler tick = new android.os.Handler(android.os.Looper.getMainLooper());
    private final Runnable watch = new Runnable() {
        @Override
        public void run() {
            UpdateWatch.fill(MyAppsActivity.this, installing);
            tick.postDelayed(this, 2000);
        }
    };

    @Override
    protected void onResume() {
        super.onResume();
        build();
        tick.removeCallbacks(watch);
        tick.postDelayed(watch, 2000);
    }

    @Override
    protected void onPause() {
        super.onPause();
        tick.removeCallbacks(watch);
    }

    private boolean online() {
        return !Agent.standalone(this) && Agent.prefs(this).getString("token", null) != null;
    }

    /** The apps of this phone that do not simply open, each {package, name}, by name. */
    static final class Lists {
        final List<String[]> waiting = new ArrayList<>(), locked = new ArrayList<>();
        /** How many apps have a daily limit, set hours, or are open only for a while. */
        final Set<String> timed = new java.util.LinkedHashSet<>();

        /** Is there an app to ask for? */
        boolean closed() {
            return !waiting.isEmpty() || !locked.isEmpty();
        }

        static Lists of(Context c) {
            Lists l = new Lists();
            JSONObject policy = DayView.policy(c);
            Set<String> pending = set(policy.optJSONArray("pending"));
            pending.addAll(Agent.getSet(c, "storeHeld"));
            PackageManager pm = c.getPackageManager();
            TreeMap<String, String> waiting = new TreeMap<>(String.CASE_INSENSITIVE_ORDER), locked = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
            JSONObject sched = policy.optJSONObject("schedules");
            for (Iterator<String> it = sched == null ? new ArrayList<String>().iterator() : sched.keys(); it.hasNext(); ) {
                String pkg = it.next();
                if (labelOf(pm, pkg) != null && sched.optJSONObject(pkg) != null) l.timed.add(pkg);
            }
            for (String pkg : Agent.getSet(c, "hidden")) {
                String label = labelOf(pm, pkg);
                if (label == null || pkg.equals(StoreAccess.PKG)) continue; // a nameless system part, or the Play Store (Ask has it)
                (pending.contains(pkg) ? waiting : locked).put(label + "\u0000" + pkg, pkg);
            }
            // Locked: taken off the phone, or still there but not opening.
            Set<String> shut = Agent.getSet(c, "heldSuspend");
            for (String pkg : Agent.prefs(c).getString("crashClose", "").split(",")) if (!pkg.isEmpty()) shut.add(pkg);
            for (String pkg : shut) {
                String label = labelOf(pm, pkg);
                if (label != null && !pkg.equals(StoreAccess.PKG) && !l.timed.contains(pkg) && Protection.crashes(c, pkg) && !Protection.scheduleLocked(c, pkg)) locked.put(label + "\u0000" + pkg, pkg);
            }
            for (java.util.Map.Entry<String, String> e : waiting.entrySet()) l.waiting.add(new String[]{e.getValue(), e.getKey().substring(0, e.getKey().indexOf('\u0000'))});
            for (java.util.Map.Entry<String, String> e : locked.entrySet()) l.locked.add(new String[]{e.getValue(), e.getKey().substring(0, e.getKey().indexOf('\u0000'))});
            JSONObject st = policy.optJSONObject("screenTime");
            int dow = java.util.Calendar.getInstance().get(java.util.Calendar.DAY_OF_WEEK) - 1;
            for (String key : new String[]{"appLimits", "appDayLimits"}) {
                JSONObject o = st == null ? null : st.optJSONObject(key);
                for (Iterator<String> it = o == null ? new ArrayList<String>().iterator() : o.keys(); it.hasNext(); ) {
                    String pkg = it.next();
                    if (SchedulesActivity.limitToday(st, pkg, dow) > 0 && labelOf(pm, pkg) != null) l.timed.add(pkg);
                }
            }
            for (String key : new String[]{"appsUntil", "appsUntilLocal"}) {
                try {
                    JSONObject u = new JSONObject(Agent.prefs(c).getString(key, "{}"));
                    for (Iterator<String> it = u.keys(); it.hasNext(); ) {
                        String pkg = it.next();
                        if (u.optLong(pkg) > System.currentTimeMillis() && labelOf(pm, pkg) != null) l.timed.add(pkg);
                    }
                } catch (Exception ignored) {
                }
            }
            return l;
        }
    }

    /** A short page: each kind of app is one row that opens a page of its own. */
    private void build() {
        Page page = new Page(this).title("Apps");
        installing = new Ui.Col(this);
        page.put(installing, 0);
        UpdateWatch.fill(this, installing);
        if (StoreRules.on(this)) page.put(Ui.door(this, R.drawable.ic_bag_tile, "App store", null, 0, false, v -> Page.open(this, new Intent(this, StoreActivity.class))), 0);
        int updates = (SelfUpdate.ready() ? 1 : 0) + (UserActivity.menuOn(this, "updates") ? AppUpdates.waiting(this) : 0);
        page.put(Ui.door(this, R.drawable.ic_update_tile, "Updates", null, updates, true, v -> Page.open(this, new Intent(this, UpdatesActivity.class))), 0);
        Lists l = Lists.of(this);
        List<String> timed = new ArrayList<>(l.timed), waiting = new ArrayList<>(), locked = new ArrayList<>();
        for (String[] x : l.waiting) waiting.add(x[0]);
        for (String[] x : l.locked) locked.add(x[0]);
        page.put(Ui.door(this, R.drawable.ic_schedule_tile, timed.isEmpty() ? "Screen time" : "Time limits", timed, timed.size(), false, v -> Page.open(this, SchedulesActivity.open(this))), 0);
        if (!waiting.isEmpty()) page.put(Ui.door(this, R.drawable.ic_hourglass, "Waiting", waiting, waiting.size(), false, v -> Page.open(this, AppListActivity.open(this, AppListActivity.WAITING))), 0);
        if (!locked.isEmpty()) page.put(Ui.door(this, R.drawable.ic_lock_tile, "Locked", locked, locked.size(), false, v -> Page.open(this, AppListActivity.open(this, AppListActivity.LOCKED))), 0);
        if (UserActivity.menuOn(this, "codes")) {
            if (UserActivity.menuOn(this, "install")) page.put(Ui.door(this, R.drawable.ic_key, "Install from a file", null, 0, false, v -> startActivity(new Intent(this, UserActivity.class).putExtra(UserActivity.EXTRA_DO, "file"))), 0);
            int held = HeldInstalls.list(this).length();
            if (held > 0) page.put(Ui.door(this, R.drawable.ic_key, "Install with a code", null, held, false, v -> startActivity(new Intent(this, UserActivity.class).putExtra(UserActivity.EXTRA_DO, "held"))), 0);
        }
        page.nav(Ui.NAV_APPS).show();
    }

    /** Asked for this app, and no answer yet: not again until there is one, or until the request is gone (AskLog.until). */
    static boolean asked(Context c, String pkg) {
        long at = Agent.prefs(c).getLong("askedApp." + pkg, 0);
        return at > 0 && System.currentTimeMillis() < Agent.prefs(c).getLong("askedEnd." + pkg, at + AskLog.DAY);
    }

    static void request(Context c, String pkg, String label, int minutes, String why) {
        boolean store = StoreAccess.PKG.equals(pkg);
        Agent.addAppRequest(c, store ? "store" : "app", store ? null : pkg, store ? null : label, minutes, why);
    }

    static void noteAsked(Context c, String pkg) {
        Agent.prefs(c).edit().putLong("askedApp." + pkg, System.currentTimeMillis()).putLong("askedEnd." + pkg, AskLog.until(c, "app", pkg)).apply();
    }

    /** The user code opens it for a while (when the parent lets it); otherwise the administrator code on the Administrator screen. */
    static void code(Activity a, String pkg, String label, Runnable done) {
        // The user code (for a while, if the parent lets it) or the administrator code (for a while, or Always).
        UnlockCode.ask(a, "Open " + label, (code, minutes) -> UnlockCode.openApp(a, code, pkg, minutes), done::run, true);
    }

    static String labelOf(PackageManager pm, String pkg) {
        try {
            ApplicationInfo ai = pm.getApplicationInfo(pkg, PackageManager.MATCH_UNINSTALLED_PACKAGES);
            String l = ai.loadLabel(pm).toString();
            return l.equals(pkg) ? null : l;
        } catch (Exception e) {
            return null;
        }
    }

    static Drawable iconOf(PackageManager pm, String pkg) {
        try {
            return pm.getApplicationInfo(pkg, PackageManager.MATCH_UNINSTALLED_PACKAGES).loadIcon(pm);
        } catch (Exception e) {
            return null;
        }
    }

    private static Set<String> set(JSONArray a) {
        Set<String> s = new HashSet<>();
        for (int i = 0; a != null && i < a.length(); i++) s.add(a.optString(i));
        return s;
    }
}
