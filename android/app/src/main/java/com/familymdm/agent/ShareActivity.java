package com.familymdm.agent;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.widget.EditText;
import android.widget.LinearLayout;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * "Ask my parent" in the share menu of every app: a link (or a YouTube video) becomes a request to open it, an app from the Play Store a request for
 * that app, and any other words a message. One pop-up, one press, and the person is back where they were.
 */
public class ShareActivity extends Activity {
    private static final Pattern LINK = Pattern.compile("https?://[^\\s<>\"]+", Pattern.CASE_INSENSITIVE);

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        String text = getIntent() == null ? null : getIntent().getStringExtra(Intent.EXTRA_TEXT);
        if (text == null || text.trim().isEmpty()) {
            finish();
            return;
        }
        if (!Agent.enrolled(this)) {
            Say.it(this, "There is no dashboard to ask on this phone.", true);
            finish();
            return;
        }
        Matcher m = LINK.matcher(text);
        final String link = m.find() ? m.group() : null;
        final Uri u = link == null ? null : Uri.parse(link);
        final String app = u != null && "play.google.com".equals(u.getHost()) && "/store/apps/details".equals(u.getPath()) ? u.getQueryParameter("id") : null;
        if (app != null && UserActivity.menuOn(this, "app")) askApp(app, text, link);
        else if (link != null && UserActivity.menuOn(this, "site")) askLink(link, u);
        else if (UserActivity.menuOn(this, "message")) message(text.trim());
        else {
            Say.it(this, "Your parent doesn't take requests from here.", true);
            finish();
        }
    }

    private void askApp(final String pkg, String text, String link) {
        // "Check out Chess on Google Play!" is what the Play Store writes; its title is in the subject on some phones.
        Matcher n = Pattern.compile("(?i)check out \"?(.{2,60}?)\"?(?: on google play|!|$)").matcher(text);
        final String name = n.find() ? n.group(1) : pkg;
        done(Ui.alertDialog(this).setTitle("Ask for " + name + "?").setMessage("Your parent gets your request, and you get a notification with the answer.")
                .setPositiveButton("Ask", (d, w) -> sent(() -> Agent.addAppRequest(this, "storeapp", pkg, name), name)));
    }

    private void askLink(final String link, Uri u) {
        String host = u.getHost() == null ? link : u.getHost().replaceFirst("^(www|m)\\.", "");
        final int[] minutes = {60};
        done(Ui.alertDialog(this).setTitle("Ask to open this?").setMessage(host + (u.getPath() == null || u.getPath().length() < 2 ? "" : u.getPath())).setView(Requests.timeChips(this, minutes))
                .setPositiveButton("Ask", (d, w) -> sent(() -> Agent.addSiteRequest(this, link, null, Requests.minutesOf(minutes[0])), host)));
    }

    private void message(String text) {
        final EditText words = Ui.field(this, "Write your message");
        words.setSingleLine(false);
        words.setMaxLines(6);
        words.setText(text.length() > 500 ? text.substring(0, 500) : text);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        Ui.add(box, words, 0);
        done(Ui.alertDialog(this).setTitle("Send this to your parent?").setView(box).setKeyboard(false).setPositiveButton("Send", (d, w) -> {
            String s = words.getText().toString().trim();
            if (!s.isEmpty()) sent(() -> {
                AdminMessages.add(this, s, null);
                Agent.addMessage(this, s);
            }, null);
        }));
    }

    private void sent(Runnable send, String what) {
        send.run();
        AgentService.requestSync();
        Say.it(this, what == null ? "Sent to your parent." : "Asked for " + what + ". You get a notification with the answer.", true);
    }

    private void done(Sheet.Builder sheet) {
        sheet.setNegativeButton("Cancel", null).setOnDismissListener(d -> {
            finish();
            overridePendingTransition(0, 0);
        }).show();
    }
}
