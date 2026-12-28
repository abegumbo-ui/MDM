package com.familymdm.agent;

import android.app.Activity;
import android.content.Context;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

/**
 * LockGuard's own update, the first row of the Updates page: it looks by itself, says plainly whether there is a newer version, and with
 * automatic updates on puts it in at once; without them, when Update is pressed. The state lives here, not on the page, so leaving it and coming back shows the same download.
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

    private static volatile Class<?> showing;

    /** A page of LockGuard that shows the update is in front (null: it was left, so nothing opens over what they do next). */
    static void showing(Context c, Class<?> page) {
        showing = page;
        if (page == null) Agent.prefs(c).edit().remove("reopenUpdatesAt").apply();
        else if (state == DOWNLOADING || state == INSTALLING) Agent.prefs(c).edit().putLong("reopenUpdatesAt", System.currentTimeMillis()).putBoolean("reopenHome", page == MainActivity.class).apply();
    }

    static boolean ready() {
        return state == READY;
    }

    /** The newest version there is, once looked up. */
    static int newest() {
        return theirs;
    }

    static ImageView icon(Context c) {
        try {
            return Ui.appIcon(c, c.getPackageManager().getApplicationIcon(c.getPackageName()), false);
        } catch (Exception e) {
            return Ui.appIcon(c, null, false);
        }
    }

    /** Told (on the main thread) when anything changes; Home shows a row when a new version is ready. */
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
                if (state == READY && Updater.byItself(app, theirs)) {
                    start(app);
                    return;
                }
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
                // Whoever is looking at it gets the page they were on back.
                if (showing != null) Agent.prefs(app).edit().putLong("reopenUpdatesAt", System.currentTimeMillis()).putBoolean("reopenHome", showing == MainActivity.class).apply();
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

    /** LockGuard's icon and name, what is going on in one line, and at the end a button, a tick, or a circle going round while it looks. */
    static View row(Activity a) {
        Theme t = Ui.th(a);
        LinearLayout end = new LinearLayout(a);
        end.setGravity(Gravity.CENTER_VERTICAL | Gravity.END);
        TextView go = Ui.small(a, "Update", true, v -> {
            if (state == READY) start(a);
            else check(a, true);
        });
        end.addView(go);
        ImageView tick = Ui.icon(a, R.drawable.ic_check, t.good);
        end.addView(tick, new LinearLayout.LayoutParams(Ui.dp(a, 22), Ui.dp(a, 22)));
        Ui.Spin spin = new Ui.Spin(a, t.muted);
        end.addView(spin, new LinearLayout.LayoutParams(Ui.dp(a, 20), Ui.dp(a, 20)));
        Ui.Row row = Ui.item(a, icon(a), "LockGuard", " ", end, null);
        LinearLayout words = (LinearLayout) row.getChildAt(1);
        TextView line = (TextView) words.getChildAt(1);
        line.setFontFeatureSettings("tnum");
        line.setMaxLines(3);
        Ui.Bar bar = new Ui.Bar(a, 5, t.data, t.surfaceHigh);
        LinearLayout.LayoutParams bl = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        bl.topMargin = Ui.dp(a, 8);
        words.addView(bar, bl);
        Runnable draw = () -> {
            int mine = Updater.currentBuild(a);
            line.setTextColor(state == FAILED ? t.error : t.muted);
            line.setText(state == READY ? "Version " + theirs + " is ready"
                    : state == DOWNLOADING ? (total > 0 ? UpdateRows.of(got, total) : "Starting…")
                    : state == INSTALLING ? "Installing. LockGuard closes for a moment and opens here again."
                    : state == FAILED ? problem
                    : state == CURRENT ? "Up to date, version " + mine
                    : "Version " + mine);
            boolean moving = state == DOWNLOADING || state == INSTALLING;
            bar.setVisibility(moving ? View.VISIBLE : View.GONE);
            if (moving) bar.set(state == DOWNLOADING && total > 0 ? (float) got / total : -1f, true);
            go.setVisibility(state == READY || state == FAILED ? View.VISIBLE : View.GONE);
            go.setText(state == READY ? "Update" : "Try again");
            tick.setVisibility(state == CURRENT ? View.VISIBLE : View.GONE);
            spin.setVisibility(state == IDLE || state == CHECKING ? View.VISIBLE : View.GONE);
        };
        screen = draw;
        row.addOnAttachStateChangeListener(new View.OnAttachStateChangeListener() {
            @Override
            public void onViewAttachedToWindow(View v) {
                screen = draw;
            }

            @Override
            public void onViewDetachedFromWindow(View v) {
                if (screen == draw) screen = null;
            }
        });
        draw.run();
        return row;
    }
}
