package com.familymdm.agent;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.drawable.Drawable;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

/**
 * Shown full screen, in LockGuard's look, when a closed app is opened: "X is blocked", with an appeal: ask to open it,
 * send a message saying why, or use a code. The parent can switch the appeal off on the dashboard (policy blockAppeal);
 * then the old short "keeps stopping" box is shown instead.
 */
public class AppBlockedActivity extends Activity {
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
            String[] names = {"Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"};
            org.json.JSONArray d = w.optJSONArray("days");
            StringBuilder days = new StringBuilder();
            boolean all = d != null && d.length() >= 7;
            for (int i = 0; !all && d != null && i < d.length(); i++) {
                int n = d.optInt(i, -1);
                if (n >= 0 && n < 7) days.append(days.length() == 0 ? "" : ", ").append(names[n]);
            }
            return "from " + clock12(w.optString("from")) + " to " + clock12(w.optString("to"))
                    + (all || days.length() == 0 ? " every day" : " on " + days);
        } catch (Exception e) {
            return null;
        }
    }

    static String clock12(String hhmm) {
        try {
            String[] p = hhmm.split(":");
            int h = Integer.parseInt(p[0].trim()), m = Integer.parseInt(p[1].trim());
            return (h % 12 == 0 ? 12 : h % 12) + ":" + (m < 10 ? "0" : "") + m + (h < 12 ? " AM" : " PM");
        } catch (Exception e) {
            return hhmm;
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

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER); // in the middle of the screen
        int pad = Ui.dp(this, 28);
        root.setPadding(pad, pad, pad, Ui.dp(this, 56));

        JSONObject look = look(this, pkg);
        int tint = 0;
        try {
            if (!look.optString("color").isEmpty()) tint = android.graphics.Color.parseColor(look.optString("color"));
        } catch (Exception ignored) {
        }
        String picture = look.optString("icon");
        Drawable d = pkg == null || !picture.isEmpty() ? null : MyAppsActivity.iconOf(getPackageManager(), pkg);
        if (!picture.isEmpty() && !"none".equals(picture)) {
            TextView emoji = new TextView(this);
            emoji.setText(picture);
            emoji.setTextSize(56);
            root.addView(emoji, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        }
        if (d != null) {
            ImageView icon = new ImageView(this);
            icon.setImageDrawable(d);
            // The app's icon with a small lock on its corner.
            android.widget.FrameLayout box = new android.widget.FrameLayout(this);
            box.addView(icon, new android.widget.FrameLayout.LayoutParams(Ui.dp(this, 84), Ui.dp(this, 84)));
            ImageView lock = Ui.icon(this, R.drawable.ic_lock_tile, Ui.th(this).text);
            lock.setPadding(Ui.dp(this, 7), Ui.dp(this, 7), Ui.dp(this, 7), Ui.dp(this, 7));
            lock.setBackground(Ui.shape(Ui.th(this).surfaceHigh, Ui.dp(this, 17), Ui.th(this).bg, Ui.dp(this, 3)));
            box.addView(lock, new android.widget.FrameLayout.LayoutParams(Ui.dp(this, 36), Ui.dp(this, 36), Gravity.BOTTOM | Gravity.END));
            root.addView(box, new LinearLayout.LayoutParams(Ui.dp(this, 94), Ui.dp(this, 90)));
        }
        TextView title = Ui.headline(this, !look.optString("title").isEmpty() ? look.optString("title").replace("{app}", label) : label + (pkg != null && Protection.scheduleLocked(this, pkg) ? " is locked" : " is blocked"));
        title.setGravity(Gravity.CENTER);
        Ui.add(root, title, 22);
        String own = parentMessage(this, pkg);
        String hours = pkg == null ? null : hoursText(this, pkg);
        boolean usedUp = hours == null && pkg != null && Protection.scheduleLocked(this, pkg);
        TextView sub = Ui.body(this, own != null ? own
                : hours != null ? "This app is locked right now. You can only use it " + hours + "."
                : usedUp ? "You used all of today's time for this app. It opens again tomorrow, or you can ask for more time."
                : "Your parent closed this app on this phone. If you need it, you can ask them.", true);
        sub.setTextSize(15);
        sub.setGravity(Gravity.CENTER);
        Ui.add(root, sub, 8);

        boolean canAsk = online && pkg != null && !look.optBoolean("noAsk", false);
        boolean canCode = pkg != null && UserActivity.menuOn(this, "codes") && !look.optBoolean("noCode", false);
        if (canAsk) {
            // One box and one button: with a few words written they go along with the request, without any it asks for how long.
            EditText why = Ui.field(this, "Why do you need it? (optional)");
            Ui.add(root, why, 28);
            android.widget.Button askButton = Ui.button(this, MyAppsActivity.asked(this, pkg) ? "Ask again" : "Ask to open it", Ui.FILLED, v -> {
                String text = why.getText().toString().trim();
                if (text.isEmpty()) {
                    MyAppsActivity.ask(this, pkg, label, this::leave);
                    return;
                }
                String msg = "About " + label + ": " + text;
                AdminMessages.add(this, msg, null);
                Agent.addMessage(this, msg);
                Agent.addAppRequest(this, "app", pkg, label, 0);
                Agent.prefs(this).edit().putLong("askedApp." + pkg, System.currentTimeMillis()).apply();
                AgentService.requestSync();
                Say.it(this, "Sent to your parent. You get a notification with the answer.", true);
                leave();
            });
            if (tint != 0) {
                askButton.setBackground(Ui.shape(tint, Ui.dp(this, Ui.th(this).buttonRadius), 0, 0));
                askButton.setTextColor(0xFFFFFFFF);
            }
            Ui.add(root, askButton, 12);
        }
        java.util.List<android.widget.Button> small = new java.util.ArrayList<>();
        if (canCode) small.add(Ui.button(this, "I have a code", Ui.TONAL, v -> MyAppsActivity.code(this, pkg, label, this::finish)));
        small.add(Ui.button(this, canAsk ? "Close" : "OK", Ui.TONAL, v -> leave()));
        Ui.add(root, Ui.buttonPairs(this, small), canAsk ? 12 : 28);

        android.widget.ScrollView scroll = new android.widget.ScrollView(this);
        scroll.setFillViewport(true);
        scroll.addView(root);
        scroll.setBackgroundColor(Ui.th(this).bg);
        setContentView(scroll);
    }
}
