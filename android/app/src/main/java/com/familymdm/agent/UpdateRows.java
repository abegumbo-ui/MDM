package com.familymdm.agent;

import android.animation.ValueAnimator;
import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.animation.LinearInterpolator;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.HashMap;
import java.util.Map;

/**
 * One app in the update list, drawn like the Play Store's own Downloads screen: the icon with a
 * progress ring round it, the size and "12% of 34.8 MB", and on the right Update, X (cancel) or
 * retry. Rows update in place (no rebuilding the whole screen), so a long list stays smooth.
 */
final class UpdateRows {
    private UpdateRows() {}

    interface Actions {
        void update(String pkg, String label);

        void cancel(String pkg);

        /** An app they may not update themselves: ask the parent (or Abe) instead. */
        default void ask(String pkg, String label) {}
    }

    /** A circle round the icon: a full faint track, plus an arc for the progress (spins when unknown). */
    static final class Ring extends View {
        private final Paint track = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint arc = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final RectF box = new RectF();
        private float fraction = -1f; // -1 = no ring, 0 = spinning (waiting / installing)
        private float spin;
        private ValueAnimator anim;

        Ring(Context c) {
            super(c);
            float w = Ui.dp(c, 3);
            track.setStyle(Paint.Style.STROKE);
            track.setStrokeWidth(w);
            track.setColor(Ui.th(c).outline);
            arc.setStyle(Paint.Style.STROKE);
            arc.setStrokeWidth(w);
            arc.setStrokeCap(Paint.Cap.ROUND);
            arc.setColor(Ui.th(c).accent);
        }

        void set(float f) {
            fraction = f;
            boolean spinning = f == 0f;
            if (spinning && anim == null) {
                anim = ValueAnimator.ofFloat(0f, 360f);
                anim.setDuration(1100);
                anim.setRepeatCount(ValueAnimator.INFINITE);
                anim.setInterpolator(new LinearInterpolator());
                anim.addUpdateListener(a -> {
                    spin = (float) a.getAnimatedValue();
                    invalidate();
                });
                anim.start();
            } else if (!spinning && anim != null) {
                anim.cancel();
                anim = null;
            }
            setVisibility(f < 0f ? INVISIBLE : VISIBLE);
            invalidate();
        }

        @Override
        protected void onDetachedFromWindow() {
            super.onDetachedFromWindow();
            if (anim != null) {
                anim.cancel();
                anim = null;
            }
        }

        @Override
        protected void onDraw(Canvas canvas) {
            if (fraction < 0f) return;
            float inset = track.getStrokeWidth();
            box.set(inset, inset, getWidth() - inset, getHeight() - inset);
            canvas.drawOval(box, track);
            if (fraction == 0f) canvas.drawArc(box, spin - 90f, 70f, false, arc);
            else canvas.drawArc(box, -90f, 360f * Math.max(0.02f, fraction), false, arc);
        }
    }

    private static final Map<String, Drawable> icons = new HashMap<>();

    /** The app's icon, loaded once per app (not on every redraw). */
    static Drawable icon(Context c, String pkg) {
        if (!icons.containsKey(pkg)) icons.put(pkg, UpdateWatch.iconOf(c, pkg));
        return icons.get(pkg);
    }

    /** Builds a row; call {@link #refresh} on it whenever the queue changes. */
    static LinearLayout row(Context c, String pkg, String label, long size, Actions actions) {
        return row(c, pkg, label, size, actions, false);
    }

    /** locked: they may not update it themselves; the row is grayed and its button is Ask. */
    static LinearLayout row(Context c, String pkg, String label, long size, Actions actions, boolean locked) {
        LinearLayout row = new LinearLayout(c);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        int pad = Ui.dp(c, 12);
        row.setPadding(pad, pad, Ui.dp(c, 8), pad);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Ui.th(c).surface);
        bg.setCornerRadius(Ui.dp(c, Ui.th(c).radius));
        if (Ui.th(c).light) bg.setStroke(1, Ui.th(c).outline);
        row.setBackground(bg);

