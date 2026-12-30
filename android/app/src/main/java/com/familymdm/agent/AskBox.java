package com.familymdm.agent;

import android.app.Activity;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.familymdm.agent.sitepolicy.SitePolicy;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * Asking the parent: what for, why, for how long, Send. The same everywhere: pulled down over a page that says something is blocked, or as a
 * pop-up from a list. When it was asked for already it says so, with a way to take it back.
 */
final class AskBox extends LinearLayout {
    private static final String[] LABELS = {"15 min", "30 min", "1 hour", "2 hours", "Today", "Always"};
    private static final int[] MINUTES = {15, 30, 60, 120, -1, 0};

    private final Activity a;
    private final Theme t;
    /** After it was sent, or taken back. */
    private final Runnable changed;

    private AskBox(Activity a, Runnable changed) {
        super(a);
        this.a = a;
        this.changed = changed;
        t = Theme.get(a);
        setOrientation(VERTICAL);
    }

    /* ---------------- an app ---------------- */

    /** opened: a code let it open (null: codes are not offered here). */
    static AskBox app(Activity a, String pkg, String label, boolean canAsk, Runnable opened, Runnable changed) {
        AskBox b = new AskBox(a, changed);
        b.app(pkg, label, canAsk, opened, false);
        return b;
    }

    private void app(String pkg, String label, boolean canAsk, Runnable opened, boolean again) {
        removeAllViews();
        ImageView icon = Ui.appIcon(a, MyAppsActivity.iconOf(a.getPackageManager(), pkg), false);
        if (canAsk && !again && MyAppsActivity.asked(a, pkg)) {
            waiting(icon, label, Agent.prefs(a).getLong("askedApp." + pkg, 0),
                    () -> Requests.cancel(a, Agent.requestKey(StoreAccess.PKG.equals(pkg) ? "store" : "app", StoreAccess.PKG.equals(pkg) ? null : pkg), label),
                    () -> app(pkg, label, true, opened, false), () -> app(pkg, label, true, opened, true));
            return;
        }
        head(icon, (canAsk ? "Ask for " : "Open ") + label);
        if (canAsk) {
            final EditText why = why();
            // Closed by the hours of its group: the parent chose how many minutes more they can ask for.
            JSONObject own = DayView.policy(a).optJSONObject("askMinutes");
            final int more = own == null || !Protection.scheduleLocked(a, pkg) ? 0 : own.optInt(pkg, 0);
            final long end = AskRules.askEnd(a, pkg); // "open till 1:00": the one choice there is
            final int one = end > 0 ? (int) Math.max(1, (end - System.currentTimeMillis() + 59_999) / 60_000) : more;
            final int[] minutes = {one > 0 ? one : 60};
            if (one > 0) only(more, end);
            else Ui.add(this, Requests.chips(a, LABELS, MINUTES, minutes), 14);
            final boolean atOnce = one > 0 && AskRules.opensAtOnce(a, pkg);
            send(atOnce ? "Open it" : "Send", () -> {
                if (end > 0 && System.currentTimeMillis() >= end) { // it stood here until the time to ask was over
                    Say.it(a, "The time to ask is over.", false);
                    if (changed != null) changed.run();
                    return;
                }
                int m = end > 0 ? left(end) : Requests.minutesOf(minutes[0]);
                MyAppsActivity.request(a, pkg, label, m, why.getText().toString().trim());
                MyAppsActivity.noteAsked(a, pkg);
                if (atOnce) {
                    AgentService.requestSync();
                    Say.it(a, label + " opens in a moment.", true);
                    done(() -> app(pkg, label, true, opened, false));
                } else sent(() -> app(pkg, label, true, opened, false));
            });
        }
        if (opened != null) code(() -> MyAppsActivity.code(a, pkg, label, opened), !canAsk);
    }

    private static int left(long end) {
        return (int) Math.max(1, (end - System.currentTimeMillis() + 59_999) / 60_000);
    }

    /** The one choice a group gives: its minutes, or what is left until its set time, which gets less while it is on the screen. */
    private void only(int more, long end) {
        final TextView chip = Ui.chip(a, "", true, v -> {});
        final Runnable[] tick = {null};
        tick[0] = () -> {
            chip.setText(end > 0 ? Ui.span(left(end)) + ", till " + Ui.time(a, end) : Ui.span(more));
            if (end > System.currentTimeMillis()) chip.postDelayed(() -> {
                if (chip.isAttachedToWindow()) tick[0].run();
            }, 1000);
        };
        tick[0].run();
        List<TextView> one = new ArrayList<>();
        one.add(chip);
        Ui.add(this, Ui.wrapRow(a, one), 14);
    }

    /** An app that is not on the phone yet, shared from the Play Store. */
    static AskBox store(Activity a, String pkg, String name, Runnable changed) {
        AskBox b = new AskBox(a, changed);
        b.store(pkg, name, false);
        return b;
    }

