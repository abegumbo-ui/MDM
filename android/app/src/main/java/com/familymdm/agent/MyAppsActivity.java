package com.familymdm.agent;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.os.Bundle;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.DateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Set;
import java.util.TreeMap;

/**
 * "My apps": what the person can't use right now, in three lists:
 *  - Waiting for your parent's OK (new apps held until approved),
 *  - Blocked (by the parent),
 *  - Time limits (a daily limit, or allowed only until a set time).
 * Each blocked or waiting app can be asked for (the parent answers on the dashboard) or opened with a code.
 */
public class MyAppsActivity extends Activity {
    static Intent open(Context c) {
        return new Intent(c, MyAppsActivity.class);
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        build();
    }

    @Override
    protected void onResume() {
        super.onResume();
        build();
        tick.removeCallbacks(refreshUpdating);
        tick.postDelayed(refreshUpdating, 2000);
    }

    @Override
    protected void onPause() {
        super.onPause();
        tick.removeCallbacks(refreshUpdating);
    }

    /** "Updating now", refreshed while this screen is open. */
    private LinearLayout updatingBox;
    private final android.os.Handler tick = new android.os.Handler(android.os.Looper.getMainLooper());
    private final Runnable refreshUpdating = new Runnable() {
        @Override
        public void run() {
            if (updatingBox != null) UpdateWatch.fill(MyAppsActivity.this, updatingBox);
            tick.postDelayed(this, 2000);
        }
    };

    private boolean online() {
        return !Agent.standalone(this) && Agent.prefs(this).getString("token", null) != null;
    }

    private void build() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        int pad = Ui.dp(this, 20);
        root.setPadding(pad, Ui.dp(this, 12), pad, pad);
        Ui.add(root, Ui.banner(this, "Apps"), 0);
        updatingBox = new LinearLayout(this);
        updatingBox.setOrientation(LinearLayout.VERTICAL);
        Ui.add(root, updatingBox, 4);
        UpdateWatch.fill(this, updatingBox);
        List<Button> top = new ArrayList<>();
        if (StoreRules.on(this)) top.add(Ui.button(this, "App store", Ui.TONAL, v -> startActivity(new Intent(this, StoreActivity.class))));
        top.add(Ui.button(this, SelfUpdate.ready() ? "Updates (1)" : "Updates", Ui.TONAL, v -> startActivity(new Intent(this, UserActivity.class).putExtra(UserActivity.EXTRA_DO, "updates"))));
        Ui.add(root, Ui.buttonPairs(this, top), 8);

        JSONObject policy;
        try {
            policy = new JSONObject(Agent.prefs(this).getString("policy", "{}"));
        } catch (Exception e) {
            policy = new JSONObject();
        }
        Set<String> pending = set(policy.optJSONArray("pending"));
        pending.addAll(Agent.getSet(this, "storeHeld"));
        Set<String> hidden = Agent.getSet(this, "hidden");
        PackageManager pm = getPackageManager();

        TreeMap<String, String> waiting = new TreeMap<>(String.CASE_INSENSITIVE_ORDER), blocked = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
        for (String pkg : hidden) {
            String label = labelOf(pm, pkg);
            if (label == null || pkg.equals(StoreAccess.PKG)) continue; // a nameless system part, or the Play Store (it has its own row)
            if (pending.contains(pkg)) waiting.put(label + "\u0000" + pkg, pkg);
            else blocked.put(label + "\u0000" + pkg, pkg);
        }

