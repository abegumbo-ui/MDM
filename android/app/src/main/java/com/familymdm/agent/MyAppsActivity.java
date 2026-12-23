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
 * Apps: the app store and the updates, and then every app that is not simply open: new ones waiting for the parent's OK, the ones with time left
 * today, the ones that open at set hours, and the locked ones. A closed app can be asked for (the parent answers on the dashboard) or opened
 * with a code.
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

    private void build() {
        Page page = new Page(this).title("Apps");
        List<View> top = new ArrayList<>();
        if (StoreRules.on(this)) top.add(Ui.tile(this, "App store", R.drawable.ic_bag_tile, null, v -> Page.open(this, new Intent(this, StoreActivity.class))));
        int updates = (SelfUpdate.ready() ? 1 : 0) + (UserActivity.menuOn(this, "updates") ? AppUpdates.waiting(this) : 0);
        top.add(Ui.tile(this, "Updates", R.drawable.ic_update_tile, updates > 0 ? String.valueOf(updates) : null, v -> Page.open(this, new Intent(this, UpdatesActivity.class))));
        page.put(Ui.tiles(this, top), 6);
        installing = new Ui.Col(this);
        page.put(installing, 0);
        UpdateWatch.fill(this, installing);

        JSONObject policy = DayView.policy(this);
        Set<String> pending = set(policy.optJSONArray("pending"));
        pending.addAll(Agent.getSet(this, "storeHeld"));
        PackageManager pm = getPackageManager();
        TreeMap<String, String> waiting = new TreeMap<>(String.CASE_INSENSITIVE_ORDER), locked = new TreeMap<>(String.CASE_INSENSITIVE_ORDER), hours = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
        for (String pkg : Agent.getSet(this, "hidden")) {
            String label = labelOf(pm, pkg);
            if (label == null || pkg.equals(StoreAccess.PKG)) continue; // a nameless system part, or the Play Store (Ask has it)
            (pending.contains(pkg) ? waiting : locked).put(label + "\u0000" + pkg, pkg);
        }
        JSONObject sched = policy.optJSONObject("schedules");
        for (Iterator<String> it = sched == null ? new ArrayList<String>().iterator() : sched.keys(); it.hasNext(); ) {
            String pkg = it.next(), label = labelOf(pm, pkg);
            if (label != null && sched.optJSONObject(pkg) != null) hours.put(label + "\u0000" + pkg, pkg);
        }
        // Locked: taken off the phone, or still there but not opening.
        for (String pkg : Agent.getSet(this, "heldSuspend")) {
            String label = labelOf(pm, pkg);
            if (label != null && !pkg.equals(StoreAccess.PKG) && !hours.containsValue(pkg) && Protection.crashes(this, pkg) && !Protection.scheduleLocked(this, pkg)) locked.put(label + "\u0000" + pkg, pkg);
        }

        if (!waiting.isEmpty()) {
            page.put(Ui.section(this, "Waiting for your parent"), 18);
            for (String pkg : waiting.values()) page.put(closed(pm, pkg), 0);
        }
        // Time left: it is what changes during the day.
        List<View> timed = timeLimited(policy, pm);
        if (!timed.isEmpty()) {
            page.put(Ui.section(this, "Time left", "All times", v -> Page.open(this, SchedulesActivity.open(this))), 18);
            for (View v : timed) page.put(v, 0);
        }
        if (!hours.isEmpty()) {
            page.put(Ui.section(this, "Open at set hours"), 18);
            for (String pkg : hours.values()) {
                JSONObject w = sched.optJSONObject(pkg);
                boolean open = PolicyApplier.withinSchedule(w);
                page.put(Ui.item(this, Ui.appIcon(this, iconOf(pm, pkg), !open), labelOf(pm, pkg),
                        open ? "Open until " + Ui.clock(this, w.optString("to")) : "Opens at " + Ui.clock(this, w.optString("from")), null, null), 0);
            }
        }
        if (!locked.isEmpty()) {
            page.put(Ui.section(this, "Locked"), 18);
            for (String pkg : locked.values()) page.put(closed(pm, pkg), 0);
        }
        if (timed.isEmpty() && hours.isEmpty() && waiting.isEmpty() && locked.isEmpty()) {
            page.put(Ui.item(this, tint(Ui.lead(this, R.drawable.ic_check, ""), Ui.th(this).good), "Every app is open", "No app on this phone is locked or has a limit.", null, null), 14);
        }
        if (UserActivity.menuOn(this, "codes")) {
            List<View> codes = new ArrayList<>();
            if (UserActivity.menuOn(this, "install")) codes.add(Ui.tile(this, "Install from a file", R.drawable.ic_key, null, v -> startActivity(new Intent(this, UserActivity.class).putExtra(UserActivity.EXTRA_DO, "file"))));
            int held = HeldInstalls.list(this).length();
            if (held > 0) codes.add(Ui.tile(this, held == 1 ? "A waiting app" : held + " waiting apps", R.drawable.ic_key, null, v -> startActivity(new Intent(this, UserActivity.class).putExtra(UserActivity.EXTRA_DO, "held"))));
            if (!codes.isEmpty()) {
                page.put(Ui.section(this, "With a code"), 18);
                page.put(Ui.tiles(this, codes), 6);
            }
        }
        page.nav(Ui.NAV_APPS).show();
    }

    private static ImageView tint(ImageView i, int color) {
        i.setColorFilter(color);
        return i;
    }

    /** An app that does not open: gray, with "Ask" (and a key, for a code) at the end, or when it was asked for. */
    private View closed(PackageManager pm, String pkg) {
        String l0 = labelOf(pm, pkg);
        final String label = l0 == null ? pkg : l0;
        boolean codes = UserActivity.menuOn(this, "codes"), online = online(), asked = asked(this, pkg);
        LinearLayout end = new LinearLayout(this);
        end.setGravity(Gravity.CENTER_VERTICAL);
        if (codes) {
            ImageView key = Ui.icon(this, R.drawable.ic_key, Ui.th(this).muted);
            int p = Ui.dp(this, 10);
            key.setPadding(p, p, p, p);
            key.setContentDescription("Open " + label + " with a code");
            key.setBackground(Ui.press(this, 0, 21));
            key.setOnClickListener(v -> code(this, pkg, label, this::build));
            end.addView(key, new LinearLayout.LayoutParams(Ui.dp(this, 42), Ui.dp(this, 42)));
        }
        if (online && !asked) {
            TextView b = Ui.small(this, "Ask", false, v -> ask(this, pkg, label, this::build));
            b.setContentDescription("Ask for " + label);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.leftMargin = Ui.dp(this, 4);
            end.addView(b, lp);
        }
        if (online && asked) { // they do not need it any more
            TextView no = Ui.small(this, "Cancel", false, v -> {
                Requests.cancel(this, Agent.requestKey("app", pkg), label);
                build();
            });
            no.setContentDescription("Cancel the request for " + label);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.leftMargin = Ui.dp(this, 4);
            end.addView(no, lp);
        }
        String sub = asked ? "Asked " + AskLog.when(Agent.prefs(this).getLong("askedApp." + pkg, 0)) : null;
        return Ui.item(this, Ui.appIcon(this, iconOf(pm, pkg), true), label, sub, end.getChildCount() == 0 ? null : end, null);
    }

    /** The apps with a daily limit and what is left of it, and the ones open until a set time. */
    private List<View> timeLimited(JSONObject policy, PackageManager pm) {
        List<View> out = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        JSONObject st = policy.optJSONObject("screenTime");
        JSONObject limits = st == null ? null : st.optJSONObject("appLimits"), dayLimits = st == null ? null : st.optJSONObject("appDayLimits");
        int dow = java.util.Calendar.getInstance().get(java.util.Calendar.DAY_OF_WEEK) - 1;
        JSONObject used = SchedulesActivity.usedByApp(this);
        TreeMap<String, String> named = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
        for (JSONObject o : new JSONObject[]{limits, dayLimits}) {
            for (Iterator<String> it = o == null ? new ArrayList<String>().iterator() : o.keys(); it.hasNext(); ) {
                String pkg = it.next(), label = labelOf(pm, pkg);
                if (label != null) named.put(label + "\u0000" + pkg, pkg);
            }
        }
        for (String pkg : named.values()) {
            int lim = limits == null ? 0 : limits.optInt(pkg, 0), v = ScreenTime.dayValue(dayLimits == null ? null : dayLimits.optJSONArray(pkg), dow);
            if (v >= 0) lim = v;
            if (lim <= 0) continue;
            out.add(SchedulesActivity.limitRow(this, Ui.appIcon(this, iconOf(pm, pkg), false), labelOf(pm, pkg), used.optInt(pkg, 0), lim, null));
            seen.add(pkg);
        }
        for (String key : new String[]{"appsUntil", "appsUntilLocal"}) {
            try {
                JSONObject u = new JSONObject(Agent.prefs(this).getString(key, "{}"));
                for (Iterator<String> it = u.keys(); it.hasNext(); ) {
                    String pkg = it.next();
                    if (u.optLong(pkg) <= System.currentTimeMillis() || labelOf(pm, pkg) == null || !seen.add(pkg)) continue;
                    out.add(Ui.item(this, Ui.appIcon(this, iconOf(pm, pkg), false), labelOf(pm, pkg), "Open until " + Ui.time(this, u.optLong(pkg)), null, null));
                }
            } catch (Exception ignored) {
            }
        }
        return out;
    }

    /** Ask the parent (with how long); the answer comes back as a notification. */
    static void ask(Activity a, String pkg, String label, Runnable done) {
        if (asked(a, pkg)) {
            Say.it(a, "You already asked for " + label + ". Waiting for your parent's answer.", true);
            return;
        }
        Requests.pickTime(a, label, minutes -> {
            request(a, pkg, label, minutes);
            AgentService.requestSync();
            noteAsked(a, pkg);
            Say.it(a, "Asked for " + label + (minutes > 0 ? " for " + Requests.words(minutes) : "") + ". You get a notification with the answer.", true);
            if (done != null) done.run();
        });
    }

    /** Asked for this app, and no answer yet: not again until there is one, or until the request is gone (AskLog.until). */
    static boolean asked(Context c, String pkg) {
        long at = Agent.prefs(c).getLong("askedApp." + pkg, 0);
        return at > 0 && System.currentTimeMillis() < Agent.prefs(c).getLong("askedEnd." + pkg, at + AskLog.DAY);
    }

    static void request(Context c, String pkg, String label, int minutes) {
        boolean store = StoreAccess.PKG.equals(pkg);
        Agent.addAppRequest(c, store ? "store" : "app", store ? null : pkg, store ? null : label, minutes);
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