    private void store(String pkg, String name, boolean again) {
        removeAllViews();
        View icon = letter(a, name, t.surface, t.text);
        JSONObject open = again ? null : AskLog.waitingFor(a, Agent.requestKey("storeapp", pkg));
        if (open != null) {
            waiting(icon, name, open.optLong("at"), () -> Requests.cancel(a, Agent.requestKey("storeapp", pkg), name), () -> store(pkg, name, false), () -> store(pkg, name, true));
            return;
        }
        head(icon, "Ask for " + name);
        final EditText why = why();
        send("Send", () -> {
            Agent.addAppRequest(a, "storeapp", pkg, name, 0, why.getText().toString().trim());
            sent(() -> store(pkg, name, false));
        });
    }

    /* ---------------- more time ---------------- */

    /** For the phone, or for a site whose time is used up. */
    static AskBox time(Activity a, Runnable changed) {
        AskBox b = new AskBox(a, changed);
        b.time(false);
        return b;
    }

    private void time(boolean again) {
        removeAllViews();
        ImageView icon = Ui.badge(a, R.drawable.ic_hourglass, "time");
        JSONObject open = again ? null : AskLog.waitingFor(a, "time");
        if (open != null) {
            waiting(icon, "more time", open.optLong("at"), () -> Requests.cancel(a, "time", "more time"), () -> time(false), () -> time(true));
            return;
        }
        head(icon, "Ask for more time");
        final EditText why = why();
        final int[] minutes = {30};
        Ui.add(this, Requests.chips(a, new String[]{"15 min", "30 min", "1 hour", "2 hours"}, new int[]{15, 30, 60, 120}, minutes), 14);
        send("Send", () -> {
            Agent.addAppRequest(a, "time", null, null, minutes[0], why.getText().toString().trim());
            sent(() -> time(false));
        });
        JSONArray chores = Chores.list(a);
        if (chores.length() == 0) return;
        List<TextView> all = new ArrayList<>();
        for (int i = 0; i < chores.length(); i++) {
            final JSONObject ch = chores.optJSONObject(i);
            if (ch == null) continue;
            all.add(Ui.chip(a, ch.optString("name") + "  +" + ch.optInt("minutes"), false, v -> {
                Agent.addAppRequest(a, "chore", ch.optString("id"), ch.optString("name"));
                AgentService.requestSync();
                Say.it(a, "Sent: " + ch.optString("name") + ". You get the time when it is approved.", true);
                if (changed != null) changed.run();
            }));
        }
        Ui.add(this, Ui.sectionLabel(a, "Did a chore?"), 22);
        Ui.add(this, Ui.wrapRow(a, all), 10);
    }

    /* ---------------- a website ---------------- */

    static AskBox site(Activity a, String url, Runnable opened, Runnable changed) {
        return site(a, url, true, opened, changed);
    }

    /** canAsk: false for a kind of website that can't be asked for; then there is only the code. */
    static AskBox site(Activity a, String url, boolean canAsk, Runnable opened, Runnable changed) {
        AskBox b = new AskBox(a, changed);
        if (canAsk) b.site(url, opened, false);
        else {
            String host = SitePolicy.hostOf(url) == null ? url : SitePolicy.hostOf(url).replaceFirst("^(www|m)\\.", "");
            b.head(letter(a, host, b.t.surface, b.t.text), "Open " + host);
            if (opened != null) b.code(opened, true);
        }
        return b;
    }

    /** The request a page has: for itself, or for its whole site. */
    static JSONObject siteWaiting(android.content.Context c, String url) {
        JSONObject one = AskLog.waitingFor(c, Agent.requestKey("site", url));
        String host = SitePolicy.hostOf(url);
        return one != null || host == null ? one : AskLog.waitingFor(c, Agent.requestKey("site", "https://" + host + "/"));
    }

    private void site(String url, Runnable opened, boolean again) {
        removeAllViews();
        final String host = SitePolicy.hostOf(url) == null ? url : SitePolicy.hostOf(url).replaceFirst("^(www|m)\\.", "");
        View icon = letter(a, host, t.surface, t.text);
        JSONObject open = again ? null : siteWaiting(a, url);
        if (open != null) {
            waiting(icon, host, open.optLong("at"), () -> Requests.cancel(a, open.optString("k"), host), () -> site(url, opened, false), () -> site(url, opened, true));
            return;
        }
        head(icon, "Ask for " + host);
        android.net.Uri u = android.net.Uri.parse(url);
        boolean youtube = SitePolicy.hostOf(url) != null && SitePolicy.isYoutubeHost(SitePolicy.hostOf(url));
        boolean front = !youtube && (u.getPath() == null || u.getPath().length() < 2) && u.getQuery() == null;
        final int[] whole = {youtube ? 0 : 1};
        final EditText why = why();
        if (!front && !youtube) Ui.add(this, Requests.chips(a, new String[]{"The whole site", "Just this page"}, new int[]{1, 0}, whole), 14);
        final int[] minutes = {60};
        Ui.add(this, Requests.chips(a, LABELS, MINUTES, minutes), front || youtube ? 14 : 10);
        send("Send", () -> {
            String words = why.getText().toString().trim();
            boolean all = whole[0] == 1;
            Agent.addSiteRequest(a, all ? "https://" + SitePolicy.hostOf(url) + "/" : url, all && !front ? ("Wants the whole site. " + words).trim() : words, Requests.minutesOf(minutes[0]));
            sent(() -> site(url, opened, false));
        });
        if (opened != null) code(opened, false);
    }

