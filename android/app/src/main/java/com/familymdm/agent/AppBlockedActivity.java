package com.familymdm.agent;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.drawable.Drawable;
import android.os.Bundle;
import android.widget.EditText;

import org.json.JSONObject;

/**
 * Shown full screen, in LockGuard's look, when a closed app is opened: "X is blocked", with an appeal: ask to open it,
 * send a message saying why, or use a code. The parent can switch the appeal off on the dashboard (policy blockAppeal);
 * then the old short "keeps stopping" box is shown instead.
 */
public class AppBlockedActivity extends Screen {
    static boolean appealOn(Context c) {
        try {
            return new JSONObject(Agent.prefs(c).getString("policy", "{}")).optBoolean("blockAppeal", true);
        } catch (Exception e) {
            return true;
        }
    }

    /** The parent's own words for this app's blocked screen (or for every app), if they wrote any. */
    static String parentMessage(Context c, String pkg) {
        try {
            JSONObject m = new JSONObject(Agent.prefs(c).getString("policy", "{}")).optJSONObject("blockMessages");
            if (m == null) return null;
            String s = pkg != null ? m.optString(pkg, "") : "";
            if (s.isEmpty()) s = m.optString("*", "");
            return s.isEmpty() ? null : s;
        } catch (Exception e) {
            return null;
        }
    }

    /** The parent's design for this app's block page: its own, on top of the one for every app. {title, color, icon, noAsk, noCode} */
    static JSONObject look(Context c, String pkg) {
        JSONObject out = new JSONObject();
        try {
            JSONObject all = new JSONObject(Agent.prefs(c).getString("policy", "{}")).optJSONObject("blockLooks");
            for (String k : new String[] {"*", pkg == null ? "" : pkg}) {
                JSONObject one = all == null ? null : all.optJSONObject(k);
                if (one == null) continue;
                for (java.util.Iterator<String> it = one.keys(); it.hasNext(); ) {
                    String f = it.next();
                    out.put(f, one.get(f));
                }
            }
        } catch (Exception ignored) {
        }
        return out;
    }

    /** "from 4:00 PM to 6:00 PM on Mon, Tue" when this app has allowed hours and it is outside them, else null. */
    static String hoursText(Context c, String pkg) {
        try {
            if (!Protection.scheduleLocked(c, pkg)) return null;
            JSONObject s = new JSONObject(Agent.prefs(c).getString("policy", "{}")).optJSONObject("schedules");
            JSONObject w = s == null ? null : s.optJSONObject(pkg);
            if (w == null || PolicyApplier.withinSchedule(w)) return null;
            org.json.JSONArray d = w.optJSONArray("days");
            String when = SchedulesActivity.daysText(d);
            return "from " + Ui.clock(c, w.optString("from")) + " to " + Ui.clock(c, w.optString("to")) + ("every day".equals(when) ? " every day" : ", " + when);
        } catch (Exception e) {
            return null;
        }
    }

    static boolean show(Context c, String pkg) {
        try {
            c.startActivity(new Intent(c, AppBlockedActivity.class).putExtra("pkg", pkg)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_NO_ANIMATION));
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /**
     * OK / Back: to the home screen, then close. This page can now come up straight over Android's own "Action not allowed" box (no Home
     * pressed first), and closing it alone would show that box again.
     */
    private void leave() {
        try {
            startActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception ignored) {
        }
        finish();
    }

    @Override
    public void onBackPressed() {
        leave();
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        build();
    }

    @Override
    public void onWindowFocusChanged(boolean has) {
        super.onWindowFocusChanged(has);
        if (has) BlockAccessibilityService.pageIsUp();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        build();
    }

    private void build() {
        final String pkg = getIntent().getStringExtra("pkg");
        String l = pkg == null ? null : MyAppsActivity.labelOf(getPackageManager(), pkg);
        final String label = l == null ? "This app" : l;
        boolean online = !Agent.standalone(this) && Agent.prefs(this).getString("token", null) != null;

        JSONObject look = look(this, pkg);
        Stage s = Stage.plain(this);
        try {
            if (!look.optString("color").isEmpty()) s = Stage.in(this, android.graphics.Color.parseColor(look.optString("color"))); // the parent's own color fills the page
        } catch (Exception ignored) {
        }
        String picture = look.optString("icon");
        Drawable d = pkg == null || !picture.isEmpty() ? null : MyAppsActivity.iconOf(getPackageManager(), pkg);
        if (!picture.isEmpty() && !"none".equals(picture)) s.emoji(picture);
        else if (d != null) s.app(d);
        boolean timed = pkg != null && Protection.scheduleLocked(this, pkg);
        s.title(!look.optString("title").isEmpty() ? look.optString("title").replace("{app}", label) : label + (timed ? " is locked" : " is blocked"));
        String own = parentMessage(this, pkg), hours = pkg == null ? null : hoursText(this, pkg);
        s.text(own != null ? own
                : hours != null ? "It is only open " + hours + "."
                : timed ? "Today's time for this app is used up. It opens again tomorrow, or you can ask for more."
                : "Your parent closed this app. If you need it, ask them.");

        boolean canAsk = online && pkg != null && !look.optBoolean("noAsk", false);
        boolean canCode = pkg != null && UserActivity.menuOn(this, "codes") && !look.optBoolean("noCode", false);
        if (canAsk) {
            // One box and one button: with a few words written they go along with the request, without any it asks for how long.
            EditText why = s.field("Why do you need it?");
            s.main(MyAppsActivity.asked(this, pkg) ? "Ask again" : "Ask to open it", v -> {
                String text = why.getText().toString().trim();
                if (text.isEmpty()) {
                    Agent.prefs(this).edit().remove("askedApp." + pkg).apply(); // "Ask again" really asks again
                    MyAppsActivity.ask(this, pkg, label, this::leave);
                    return;
                }
                String msg = "About " + label + ": " + text;
                AdminMessages.add(this, msg, null);
                Agent.addMessage(this, msg);
                Agent.addAppRequest(this, "app", pkg, label, 0);
                MyAppsActivity.noteAsked(this, pkg);
                AgentService.requestSync();
                Say.it(this, "Sent to your parent. You get a notification with the answer.", true);
                leave();
            });
        }
        if (canCode) s.other("I have a code", v -> MyAppsActivity.code(this, pkg, label, this::finish));
        if (canAsk || canCode) s.quiet("Close", v -> leave());
        else s.main("OK", v -> leave());
        s.show();
    }
}