        // Time left first: it is what changes during the day.
        List<String[]> timed = timeLimited(policy, pm);
        if (!timed.isEmpty()) {
            Ui.add(root, Ui.sectionLabel(this, "Time left"), 32);
            for (String[] t : timed) Ui.add(root, line(pm, t[0], t[1], t.length > 2 ? Integer.parseInt(t[2]) : -1, t.length > 3 ? Integer.parseInt(t[3]) : 0, false), 4);
        }
        // Open only at set hours.
        JSONObject sched = policy.optJSONObject("schedules");
        TreeMap<String, String> hours = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
        for (Iterator<String> it = sched == null ? new ArrayList<String>().iterator() : sched.keys(); it.hasNext(); ) {
            String pkg = it.next();
            String label = labelOf(pm, pkg);
            if (label != null && sched.optJSONObject(pkg) != null) hours.put(label + "\u0000" + pkg, pkg);
        }
        if (!hours.isEmpty()) {
            Ui.add(root, Ui.sectionLabel(this, "Open at set hours"), 32);
            for (String pkg : hours.values()) {
                JSONObject w = sched.optJSONObject(pkg);
                boolean open = PolicyApplier.withinSchedule(w);
                Ui.add(root, line(pm, pkg, (open ? "Open now, until " + AppBlockedActivity.clock12(w.optString("to")) : "Opens at " + AppBlockedActivity.clock12(w.optString("from"))), -1, 0, false), 4);
            }
        }
        if (!waiting.isEmpty()) {
            Ui.add(root, Ui.sectionLabel(this, "Waiting for your parent's OK"), 32);
            for (String pkg : waiting.values()) Ui.add(root, line(pm, pkg, "Installed", -1, 0, true), 4);
        }
        // Locked: taken off the phone, or still there but not opening.
        for (String pkg : Agent.getSet(this, "heldSuspend")) {
            String label = labelOf(pm, pkg);
            if (label != null && !pkg.equals(StoreAccess.PKG) && !hours.containsValue(pkg) && Protection.crashes(this, pkg) && !Protection.scheduleLocked(this, pkg)) blocked.put(label + "\u0000" + pkg, pkg);
        }
        if (!blocked.isEmpty()) {
            Ui.add(root, Ui.sectionLabel(this, "Locked"), 32);
            for (String pkg : blocked.values()) Ui.add(root, line(pm, pkg, null, -1, 0, true), 4);
        }
        if (timed.isEmpty() && hours.isEmpty() && waiting.isEmpty() && blocked.isEmpty())
            Ui.add(root, Ui.body(this, "All your apps are open, with no limits.", true), 28);
        if (UserActivity.menuOn(this, "codes")) {
            List<Button> codes = new ArrayList<>();
            if (UserActivity.menuOn(this, "install")) codes.add(Ui.button(this, "Install from a file", Ui.TONAL, v -> startActivity(new Intent(this, UserActivity.class).putExtra(UserActivity.EXTRA_DO, "file"))));
            int held = HeldInstalls.list(this).length();
            if (held > 0) codes.add(Ui.button(this, held == 1 ? "1 app needs a code" : held + " apps need a code", Ui.TONAL, v -> startActivity(new Intent(this, UserActivity.class).putExtra(UserActivity.EXTRA_DO, "held"))));
            if (!codes.isEmpty()) Ui.add(root, Ui.buttonPairs(this, codes), 32);
        }
        TextView all = Ui.body(this, "Bedtime and all times", false);
        all.setTextColor(Ui.th(this).accent);
        all.setTextSize(15);
        all.setPadding(0, Ui.dp(this, 14), 0, Ui.dp(this, 14));
        all.setOnClickListener(v -> startActivity(SchedulesActivity.open(this)));
        Ui.add(root, all, 24);

