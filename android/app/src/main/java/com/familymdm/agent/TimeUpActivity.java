package com.familymdm.agent;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;

/**
 * "Your time is up": shown full screen, in LockGuard's look, when a site's daily allowance is used up and it is opened again
 * (YouTube in the YouTube app, Morphe YouTube or any browser; any other site with an allowance in a browser). The app behind it
 * has already been sent to the home screen. A button asks the parent for more time; OK closes it.
 */
public class TimeUpActivity extends Screen {
    static void show(Context c, String host) {
        try {
            c.startActivity(new Intent(c, TimeUpActivity.class).putExtra("host", host)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP));
        } catch (Exception e) {
            Say.it(c.getApplicationContext(), "Your time is up for today. Please ask a parent to give more.", true);
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        String host = getIntent().getStringExtra("host");
        boolean youtube = host != null && (host.equals("youtube.com") || host.endsWith(".youtube.com")) && !host.equals("music.youtube.com");
        String key = host == null ? null : SiteTime.keyFor(this, host);
        int minutes = key == null ? 0 : SiteTime.limits(this).optInt(key, 0);

        final String what = youtube ? "YouTube" : key != null ? key : "this site";
        Stage s = Stage.state(this, Ui.th(this).heroWarn).icon(R.drawable.ic_hourglass);
        s.title("Time's up for " + what);
        s.text((minutes > 0 ? "Today's " + SiteTime.words(minutes) + " are used up." : "Today's time is used up.") + " It opens again tomorrow, or when your parent gives more time.");
        if (!Agent.standalone(this) && Agent.prefs(this).getString("token", null) != null) {
            s.main("Ask for more time", v -> {
                if (Chores.any(this)) { // "I did a chore" or a plain ask
                    Chores.ask(this, true);
                    return;
                }
                Agent.addAppRequest(this, "time", null, null);
                AgentService.requestSync();
                Say.it(this, "Sent. It opens again if your parent gives more time.", true);
                finish();
            });
            s.quiet("Close", v -> finish());
        } else s.main("OK", v -> finish());
        s.show();
    }
}