    /* ---------------- a closed setting ---------------- */

    /** It goes to the parent as a message: only they can change it, on the dashboard. */
    static AskBox setting(Activity a, String name, java.util.function.Consumer<String> send, Runnable changed) {
        AskBox b = new AskBox(a, changed);
        b.head(Ui.badge(a, R.drawable.ic_lock_tile, "setting"), "Ask about " + (name.startsWith("This ") ? "this setting" : name));
        final EditText why = b.why();
        b.send("Send", () -> {
            send.accept(why.getText().toString().trim());
            AgentService.requestSync();
            Say.it(a, "Sent to your parent.", true);
            b.done(() -> why.setText(""));
        });
        return b;
    }

    /* ---------------- the pieces ---------------- */

    /** What it is about: its picture and one line. */
    private void head(View icon, String title) {
        LinearLayout row = new LinearLayout(a);
        row.setGravity(Gravity.CENTER_VERTICAL);
        LayoutParams il = new LayoutParams(Ui.dp(a, 44), Ui.dp(a, 44));
        il.rightMargin = Ui.dp(a, 14);
        row.addView(icon, il);
        TextView v = Ui.text(a, title, 21, true, t.text);
        v.setMaxLines(3);
        v.setLineSpacing(0f, 1.02f);
        if (android.os.Build.VERSION.SDK_INT >= 28) v.setAccessibilityHeading(true);
        row.addView(v, new LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        Ui.add(this, row, 0);
    }

    private EditText why() {
        EditText e = Ui.field(a, "Why do you need it?");
        e.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES | InputType.TYPE_TEXT_FLAG_MULTI_LINE);
        e.setSingleLine(false);
        e.setMinLines(2);
        e.setMaxLines(4);
        e.setGravity(Gravity.TOP | Gravity.START);
        e.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(300)});
        Ui.add(this, e, 18);
        return e;
    }

    private void send(String label, Runnable l) {
        Button b = Ui.button(a, label, Ui.FILLED, v -> l.run());
        Ui.add(this, b, 18);
    }

    private void sent(Runnable next) {
        AgentService.requestSync();
        Say.it(a, "Sent. You get a notification with the answer.", true);
        done(next);
    }

    /** It slides away first; what it says next time is put in when it is out of sight. */
    private void done(Runnable next) {
        if (changed != null) changed.run();
        postDelayed(next, 450);
    }

    private void code(Runnable l, boolean only) {
        Ui.add(this, Ui.button(a, "I have a code", only ? Ui.FILLED : Ui.TONAL, v -> l.run()), only ? 18 : 10);
    }

    /** Asked for already. */
    private void waiting(View icon, String what, long at, Runnable cancel, Runnable next, Runnable again) {
        head(icon, "You asked for " + what);
        Ui.add(this, Ui.note(a, "Sent " + AskLog.when(at) + ". You get a notification with the answer."), 12);
        Ui.add(this, Ui.button(a, "Ask again", Ui.TONAL, v -> again.run()), 20);
        Ui.add(this, Ui.button(a, "Cancel the request", Ui.TONAL, v -> {
            cancel.run();
            done(next);
        }), 10);
    }

    /** A site's picture: its first letter on a soft square. */
    static TextView letter(Activity a, String host, int fill, int ink) {
        String s = host == null ? "" : host.replaceFirst("^(www|m)\\.", "");
        TextView v = Ui.text(a, s.isEmpty() ? "?" : s.substring(0, 1).toUpperCase(java.util.Locale.ROOT), 22, true, ink);
        v.setGravity(Gravity.CENTER);
        v.setBackground(Ui.shape(fill, Ui.dp(a, 13), 0, 0));
        v.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        return v;
    }

    /** From a list: the same thing as a pop-up. */
    static void popup(Activity a, java.util.function.Function<Runnable, AskBox> make, Runnable changed) {
        final Sheet[] s = new Sheet[1];
        AskBox b = make.apply(() -> {
            if (s[0] != null) s[0].dismiss();
            if (changed != null) changed.run();
        });
        s[0] = Ui.alertDialog(a).setView(b).setKeyboard(false).create();
        s[0].show();
    }
}
