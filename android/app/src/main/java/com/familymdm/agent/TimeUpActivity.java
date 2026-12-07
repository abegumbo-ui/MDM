package com.familymdm.agent;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

/**
 * "Your time is up": shown full screen, in LockGuard's look, when a site's daily allowance is used up and it is opened again
 * (YouTube in the YouTube app, Morphe YouTube or any browser; any other site with an allowance in a browser). The app behind it
 * has already been sent to the home screen. A button asks the parent for more time; OK closes it.
 */
public class TimeUpActivity extends Activity {
    static void show(Context c, String host) {
        try {
            c.startActivity(new Intent(c, TimeUpActivity.class).putExtra("host", host)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP));
        } catch (Exception e) {
            Toast.makeText(c.getApplicationContext(), "Your time is up for today. Please ask a parent to give more.", Toast.LENGTH_LONG).show();
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        String host = getIntent().getStringExtra("host");
        boolean youtube = host != null && (host.equals("youtube.com") || host.endsWith(".youtube.com")) && !host.equals("music.youtube.com");
        String key = host == null ? null : SiteTime.keyFor(this, host);
        int minutes = key == null ? 0 : SiteTime.limits(this).optInt(key, 0);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        int pad = Ui.dp(this, 32);
        root.setPadding(pad, pad, pad, pad);
        root.setBackgroundColor(Ui.color(this, R.color.m3_surface));

        android.widget.ImageView logo = Ui.logoView(this);
        if (logo != null) Ui.add(root, logo, 0);

        TextView icon = new TextView(this);
        icon.setText("⏰");
        icon.setTextSize(56);
        icon.setGravity(Gravity.CENTER);
        Ui.add(root, icon, 8);

        TextView title = Ui.headline(this, youtube ? "Your YouTube time is up" : "Your time is up");
        title.setGravity(Gravity.CENTER);
        Ui.add(root, title, 12);

        TextView ask = Ui.body(this, "Please ask a parent to give more.", false);
        ask.setTextSize(20);
        ask.setGravity(Gravity.CENTER);
        Ui.add(root, ask, 12);

        String what = youtube ? "YouTube" : (key != null ? key : "this site");
        TextView detail = Ui.body(this, (minutes > 0 ? "Today's " + SiteTime.words(minutes) + " on " + what + " is used up." : "Today's time on " + what + " is used up.")
                + " It opens again tomorrow.", true);
        detail.setGravity(Gravity.CENTER);
        Ui.add(root, detail, 8);

        if (!Agent.standalone(this) && Agent.prefs(this).getString("token", null) != null) {
            Ui.add(root, Ui.button(this, "Ask for more time", Ui.FILLED, v -> {
                if (Chores.any(this)) { // "I did a chore" or a plain ask
                    Chores.ask(this, true);
                    return;
                }
                Agent.addAppRequest(this, "time", null, null);
                AgentService.requestSync();
                Toast.makeText(this, "Sent. " + what + " opens again if a parent gives more time.", Toast.LENGTH_LONG).show();
                finish();
            }), 28);
        }
        Ui.add(root, Ui.button(this, "OK", Ui.OUTLINED, v -> finish()), 8);
        setContentView(root);
    }
}