        Ui.setScreen(this, root, Ui.NAV_APPS);
    }

    /** [pkg, line]: a daily limit with what is used today, or allowed until a set time. */
    private List<String[]> timeLimited(JSONObject policy, PackageManager pm) {
        List<String[]> out = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        JSONObject st = policy.optJSONObject("screenTime");
        JSONObject limits = st == null ? null : st.optJSONObject("appLimits");
        JSONObject usedToday = new JSONObject();
        JSONObject rep = ScreenTime.report(this);
        JSONArray apps = rep == null ? null : rep.optJSONArray("apps");
        for (int i = 0; apps != null && i < apps.length(); i++) {
            JSONObject o = apps.optJSONObject(i);
            if (o != null) try {
                usedToday.put(o.optString("p"), o.optInt("m"));
            } catch (Exception ignored) {
            }
        }
        if (limits != null) {
            for (Iterator<String> it = limits.keys(); it.hasNext(); ) {
                String pkg = it.next();
                int lim = limits.optInt(pkg, 0);
                if (lim <= 0 || labelOf(pm, pkg) == null) continue;
                int used = usedToday.optInt(pkg, 0);
                out.add(new String[]{pkg, used >= lim ? "Used up for today" : Requests.words(Math.max(1, lim - used)) + " left", String.valueOf(used), String.valueOf(lim)});
                seen.add(pkg);
            }
        }
        DateFormat tf = DateFormat.getTimeInstance(DateFormat.SHORT);
        for (String key : new String[]{"appsUntil", "appsUntilLocal"}) {
            try {
                JSONObject u = new JSONObject(Agent.prefs(this).getString(key, "{}"));
                for (Iterator<String> it = u.keys(); it.hasNext(); ) {
                    String pkg = it.next();
                    long until = u.optLong(pkg);
                    if (until <= System.currentTimeMillis() || seen.contains(pkg) || labelOf(pm, pkg) == null) continue;
                    out.add(new String[]{pkg, "Open until " + tf.format(new Date(until))});
                    seen.add(pkg);
                }
            } catch (Exception ignored) {
            }
        }
        return out;
    }

    /** One app: its icon, name and state; a bar when it has a limit; "Ask" (or a tap, for a code) when it is closed. */
    private View line(PackageManager pm, String pkg, String state, int used, int limit, boolean closed) {
        Theme th = Ui.th(this);
        String l0 = labelOf(pm, pkg);
        final String l = l0 == null ? pkg : l0;
        LinearLayout r = new LinearLayout(this);
        r.setGravity(Gravity.CENTER_VERTICAL);
        r.setPadding(0, Ui.dp(this, 8), 0, Ui.dp(this, 8));
        ImageView icon = new ImageView(this);
        Drawable d = iconOf(pm, pkg);
        if (d != null) icon.setImageDrawable(d);
        if (closed) {
            android.graphics.ColorMatrix grey = new android.graphics.ColorMatrix();
            grey.setSaturation(0f);
            icon.setColorFilter(new android.graphics.ColorMatrixColorFilter(grey));
            icon.setAlpha(0.6f);
        }
        r.addView(icon, new LinearLayout.LayoutParams(Ui.dp(this, 44), Ui.dp(this, 44)));
        LinearLayout text = new LinearLayout(this);
        text.setOrientation(LinearLayout.VERTICAL);
        text.setPadding(Ui.dp(this, 14), 0, Ui.dp(this, 10), 0);
        TextView name = Ui.body(this, l, false);
        name.setTextSize(16);
        name.setSingleLine(true);
        name.setEllipsize(TextUtils.TruncateAt.END);
        text.addView(name);
        if (state != null) {
            TextView sub = Ui.body(this, state, true);
            sub.setTextSize(13);
            text.addView(sub);
        }
        if (limit > 0) Ui.add(text, DayView.bar(this, used, limit, 4), 6);
        r.addView(text, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        if (closed) {
            boolean codes = UserActivity.menuOn(this, "codes");
            if (online()) {
                boolean asked = asked(this, pkg);
                TextView ask = Ui.body(this, asked ? "Asked" : "Ask", false);
                ask.setTextSize(15);
                ask.setTypeface(Ui.MEDIUM);
                ask.setTextColor(asked ? th.muted : th.accent);
                ask.setPadding(Ui.dp(this, 14), Ui.dp(this, 12), Ui.dp(this, 4), Ui.dp(this, 12));
                ask.setOnClickListener(v -> ask(this, pkg, l, this::build));
                r.addView(ask);
            }
            if (codes) {
                TextView code = Ui.body(this, "Code", false);
                code.setTextSize(15);
                code.setTypeface(Ui.MEDIUM);
                code.setTextColor(th.muted);
                code.setPadding(Ui.dp(this, 14), Ui.dp(this, 12), Ui.dp(this, 4), Ui.dp(this, 12));
                code.setOnClickListener(v -> code(this, pkg, l, this::build));
                r.addView(code);
            }
        }
        return r;
    }

    /** Ask the parent (with how long); the answer comes back as a notification. */
    static void ask(Activity a, String pkg, String label, Runnable done) {
        if (asked(a, pkg)) {
            Say.it(a, "You already asked for " + label + ". Waiting for your parent's answer.", true);
            return;
        }
        Requests.pickTime(a, label, minutes -> {
            Agent.addAppRequest(a, "app", pkg, label, minutes);
            AgentService.requestSync();
            Agent.prefs(a).edit().putLong("askedApp." + pkg, System.currentTimeMillis()).apply();
            Say.it(a, "Sent" + (minutes > 0 ? " (for " + Requests.words(minutes) + ")" : "") + ". You get a notification with the answer.", true);
            if (done != null) done.run();
        });
    }

    static boolean asked(Context c, String pkg) {
        return System.currentTimeMillis() - Agent.prefs(c).getLong("askedApp." + pkg, 0) < 24 * 3600_000L;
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
