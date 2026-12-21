package com.familymdm.agent;

import android.app.Activity;
import android.content.Context;
import android.content.res.ColorStateList;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import org.json.JSONObject;

/**
 * LockGuard's own update, as one block at the top of the Updates page: it looks by itself, says plainly whether there is a newer version, and
 * updates only when Update is pressed. The state lives here, not in the screen, so leaving the page and coming back shows the same download.
 */
final class SelfUpdate {
    private SelfUpdate() {}

    static final int IDLE = 0, CHECKING = 1, CURRENT = 2, READY = 3, DOWNLOADING = 4, INSTALLING = 5, FAILED = 6;
    private static final long FRESH_MS = 10 * 60_000L;

    private static volatile int state = IDLE, theirs;
    private static volatile long got, total, checkedAt;
    private static volatile String problem = "";
    private static volatile Runnable screen, home;
    private static final android.os.Handler MAIN = new android.os.Handler(android.os.Looper.getMainLooper());

    static boolean ready() {
        return state == READY;
    }

    /** Told (on the main thread) when anything changes; Home uses it for its button. */
    static void onChange(Runnable r) {
        home = r;
    }

    private static void changed() {
        MAIN.post(() -> {
            Runnable a = screen, b = home;
            if (a != null) a.run();
            if (b != null) b.run();
        });
    }

    /** Is there a newer version? Asks at most every 10 minutes unless told to. */
    static void check(Context c, boolean now) {
        if (state == CHECKING || state == DOWNLOADING || state == INSTALLING) return;
        if (!now && (state == CURRENT || state == READY) && System.currentTimeMillis() - checkedAt < FRESH_MS) return;
        final Context app = c.getApplicationContext();
        state = CHECKING;
        changed();
        new Thread(() -> {
            try {
                JSONObject latest = Updater.latest(app);
                theirs = latest == null ? 0 : latest.optInt("versionCode");
                checkedAt = System.currentTimeMillis();
                state = theirs > Updater.currentBuild(app) ? READY : CURRENT;
            } catch (Exception e) {
                problem = "Couldn't look for a new version. Check the internet and try again.";
                state = FAILED;
            }
            changed();
        }, "self-update-check").start();
    }

    static void start(Context c) {
        if (state == DOWNLOADING || state == INSTALLING) return;
        final Context app = c.getApplicationContext();
        got = total = 0;
        state = DOWNLOADING;
        changed();
        new Thread(() -> {
            try {
                // BootReceiver opens this page again once the new version is in place.
                Agent.prefs(app).edit().putLong("reopenUpdatesAt", System.currentTimeMillis()).apply();
                Updater.update(app, false, (g, t) -> {
                    got = g;
                    total = t;
                    changed();
                });
                state = INSTALLING;
            } catch (Exception e) {
                Agent.prefs(app).edit().remove("reopenUpdatesAt").apply();
                problem = "The update didn't download. Check the internet and try again.";
                state = FAILED;
            }
            changed();
        }, "self-update").start();
    }

    /** The block: LockGuard's icon and name, what is going on in one line, one button, and a bar only while something is downloading. */
    static void addTo(Activity a, LinearLayout root) {
        LinearLayout card = Ui.card(a, root);
        LinearLayout row = new LinearLayout(a);
        row.setGravity(Gravity.CENTER_VERTICAL);
        ImageView icon = new ImageView(a);
        icon.setImageResource(R.drawable.ic_shield);
        icon.setColorFilter(Ui.th(a).accent);
        row.addView(icon, new LinearLayout.LayoutParams(Ui.dp(a, 32), Ui.dp(a, 32)));
        LinearLayout words = new LinearLayout(a);
        words.setOrientation(LinearLayout.VERTICAL);
        words.setPadding(Ui.dp(a, 14), 0, Ui.dp(a, 10), 0);
        words.addView(Ui.titleText(a, "LockGuard"));
        TextView line = Ui.body(a, "", true);
        words.addView(line);
        row.addView(words, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        card.addView(row);
        ProgressBar bar = new ProgressBar(a, null, android.R.attr.progressBarStyleHorizontal);
        bar.setMax(1000);
        bar.setProgressTintList(ColorStateList.valueOf(Ui.th(a).accent));
        bar.setIndeterminateTintList(ColorStateList.valueOf(Ui.th(a).accent));
        Ui.add(card, bar, 12);
        Button go = Ui.button(a, "Update", Ui.FILLED, v -> {
            if (state == READY) start(a);
            else check(a, true);
        });
        Ui.add(card, go, 12);
        Runnable draw = () -> {
            int mine = Updater.currentBuild(a);
            line.setTextColor(state == FAILED ? Ui.th(a).error : Ui.th(a).muted);
            line.setText(state == READY ? "Version " + theirs + " is ready. You have " + mine + "."
                    : state == DOWNLOADING ? (total > 0 ? "Downloading version " + theirs + " · " + Math.round(got * 100.0 / total) + "% of " + Math.round(total / 1048576.0) + " MB" : "Starting the download…")
                    : state == INSTALLING ? "Installing. LockGuard closes for a moment and opens again here."
                    : state == FAILED ? problem
                    : state == CURRENT ? "Up to date · version " + mine
                    : "Looking for a new version…");
            boolean bars = state == DOWNLOADING || state == INSTALLING;
            bar.setVisibility(bars ? View.VISIBLE : View.GONE);
            bar.setIndeterminate(state == INSTALLING || total <= 0);
            if (total > 0) bar.setProgress((int) (got * 1000 / total));
            go.setVisibility(state == READY || state == FAILED ? View.VISIBLE : View.GONE);
            go.setText(state == READY ? "Update" : "Try again");
        };
        screen = draw;
        card.addOnAttachStateChangeListener(new View.OnAttachStateChangeListener() {
            @Override
            public void onViewAttachedToWindow(View v) {
            }

            @Override
            public void onViewDetachedFromWindow(View v) {
                if (screen == draw) screen = null;
            }
        });
        draw.run();
        check(a, false);
    }
}