        // icon inside its ring
        FrameLayout iconBox = new FrameLayout(c);
        Ring ring = new Ring(c);
        ring.setTag("ring");
        iconBox.addView(ring, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        ImageView iv = new ImageView(c);
        Drawable d = icon(c, pkg);
        if (d != null) iv.setImageDrawable(d);
        else {
            iv.setImageResource(R.drawable.ic_apps_tile);
            iv.setColorFilter(Ui.th(c).muted);
        }
        int iconSize = Ui.dp(c, 40);
        FrameLayout.LayoutParams ilp = new FrameLayout.LayoutParams(iconSize, iconSize, Gravity.CENTER);
        iconBox.addView(iv, ilp);
        row.addView(iconBox, new LinearLayout.LayoutParams(Ui.dp(c, 56), Ui.dp(c, 56)));

        // name + status line
        LinearLayout words = new LinearLayout(c);
        words.setOrientation(LinearLayout.VERTICAL);
        TextView title = Ui.body(c, label, false);
        title.setTextSize(16);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setSingleLine(true);
        title.setEllipsize(TextUtils.TruncateAt.END);
        words.addView(title);
        LinearLayout status = new LinearLayout(c);
        status.setOrientation(LinearLayout.HORIZONTAL);
        status.setGravity(Gravity.CENTER_VERTICAL);
        ImageView warn = new ImageView(c);
        warn.setTag("warn");
        warn.setImageResource(R.drawable.ic_warn_small);
        warn.setImageTintList(ColorStateList.valueOf(Ui.th(c).warn));
        LinearLayout.LayoutParams wlp = new LinearLayout.LayoutParams(Ui.dp(c, 16), Ui.dp(c, 16));
        wlp.rightMargin = Ui.dp(c, 6);
        status.addView(warn, wlp);
        TextView sizeText = Ui.body(c, size > 0 ? mb(size) : "", true);
        sizeText.setTag("size");
        sizeText.setTextSize(13);
        sizeText.setSingleLine(true);
        status.addView(sizeText);
        TextView pill = Ui.body(c, "", true);
        pill.setTag("pill");
        pill.setTextSize(13);
        pill.setSingleLine(true);
        pill.setEllipsize(TextUtils.TruncateAt.END);
        int ph = Ui.dp(c, 8), pv = Ui.dp(c, 2);
        pill.setPadding(ph, pv, ph, pv);
        GradientDrawable pbg = new GradientDrawable();
        pbg.setColor(Ui.th(c).surfaceHigh);
        pbg.setCornerRadius(Ui.dp(c, 10));
        pill.setBackground(pbg);
        LinearLayout.LayoutParams plp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        plp.leftMargin = Ui.dp(c, 8);
        status.addView(pill, plp);
        LinearLayout.LayoutParams slp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        slp.topMargin = Ui.dp(c, 3);
        words.addView(status, slp);
        LinearLayout.LayoutParams wl = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        wl.leftMargin = Ui.dp(c, 12);
        wl.rightMargin = Ui.dp(c, 8);
        row.addView(words, wl);

        // right side: Update button, or a round X / retry / check
        Button update = locked ? Ui.button(c, "Ask", Ui.TONAL, v -> actions.ask(pkg, label)) : Ui.button(c, "Update", Ui.OUTLINED, v -> actions.update(pkg, label));
        if (locked) {
            iv.setAlpha(0.45f);
            title.setAlpha(0.6f);
        }
        update.setTag("update");
        update.setMinWidth(0);
        update.setMinimumWidth(0);
        row.addView(update, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        ImageView side = new ImageView(c);
        side.setTag("side");
        int sp = Ui.dp(c, 10);
        side.setPadding(sp, sp, sp, sp);
        side.setImageTintList(ColorStateList.valueOf(Ui.th(c).text));
        side.setBackgroundResource(android.R.drawable.list_selector_background);
        row.addView(side, new LinearLayout.LayoutParams(Ui.dp(c, 48), Ui.dp(c, 48)));

        row.setTag(R.id.update_row_pkg, pkg);
        row.setTag(R.id.update_row_size, size);
        row.setTag(R.id.update_row_actions, actions);
        if (locked) row.setTag(R.id.update_row_locked, Boolean.TRUE);
        refresh(row);
        return row;
    }

    /** Shows the row's current state from the queue. */
    static void refresh(View rowView) {
        Context c = rowView.getContext();
        String pkg = (String) rowView.getTag(R.id.update_row_pkg);
        long size = (Long) rowView.getTag(R.id.update_row_size);
        Actions actions = (Actions) rowView.getTag(R.id.update_row_actions);
        Ring ring = rowView.findViewWithTag("ring");
        ImageView warn = rowView.findViewWithTag("warn");
        TextView sizeText = rowView.findViewWithTag("size");
        TextView pill = rowView.findViewWithTag("pill");
        Button update = rowView.findViewWithTag("update");
        ImageView side = rowView.findViewWithTag("side");

        UpdateQueue.Item it = UpdateQueue.get(pkg);
        UpdateQueue.State st = it == null ? null : it.state;
        warn.setVisibility(st == UpdateQueue.State.FAILED ? View.VISIBLE : View.GONE);
        sizeText.setTextColor(st == UpdateQueue.State.FAILED ? Ui.th(c).warn : Ui.th(c).muted);
        update.setVisibility(st == null ? View.VISIBLE : View.GONE);
        side.setVisibility(st == null ? View.GONE : View.VISIBLE);
        side.setOnClickListener(null);
        side.setClickable(false);
        pill.setVisibility(View.GONE);
        String sizeLine = size > 0 ? mb(size) : "";
        if (st == null) {
            ring.set(-1f);
            if (Boolean.TRUE.equals(rowView.getTag(R.id.update_row_locked))) {
                boolean asked = System.currentTimeMillis() - Agent.prefs(c).getLong("askedUpdate." + pkg, 0) < 24 * 3600_000L;
                sizeText.setText(asked ? "Asked · waiting for your parent" : "Your parent decides on this update");
                update.setText(asked ? "Asked" : "Ask");
                update.setEnabled(!asked);
                return;
            }
            sizeText.setText(sizeLine.isEmpty() ? "New version ready" : sizeLine);
            return;
        }
        switch (st) {
            case WAITING:
                ring.set(-1f);
                sizeText.setText(sizeLine.isEmpty() ? "Waiting…" : sizeLine);
                pill.setText("Waiting");
                pill.setVisibility(View.VISIBLE);
                cancelButton(side, actions, pkg);
                break;
            case DOWNLOADING: {
                float f = it.fraction();
                ring.set(f < 0 ? 0f : Math.max(0.01f, f));
                long total = it.total > 0 ? it.total : size;
                sizeText.setText(total > 0 ? mb(total) : "");
                if (it.total > 0) {
                    pill.setText(Math.round(f * 100) + "% of " + mbExact(it.total));
                    pill.setVisibility(View.VISIBLE);
                } else {
                    pill.setText("Starting…");
                    pill.setVisibility(View.VISIBLE);
                }
                cancelButton(side, actions, pkg);
                break;
            }
            case INSTALLING:
                ring.set(0f);
                sizeText.setText(sizeLine);
                pill.setText("Installing…");
                pill.setVisibility(View.VISIBLE);
                side.setVisibility(View.INVISIBLE); // Android is installing it now: can't be stopped
                break;
            case DONE:
                ring.set(-1f);
                sizeText.setText("Updated");
                side.setImageResource(R.drawable.ic_check_small);
                side.setImageTintList(ColorStateList.valueOf(Ui.th(c).good));
                break;
            default: // FAILED
                ring.set(-1f);
                sizeText.setText("Couldn't update");
                pill.setText(it.error == null ? "" : it.error);
                pill.setVisibility(it.error == null ? View.GONE : View.VISIBLE);
                side.setImageResource(R.drawable.ic_retry_small);
                side.setImageTintList(ColorStateList.valueOf(Ui.th(c).text));
                side.setClickable(true);
                side.setOnClickListener(v -> actions.update(pkg, it.label));
                side.setContentDescription("Try again");
                break;
        }
    }

    private static void cancelButton(ImageView side, Actions actions, String pkg) {
        side.setImageResource(R.drawable.ic_close_small);
        side.setImageTintList(ColorStateList.valueOf(Ui.th(side.getContext()).text));
        side.setClickable(true);
        side.setOnClickListener(v -> actions.cancel(pkg));
        side.setContentDescription("Cancel");
    }

    static String mb(long bytes) {
        double m = bytes / (1024.0 * 1024.0);
        if (m >= 10) return Math.round(m) + " MB";
        return String.format(java.util.Locale.US, "%.1f MB", m);
    }

    private static String mbExact(long bytes) {
        return String.format(java.util.Locale.US, "%.2f MB", bytes / (1024.0 * 1024.0));
    }
}
