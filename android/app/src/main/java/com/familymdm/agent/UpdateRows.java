package com.familymdm.agent;

import android.content.Context;
import android.graphics.drawable.Drawable;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.HashMap;
import java.util.Map;

/**
 * One app in the list of updates: its icon, its name, how big the update is or how far it has got, and at the end what can be done: Update, Ask,
 * stop, try again, or a tick once it is done. A row changes in place, so a long list stays still while one app is being updated.
 */
final class UpdateRows {
    private UpdateRows() {}

    interface Actions {
        void update(String pkg, String label);

        void cancel(String pkg);

        /** An app they may not update themselves: ask the parent (or Abe) instead. */
        void ask(String pkg, String label);
    }

    private static final Map<String, Drawable> icons = new HashMap<>();

    /** The app's icon, loaded once per app (not on every redraw). */
    static Drawable icon(Context c, String pkg) {
        if (!icons.containsKey(pkg)) icons.put(pkg, UpdateWatch.iconOf(c, pkg));
        return icons.get(pkg);
    }

    /** What a row is made of, kept on the row. */
    private static final class Parts {
        AppUpdates.App app;
        Actions actions;
        TextView line, button;
        ImageView sign;
        Ui.Bar bar;
    }

    static View row(Context c, AppUpdates.App app, Actions actions) {
        Theme t = Ui.th(c);
        Parts p = new Parts();
        p.app = app;
        p.actions = actions;
        LinearLayout end = new LinearLayout(c);
        end.setGravity(Gravity.CENTER_VERTICAL | Gravity.END);
        p.button = Ui.small(c, "Update", false, null);
        end.addView(p.button);
        p.sign = Ui.icon(c, R.drawable.ic_close, t.muted);
        int pad = Ui.dp(c, 11);
        p.sign.setPadding(pad, pad, pad, pad);
        LinearLayout.LayoutParams sl = new LinearLayout.LayoutParams(Ui.dp(c, 44), Ui.dp(c, 44));
        sl.rightMargin = -Ui.dp(c, 11); // the sign itself lines up with the edge of the page
        end.addView(p.sign, sl);
        Ui.Row row = Ui.item(c, Ui.appIcon(c, icon(c, app.pkg), false), app.label, " ", end, null);
        LinearLayout words = (LinearLayout) row.getChildAt(1);
        p.line = (TextView) words.getChildAt(1);
        p.line.setFontFeatureSettings("tnum");
        p.bar = new Ui.Bar(c, 5, t.data, t.surfaceHigh);
        LinearLayout.LayoutParams bl = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        bl.topMargin = Ui.dp(c, 8);
        words.addView(p.bar, bl);
        row.setTag(p);
        refresh(row);
        return row;
    }

    /** Shows how this app is doing now. */
    static void refresh(View row) {
        final Parts p = (Parts) row.getTag();
        Context c = row.getContext();
        Theme t = Ui.th(c);
        final String pkg = p.app.pkg, label = p.app.label;
        UpdateQueue.Item it = UpdateQueue.get(pkg);
        UpdateQueue.State st = it != null ? it.state : AppUpdates.finished(pkg) ? UpdateQueue.State.DONE : null;
        long all = it != null && it.total > 0 ? it.total : p.app.size;
        String size = all > 0 ? mb(all) : "";

        boolean running = st == UpdateQueue.State.WAITING || st == UpdateQueue.State.DOWNLOADING || st == UpdateQueue.State.INSTALLING;
        p.bar.setVisibility(running ? View.VISIBLE : View.GONE);
        p.line.setTextColor(st == UpdateQueue.State.FAILED ? t.warn : t.muted);
        p.line.setMaxLines(st == UpdateQueue.State.FAILED ? 4 : 2);
        if (st == null) {
            boolean asked = !p.app.mine && System.currentTimeMillis() - Agent.prefs(c).getLong("askedUpdate." + pkg, 0) < 24 * 3600_000L;
            p.line.setText(p.app.mine ? (size.isEmpty() ? "New version" : size) : asked ? "Asked, waiting for your parent" : "Your parent decides on this one");
            if (asked) sign(p, R.drawable.ic_schedule_tile, t.warn, null, null);
            else button(p, p.app.mine ? "Update" : "Ask", v -> {
                if (p.app.mine) p.actions.update(pkg, label);
                else p.actions.ask(pkg, label);
            });
            return;
        }
        switch (st) {
            case WAITING:
                p.line.setText(size.isEmpty() ? "Waiting its turn" : "Waiting its turn, " + size);
                p.bar.set(0f, false);
                sign(p, R.drawable.ic_close, t.muted, "Stop", v -> p.actions.cancel(pkg));
                break;
            case DOWNLOADING:
                p.line.setText(it.total > 0 ? of(it.done, it.total) : "Starting…");
                p.bar.set(it.total > 0 ? it.fraction() : -1f, true);
                sign(p, R.drawable.ic_close, t.muted, "Stop", v -> p.actions.cancel(pkg));
                break;
            case INSTALLING: // Android is installing it now: that can't be stopped
                p.line.setText("Installing…");
                p.bar.set(-1f, false);
                p.button.setVisibility(View.GONE);
                p.sign.setVisibility(View.INVISIBLE);
                break;
            case DONE:
                p.line.setText("Updated");
                sign(p, R.drawable.ic_check, t.good, null, null);
                break;
            default:
                p.line.setText(it.error == null ? "It didn't update" : "It didn't update: " + it.error);
                button(p, "Try again", v -> p.actions.update(pkg, label));
        }
    }

    private static void button(Parts p, String text, View.OnClickListener l) {
        p.sign.setVisibility(View.GONE);
        p.button.setVisibility(View.VISIBLE);
        p.button.setText(text);
        p.button.setOnClickListener(l);
    }

    private static void sign(Parts p, int icon, int color, String what, View.OnClickListener l) {
        p.button.setVisibility(View.GONE);
        p.sign.setVisibility(View.VISIBLE);
        p.sign.setImageResource(icon);
        p.sign.setColorFilter(color);
        p.sign.setContentDescription(what);
        p.sign.setBackground(l == null ? null : Ui.press(p.sign.getContext(), 0, 22));
        p.sign.setOnClickListener(l);
        p.sign.setClickable(l != null);
    }

    static String mb(long bytes) {
        double m = bytes / (1024.0 * 1024.0);
        return m >= 10 ? Math.round(m) + " MB" : String.format(java.util.Locale.US, "%.1f MB", m);
    }

    /** "34 of 121 MB". */
    static String of(long done, long total) {
        double d = done / (1024.0 * 1024.0), all = total / (1024.0 * 1024.0);
        return (all >= 10 ? Math.round(d) + " of " + Math.round(all) : String.format(java.util.Locale.US, "%.1f of %.1f", d, all)) + " MB";
    }
}
