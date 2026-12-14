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
    }

    private boolean online() {
        return !Agent.standalone(this) && Agent.prefs(this).getString("token", null) != null;
    }

    private void build() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        int pad = Ui.dp(this, 20);
        root.setPadding(pad, Ui.dp(this, 12), pad, pad);
        Ui.add(root, Ui.banner(this, "My apps"), 0);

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

        // Waiting for approval
        Ui.add(root, Ui.sectionLabel(this, "Waiting for your parent's OK (" + waiting.size() + ")"), 16);
        if (waiting.isEmpty()) Ui.add(root, Ui.body(this, "Nothing is waiting. New apps you install show here until your parent says yes.", true), 6);
        for (String pkg : waiting.values()) Ui.add(root, row(pm, pkg, "Installed, waiting for an OK", true), 8);

        // Blocked
        Ui.add(root, Ui.sectionLabel(this, "Blocked (" + blocked.size() + ")"), 22);
        if (blocked.isEmpty()) Ui.add(root, Ui.body(this, "No apps are blocked.", true), 6);
        for (String pkg : blocked.values()) Ui.add(root, row(pm, pkg, "Blocked by your parent", true), 8);

        // Time limits
        List<String[]> timed = timeLimited(policy, pm);
        Ui.add(root, Ui.sectionLabel(this, "Time limits (" + timed.size() + ")"), 22);
        if (timed.isEmpty()) Ui.add(root, Ui.body(this, "No apps have a time limit.", true), 6);
        for (String[] t : timed) Ui.add(root, row(pm, t[0], t[1], false), 8);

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
                String line = used >= lim ? "Time's up for today (" + Requests.words(lim) + " a day)"
                        : Requests.words(Math.max(1, lim - used)) + " left today, of " + Requests.words(lim);
                out.add(new String[]{pkg, line});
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
                    out.add(new String[]{pkg, "Open until " + tf.format(new Date(until)) + ", then blocked again"});
                    seen.add(pkg);
                }
            } catch (Exception ignored) {
            }
        }
        return out;
    }

    private View row(PackageManager pm, String pkg, String line, boolean closed) {
        Theme th = Ui.th(this);
        LinearLayout r = new LinearLayout(this);
        r.setOrientation(LinearLayout.VERTICAL);
        int p = Ui.dp(this, 12);
        r.setPadding(p, p, p, p);
        r.setBackground(Ui.shape(th.surfaceHigh, Ui.dp(this, th.radius), 0, 0));
        LinearLayout top = new LinearLayout(this);
        top.setGravity(Gravity.CENTER_VERTICAL);
        ImageView icon = new ImageView(this);
        Drawable d = iconOf(pm, pkg);
        if (d != null) icon.setImageDrawable(d);
        top.addView(icon, new LinearLayout.LayoutParams(Ui.dp(this, 44), Ui.dp(this, 44)));
        LinearLayout text = new LinearLayout(this);
        text.setOrientation(LinearLayout.VERTICAL);
        text.setPadding(Ui.dp(this, 12), 0, 0, 0);
        String label = labelOf(pm, pkg);
        TextView name = Ui.body(this, label == null ? pkg : label, false);
        name.setTypeface(Typeface.DEFAULT_BOLD);
        name.setSingleLine(true);
        name.setEllipsize(TextUtils.TruncateAt.END);
        text.addView(name);
        TextView sub = Ui.body(this, line, true);
        sub.setTextSize(13);
        text.addView(sub);
        top.addView(text, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        r.addView(top);
        if (closed) {
            LinearLayout btns = new LinearLayout(this);
            btns.setPadding(0, Ui.dp(this, 10), 0, 0);
            final String l = label == null ? pkg : label;
            if (online()) btns.addView(Ui.button(this, asked(this, pkg) ? "Asked" : "Ask", Ui.TONAL, v -> ask(this, pkg, l, this::build)), weight());
            btns.addView(Ui.button(this, "I have a code", Ui.OUTLINED, v -> code(this, pkg, l, this::build)), weight());
            r.addView(btns);
        }
        return r;
    }

    private LinearLayout.LayoutParams weight() {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        lp.rightMargin = Ui.dp(this, 8);
        return lp;
    }

    /** Ask the parent (with how long); the answer comes back as a notification. */
    static void ask(Activity a, String pkg, String label, Runnable done) {
        if (asked(a, pkg)) {
            Toast.makeText(a, "You already asked for " + label + ". Waiting for your parent's answer.", Toast.LENGTH_LONG).show();
            return;
        }
        Requests.pickTime(a, label, minutes -> {
            Agent.addAppRequest(a, "app", pkg, label, minutes);
            AgentService.requestSync();
            Agent.prefs(a).edit().putLong("askedApp." + pkg, System.currentTimeMillis()).apply();
            Toast.makeText(a, "Sent" + (minutes > 0 ? " (for " + Requests.words(minutes) + ")" : "") + ". You get a notification with the answer.", Toast.LENGTH_LONG).show();
            if (done != null) done.run();
        });
    }

    static boolean asked(Context c, String pkg) {
        return System.currentTimeMillis() - Agent.prefs(c).getLong("askedApp." + pkg, 0) < 24 * 3600_000L;
    }

    /** The user code opens it for a while (when the parent lets it); otherwise the administrator code on the Administrator screen. */
    static void code(Activity a, String pkg, String label, Runnable done) {
        if (UnlockCode.isSet(a) && UnlockCode.may(a, "apps")) {
            UnlockCode.ask(a, "Open " + label, (code, minutes) -> UnlockCode.openApp(a, code, pkg, minutes), done::run);
            return;
        }
        Ui.alertDialog(a)
                .setTitle("Open " + label)
                .setMessage("There is no code for apps on this phone. Your parent can open it with the administrator code.")
                .setPositiveButton("Administrator code", (dd, w) -> a.startActivity(new Intent(a, AdminCodeActivity.class)))
                .setNegativeButton("Cancel", null)
                .show();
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
