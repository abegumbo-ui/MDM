package com.familymdm.agent;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Material 3 look (colors, shapes, type) built by hand, so the agent needs no extra libraries.
 * RULE: the phone can switch between several looks (Theme.java, "Change the look" on Home). Build every new screen and
 * feature from these helpers, or take colors from Ui.color()/Ui.th(); never a fixed color, so it works in every look. */
final class Ui {
    static final int FILLED = 0;
    static final int TONAL = 1;
    static final int OUTLINED = 2;
    static final int DANGER = 3;

    private Ui() {}

    /** Every AlertDialog in the app should be built from this instead of `new AlertDialog.Builder(c)`
     * directly -- passing the theme resource explicitly, rather than relying on the activity theme's
     * android:alertDialogTheme attribute being picked up, is what actually gets the dark/red look on
     * every device (see AppAlertDialogTheme's own comment in themes.xml for why). */
    static android.app.AlertDialog.Builder alertDialog(Context c) {
        return new android.app.AlertDialog.Builder(c, Theme.get(c).dialogStyle);
    }

    static int dp(Context c, int v) {
        return (int) (v * c.getResources().getDisplayMetrics().density + 0.5f);
    }

    /** The color for one of the app's color names, in the look chosen on this phone (Theme). Every screen gets its colors
     * from here or from Theme directly, so all of them follow the look, including screens added later. */
    static int color(Context c, int res) {
        Theme t = Theme.get(c);
        if (t == Theme.CLASSIC) return c.getColor(res);
        if (res == R.color.m3_primary) return t.accent;
        if (res == R.color.m3_on_primary) return t.onAccent;
        if (res == R.color.m3_primary_container) return t.accentContainer;
        if (res == R.color.m3_on_primary_container) return t.onAccentContainer;
        if (res == R.color.m3_secondary_container) return t.surfaceHigh;
        if (res == R.color.m3_on_secondary_container) return t.text;
        if (res == R.color.m3_surface) return t.bg;
        if (res == R.color.m3_surface_container) return t.surface;
        if (res == R.color.m3_surface_container_high) return t.surfaceHigh;
        if (res == R.color.m3_on_surface) return t.text;
        if (res == R.color.m3_on_surface_variant) return t.muted;
        if (res == R.color.m3_outline || res == R.color.m3_outline_variant) return t.outline;
        if (res == R.color.m3_error) return t.error;
        return c.getColor(res);
    }

    static Theme th(Context c) {
        return Theme.get(c);
    }

    /** Touch ripple: light on dark looks, dark on light looks. */
    static int ripple(Context c) {
        return th(c).light ? 0x1A000000 : 0x22FFFFFF;
    }

    /** The small square behind a row's icon: {square color, icon color}. */
    static int[] iconColors(Context c, String key) {
        Theme t = th(c);
        if (t.colorfulCards) return Theme.pastel(key);
        if (t.light) return new int[]{t.accentContainer, t.onAccentContainer};
        return new int[]{t.accent, t.onAccent};
    }

    private static GradientDrawable shape(int fill, int radiusPx, int strokeColor, int strokePx) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(fill);
        g.setCornerRadius(radiusPx);
        if (strokePx > 0) g.setStroke(strokePx, strokeColor);
        return g;
    }

    static void add(LinearLayout parent, View child, int topMarginDp) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(parent.getContext(), topMarginDp);
        parent.addView(child, lp);
    }

    /** The administrator's logo, if one has been downloaded; otherwise null. */
    static ImageView logoView(Context c) {
        try {
            java.io.File f = Agent.logoFile(c);
            if (!f.exists()) return null;
            Bitmap bmp = BitmapFactory.decodeFile(f.getPath());
            if (bmp == null) return null;
            ImageView iv = new ImageView(c);
            iv.setImageBitmap(bmp);
            iv.setAdjustViewBounds(true);
            iv.setMaxHeight(dp(c, 96));
            iv.setScaleType(ImageView.ScaleType.FIT_CENTER);
            return iv;
        } catch (Exception e) {
            return null;
        }
    }

    static LinearLayout card(Context c, LinearLayout parent) {
        LinearLayout box = new LinearLayout(c);
        box.setOrientation(LinearLayout.VERTICAL);
        int pad = dp(c, 18);
        box.setPadding(pad, pad, pad, pad);
        box.setBackground(shape(th(c).surface, dp(c, th(c).radius + 4), th(c).light ? th(c).outline : 0, th(c).light ? 1 : 0));
        add(parent, box, 14);
        return box;
    }

    static TextView headline(Context c, String text) {
        TextView t = new TextView(c);
        t.setText(text);
        t.setTextSize(28);
        t.setTypeface(th(c).heading);
        t.setTextColor(color(c, R.color.m3_on_surface));
        return t;
    }

    static TextView titleText(Context c, String text) {
        TextView t = new TextView(c);
        t.setText(text);
        t.setTextSize(18);
        t.setTypeface(th(c).heading);
        t.setTextColor(color(c, R.color.m3_on_surface));
        return t;
    }

    static TextView body(Context c, String text, boolean secondary) {
        TextView t = new TextView(c);
        t.setText(text);
        t.setTextSize(14);
        t.setLineSpacing(0f, 1.15f); // a little air between lines, easier to read
        t.setTextColor(color(c, secondary ? R.color.m3_on_surface_variant : R.color.m3_on_surface));
        return t;
    }

    static TextView chip(Context c, String text) {
        TextView t = new TextView(c);
        t.setText(text);
        t.setTextSize(12);
        t.setTextColor(color(c, R.color.m3_on_surface_variant));
        t.setPadding(dp(c, 12), dp(c, 5), dp(c, 12), dp(c, 5));
        t.setBackground(shape(color(c, R.color.m3_surface_container_high), dp(c, 14), 0, 0));
        return t;
    }

    static Button button(Context c, String text, int style, View.OnClickListener l) {
        Button b = new Button(c);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextSize(14);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setStateListAnimator(null);
        b.setElevation(0);
        b.setMinHeight(dp(c, 52));
        b.setMinimumHeight(dp(c, 52));
        b.setPadding(dp(c, 22), 0, dp(c, 22), 0);
        int fill = Color.TRANSPARENT;
        int stroke = 0;
        int strokeColor = 0;
        int textColor;
        switch (style) {
            case FILLED:
                fill = color(c, R.color.m3_primary);
                textColor = color(c, R.color.m3_on_primary);
                break;
            case TONAL:
                fill = color(c, R.color.m3_secondary_container);
                textColor = color(c, R.color.m3_on_secondary_container);
                break;
            case DANGER:
                stroke = dp(c, 1);
                strokeColor = color(c, R.color.m3_error);
                textColor = color(c, R.color.m3_error);
                break;
            default:
                stroke = dp(c, 1);
                strokeColor = color(c, R.color.m3_outline);
                textColor = color(c, R.color.m3_primary);
        }
        Drawable bg = new RippleDrawable(ColorStateList.valueOf(ripple(c)),
                shape(fill, dp(c, th(c).buttonRadius), strokeColor, stroke), null);
        b.setBackground(bg);
        b.setTextColor(textColor);
        b.setOnClickListener(l);
        return b;
    }

    static EditText field(Context c, String hint) {
        EditText e = new EditText(c);
        e.setHint(hint);
        e.setSingleLine(true);
        // Without this, a single-line EditText falls back to the platform's default text size
        // (~18sp) -- fine for a short hint, but a longer one ("Message shown on the phone
        // (optional)") just gets cut off hard against the field's right edge with no ellipsis,
        // looking broken rather than merely small.
        e.setTextSize(15);
        e.setTextColor(color(c, R.color.m3_on_surface));
        e.setHintTextColor(color(c, R.color.m3_on_surface_variant));
        e.setPadding(dp(c, 14), dp(c, 12), dp(c, 14), dp(c, 12));
        e.setBackground(shape(th(c).surface, dp(c, Math.min(th(c).buttonRadius, 16)), color(c, R.color.m3_outline), dp(c, 1)));
        return e;
    }

    /** A red rounded-square icon tile with a label underneath, laid out in a grid -- see tileGrid(). */
    static LinearLayout tile(Context c, String label, int iconRes, int squareSizeDp, View.OnClickListener l) {
        LinearLayout t = new LinearLayout(c);
        t.setOrientation(LinearLayout.VERTICAL);
        t.setGravity(android.view.Gravity.CENTER_HORIZONTAL);
        t.setClickable(true);
        t.setFocusable(true);
        android.util.TypedValue outValue = new android.util.TypedValue();
        c.getTheme().resolveAttribute(android.R.attr.selectableItemBackground, outValue, true);
        t.setBackgroundResource(outValue.resourceId);

        LinearLayout square = new LinearLayout(c);
        square.setGravity(android.view.Gravity.CENTER);
        int[] ic = iconColors(c, label);
        square.setBackground(shape(ic[0], dp(c, 20), 0, 0));
        ImageView icon = new ImageView(c);
        icon.setImageResource(iconRes);
        icon.setColorFilter(ic[1]);
        int iconSize = dp(c, (int) (squareSizeDp * 0.42));
        square.addView(icon, new LinearLayout.LayoutParams(iconSize, iconSize));
        int squareSize = dp(c, squareSizeDp);
        t.addView(square, new LinearLayout.LayoutParams(squareSize, squareSize));

        TextView name = body(c, label, false);
        name.setGravity(android.view.Gravity.CENTER);
        name.setTextSize(13);
        LinearLayout.LayoutParams nameLp = new LinearLayout.LayoutParams(squareSize, ViewGroup.LayoutParams.WRAP_CONTENT);
        nameLp.topMargin = dp(c, 8);
        t.addView(name, nameLp);

        t.setOnClickListener(l);
        return t;
    }

    /** Like tile(), but shows an app's own icon artwork as-is (no white tint, no red backdrop) so
     * its real colors don't clash -- for a grid of real installed apps, not a fixed action icon. */
    static LinearLayout appTile(Context c, String label, Drawable icon, int squareSizeDp, View.OnClickListener l) {
        LinearLayout t = new LinearLayout(c);
        t.setOrientation(LinearLayout.VERTICAL);
        t.setGravity(android.view.Gravity.CENTER_HORIZONTAL);
        t.setClickable(true);
        t.setFocusable(true);
        android.util.TypedValue outValue = new android.util.TypedValue();
        c.getTheme().resolveAttribute(android.R.attr.selectableItemBackground, outValue, true);
        t.setBackgroundResource(outValue.resourceId);

        LinearLayout square = new LinearLayout(c);
        square.setGravity(android.view.Gravity.CENTER);
        square.setBackground(shape(color(c, R.color.m3_surface_container_high), dp(c, 18), 0, 0));
        ImageView iv = new ImageView(c);
        if (icon != null) {
            iv.setImageDrawable(icon);
        } else {
            iv.setImageResource(R.drawable.ic_apps_tile);
            iv.setColorFilter(color(c, R.color.m3_on_surface_variant));
        }
        int iconSize = dp(c, (int) (squareSizeDp * 0.62));
        square.addView(iv, new LinearLayout.LayoutParams(iconSize, iconSize));
        int squareSize = dp(c, squareSizeDp);
        t.addView(square, new LinearLayout.LayoutParams(squareSize, squareSize));

        TextView name = body(c, label, false);
        name.setGravity(android.view.Gravity.CENTER);
        name.setTextSize(12);
        name.setMaxLines(2);
        name.setEllipsize(android.text.TextUtils.TruncateAt.END);
        LinearLayout.LayoutParams nameLp = new LinearLayout.LayoutParams(squareSize, ViewGroup.LayoutParams.WRAP_CONTENT);
        nameLp.topMargin = dp(c, 8);
        t.addView(name, nameLp);

        t.setOnClickListener(l);
        return t;
    }

    /** A full-width row with a small red icon square on the left and a label next to it -- for a
     * list of distinct actions (different urgency/danger levels) where a uniform grid of same-size
     * tiles would flatten that distinction. */
    static LinearLayout rowTile(Context c, String label, int iconRes, View.OnClickListener l) {
        return rowTile(c, label, null, iconRes, l);
    }

    /** The same row with a smaller hint line under the label and an arrow on the right (like a settings list). */
    static LinearLayout rowTile(Context c, String label, String hint, int iconRes, View.OnClickListener l) {
        LinearLayout t = new LinearLayout(c);
        t.setOrientation(LinearLayout.HORIZONTAL);
        t.setGravity(android.view.Gravity.CENTER_VERTICAL);
        t.setClickable(true);
        t.setFocusable(true);
        int pad = dp(c, 14);
        t.setPadding(pad, pad, dp(c, 16), pad);
        Drawable bg = new RippleDrawable(ColorStateList.valueOf(ripple(c)),
                shape(th(c).surface, dp(c, th(c).radius), th(c).light ? th(c).outline : 0, th(c).light ? 1 : 0), null);
        t.setBackground(bg);

        int[] ic = iconColors(c, label);
        LinearLayout square = new LinearLayout(c);
        square.setGravity(android.view.Gravity.CENTER);
        square.setBackground(shape(ic[0], dp(c, 12), 0, 0));
        ImageView icon = new ImageView(c);
        icon.setImageResource(iconRes);
        icon.setColorFilter(ic[1]);
        int iconSize = dp(c, 20);
        square.addView(icon, new LinearLayout.LayoutParams(iconSize, iconSize));
        int squareSize = dp(c, 40);
        t.addView(square, new LinearLayout.LayoutParams(squareSize, squareSize));

        LinearLayout words = new LinearLayout(c);
        words.setOrientation(LinearLayout.VERTICAL);
        TextView name = body(c, label, false);
        name.setTextSize(16);
        words.addView(name);
        if (hint != null && !hint.isEmpty()) {
            TextView sub = body(c, hint, true);
            sub.setTextSize(13);
            words.addView(sub);
        }
        LinearLayout.LayoutParams nameLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        nameLp.leftMargin = dp(c, 14);
        t.addView(words, nameLp);

        TextView arrow = new TextView(c);
        arrow.setText("›");
        arrow.setTextSize(24);
        arrow.setTextColor(color(c, R.color.m3_on_surface_variant));
        t.addView(arrow);

        t.setOnClickListener(l);
        return t;
    }

    /** A 2-column grid of tile()s, sized to fill the screen width with even spacing. */
    static android.widget.GridLayout tileGrid(Context c) {
        android.widget.GridLayout g = new android.widget.GridLayout(c);
        g.setColumnCount(2);
        return g;
    }

    /** Adds a tile to a tileGrid(), centered in its half of the row. */
    static void addTile(android.widget.GridLayout grid, View tile) {
        android.widget.GridLayout.LayoutParams lp = new android.widget.GridLayout.LayoutParams();
        lp.width = 0;
        lp.height = ViewGroup.LayoutParams.WRAP_CONTENT;
        lp.columnSpec = android.widget.GridLayout.spec(android.widget.GridLayout.UNDEFINED, 1f);
        lp.topMargin = dp(grid.getContext(), 20);
        lp.bottomMargin = dp(grid.getContext(), 4);
        grid.addView(tile, lp);
    }


    interface Pick { void pick(int index); }

    /** A horizontally scrolling row of tabs. pills=false: text tabs with an underline under the
     * selected one (the main groups). pills=true: small rounded chips (the tabs inside a group). */
    static View tabs(Context c, String[] labels, int selected, boolean pills, Pick pick) {
        android.widget.HorizontalScrollView hs = new android.widget.HorizontalScrollView(c);
        hs.setHorizontalScrollBarEnabled(false);
        LinearLayout row = new LinearLayout(c);
        row.setOrientation(LinearLayout.HORIZONTAL);
        hs.addView(row);
        for (int i = 0; i < labels.length; i++) {
            final int index = i;
            boolean on = i == selected;
            TextView t = new TextView(c);
            t.setText(labels[i]);
            t.setTypeface(Typeface.DEFAULT_BOLD);
            t.setSingleLine(true);
            if (pills) {
                t.setTextSize(13);
                t.setPadding(dp(c, 14), dp(c, 8), dp(c, 14), dp(c, 8));
                t.setTextColor(color(c, on ? R.color.m3_on_primary_container : R.color.m3_on_surface_variant));
                t.setBackground(shape(color(c, on ? R.color.m3_primary_container : R.color.m3_surface_container_high), dp(c, 18), 0, 0));
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                lp.rightMargin = dp(c, 8);
                t.setOnClickListener(v -> pick.pick(index));
                row.addView(t, lp);
            } else {
                t.setTextSize(15);
                t.setPadding(dp(c, 14), dp(c, 12), dp(c, 14), dp(c, 10));
                t.setTextColor(color(c, on ? R.color.m3_on_primary_container : R.color.m3_on_surface_variant));
                LinearLayout cell = new LinearLayout(c);
                cell.setOrientation(LinearLayout.VERTICAL);
                cell.addView(t);
                View bar = new View(c);
                bar.setBackgroundColor(on ? color(c, R.color.m3_primary) : Color.TRANSPARENT);
                cell.addView(bar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(c, 3)));
                cell.setOnClickListener(v -> pick.pick(index));
                row.addView(cell);
            }
        }
        return hs;
    }

    /** A bold title strip across the top of a screen, like a section banner. */
    static TextView banner(Context c, String text) {
        TextView t = new TextView(c);
        t.setText(text);
        t.setTextSize(26);
        t.setTypeface(th(c).heading);
        t.setTextColor(color(c, R.color.m3_on_surface));
        t.setPadding(dp(c, 6), dp(c, 14), dp(c, 6), dp(c, 6));
        return t;
    }

    /* ---------------- the 2026-12 look: card grids, section labels, a bottom bar ---------------- */

    /** Small grey capital letters over a group of cards ("QUICK", "ASK YOUR PARENT"). */
    static TextView sectionLabel(Context c, String text) {
        TextView t = new TextView(c);
        t.setText(text.toUpperCase(java.util.Locale.ROOT));
        t.setTextSize(13);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setLetterSpacing(0.05f);
        t.setTextColor(color(c, R.color.m3_on_surface_variant));
        t.setPadding(dp(c, 4), 0, 0, 0);
        return t;
    }

    /** A big card for a 2-column grid: a colored icon square, a title and an optional hint under it. */
    static LinearLayout actionCard(Context c, String label, String hint, int iconRes, boolean accent, View.OnClickListener l) {
        LinearLayout t = new LinearLayout(c);
        t.setOrientation(LinearLayout.VERTICAL);
        t.setClickable(true);
        t.setFocusable(true);
        int pad = dp(c, 16);
        t.setPadding(pad, pad, pad, pad);
        t.setMinimumHeight(dp(c, 116));
        Theme th = th(c);
        int[] pastel = th.colorfulCards ? Theme.pastel(label) : null;
        int cardFill = pastel != null ? pastel[0] : th.surface;
        t.setBackground(new RippleDrawable(ColorStateList.valueOf(ripple(c)),
                shape(cardFill, dp(c, th.radius), th.light && pastel == null ? th.outline : 0, th.light && pastel == null ? 1 : 0), null));
        LinearLayout square = new LinearLayout(c);
        square.setGravity(android.view.Gravity.CENTER);
        int sqFill, icTint;
        if (pastel != null) { sqFill = 0xCCFFFFFF; icTint = pastel[1]; }
        else if (accent) { sqFill = th.light ? th.accentContainer : th.accent; icTint = th.light ? th.onAccentContainer : th.onAccent; }
        else { sqFill = th == Theme.CLASSIC ? 0xFF2A2F3D : th.surfaceHigh; icTint = th == Theme.CLASSIC ? 0xFFFFFFFF : th.text; }
        square.setBackground(shape(sqFill, dp(c, 12), 0, 0));
        ImageView icon = new ImageView(c);
        icon.setImageResource(iconRes);
        icon.setColorFilter(icTint);
        square.addView(icon, new LinearLayout.LayoutParams(dp(c, 20), dp(c, 20)));
        t.addView(square, new LinearLayout.LayoutParams(dp(c, 40), dp(c, 40)));
        TextView name = body(c, label, false);
        name.setTextSize(15);
        name.setTypeface(Typeface.DEFAULT_BOLD);
        if (pastel != null) name.setTextColor(pastel[1]);
        LinearLayout.LayoutParams nlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        nlp.topMargin = dp(c, 12);
        t.addView(name, nlp);
        if (hint != null && !hint.isEmpty()) {
            TextView sub = body(c, hint, true);
            sub.setTextSize(12);
            if (pastel != null) sub.setTextColor((pastel[1] & 0x00FFFFFF) | 0xB3000000);
            sub.setMaxLines(2);
            sub.setEllipsize(android.text.TextUtils.TruncateAt.END);
            t.addView(sub);
        }
        t.setOnClickListener(l);
        return t;
    }

    /** A 2-column grid for actionCard()s, with even gaps. */
    static android.widget.GridLayout cardGrid(Context c) {
        android.widget.GridLayout g = new android.widget.GridLayout(c);
        g.setColumnCount(2);
        g.setUseDefaultMargins(false);
        return g;
    }

    static void addCard(android.widget.GridLayout grid, View card) {
        android.widget.GridLayout.LayoutParams lp = new android.widget.GridLayout.LayoutParams();
        lp.width = 0;
        lp.height = ViewGroup.LayoutParams.WRAP_CONTENT;
        lp.columnSpec = android.widget.GridLayout.spec(android.widget.GridLayout.UNDEFINED, 1f);
        lp.rowSpec = android.widget.GridLayout.spec(android.widget.GridLayout.UNDEFINED, android.widget.GridLayout.FILL);
        int g = dp(grid.getContext(), 5);
        boolean left = grid.getChildCount() % 2 == 0;
        lp.setMargins(left ? 0 : g, g, left ? g : 0, g);
        grid.addView(card, lp);
    }

    /** The red row for "I need help". */
    static LinearLayout alertRow(Context c, String label, String hint, int iconRes, View.OnClickListener l) {
        LinearLayout t = rowTile(c, label, hint, iconRes, l);
        t.setBackground(new RippleDrawable(ColorStateList.valueOf(ripple(c)), shape(th(c).dangerContainer, dp(c, th(c).radius), 0, 0), null));
        View square = t.getChildAt(0);
        square.setBackground(shape(0xFFDC2626, dp(c, 12), 0, 0));
        ((ImageView) ((LinearLayout) square).getChildAt(0)).setColorFilter(0xFFFFFFFF);
        return t;
    }

    /** Buttons two to a row, each half the width. */
    static LinearLayout buttonPairs(Context c, java.util.List<Button> buttons) {
        LinearLayout col = new LinearLayout(c);
        col.setOrientation(LinearLayout.VERTICAL);
        for (int i = 0; i < buttons.size(); i += 2) {
            LinearLayout row = new LinearLayout(c);
            row.setOrientation(LinearLayout.HORIZONTAL);
            for (int j = i; j < Math.min(i + 2, buttons.size()); j++) {
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
                if (j > i) lp.leftMargin = dp(c, 10);
                row.addView(buttons.get(j), lp);
            }
            add(col, row, i == 0 ? 0 : 10);
        }
        return col;
    }

    /** Chips side by side that wrap onto the next line when the row is full (instead of scrolling off the edge). */
    static ViewGroup wrapRow(Context c, java.util.List<View> views) {
        final int gap = dp(c, 8);
        ViewGroup flow = new ViewGroup(c) {
            @Override
            protected void onMeasure(int wSpec, int hSpec) {
                int max = MeasureSpec.getSize(wSpec) - getPaddingLeft() - getPaddingRight();
                int x = 0, y = 0, rowH = 0;
                for (int i = 0; i < getChildCount(); i++) {
                    View ch = getChildAt(i);
                    ch.measure(MeasureSpec.makeMeasureSpec(max, MeasureSpec.AT_MOST), MeasureSpec.UNSPECIFIED);
                    if (x > 0 && x + ch.getMeasuredWidth() > max) {
                        x = 0;
                        y += rowH + gap;
                        rowH = 0;
                    }
                    x += ch.getMeasuredWidth() + gap;
                    rowH = Math.max(rowH, ch.getMeasuredHeight());
                }
                setMeasuredDimension(MeasureSpec.getSize(wSpec), y + rowH + getPaddingTop() + getPaddingBottom());
            }

            @Override
            protected void onLayout(boolean changed, int l, int t, int r, int b) {
                int max = r - l - getPaddingLeft() - getPaddingRight();
                int x = 0, y = 0, rowH = 0;
                for (int i = 0; i < getChildCount(); i++) {
                    View ch = getChildAt(i);
                    if (x > 0 && x + ch.getMeasuredWidth() > max) {
                        x = 0;
                        y += rowH + gap;
                        rowH = 0;
                    }
                    ch.layout(getPaddingLeft() + x, getPaddingTop() + y, getPaddingLeft() + x + ch.getMeasuredWidth(), getPaddingTop() + y + ch.getMeasuredHeight());
                    x += ch.getMeasuredWidth() + gap;
                    rowH = Math.max(rowH, ch.getMeasuredHeight());
                }
            }
        };
        for (View v : views) flow.addView(v);
        return flow;
    }

    static final int NAV_HOME = 0, NAV_ASK = 1, NAV_APPS = 2, NAV_PARENT = 3;

    /**
     * The bar at the bottom of the main screens: Home, Ask, Apps, Parent. The selected one has a pill behind its icon.
     * Home is the app's start screen; the others open over it and replace each other, so Back always goes Home.
     */
    static View bottomNav(android.app.Activity a, int selected) {
        LinearLayout bar = new LinearLayout(a);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        Theme th = th(a);
        bar.setBackgroundColor(th.navBg);
        bar.setPadding(dp(a, 8), dp(a, 8), dp(a, 8), dp(a, 12));
        String[] labels = {"Home", "Ask", "Apps", "Parent"};
        int[] icons = {R.drawable.ic_home_tile, R.drawable.ic_message_tile, R.drawable.ic_bag_tile, R.drawable.ic_shield};
        for (int i = 0; i < labels.length; i++) {
            final int index = i;
            boolean on = i == selected;
            LinearLayout cell = new LinearLayout(a);
            cell.setOrientation(LinearLayout.VERTICAL);
            cell.setGravity(android.view.Gravity.CENTER_HORIZONTAL);
            cell.setClickable(true);
            cell.setFocusable(true);
            cell.setContentDescription(labels[i]);
            LinearLayout pill = new LinearLayout(a);
            pill.setGravity(android.view.Gravity.CENTER);
            if (on) pill.setBackground(shape(th == Theme.CLASSIC ? 0xFF2B2D5C : th.accentContainer, dp(a, 14), 0, 0));
            ImageView icon = new ImageView(a);
            icon.setImageResource(icons[i]);
            icon.setColorFilter(on ? (th == Theme.CLASSIC ? 0xFFF2F3F7 : th.onAccentContainer) : th.muted);
            pill.addView(icon, new LinearLayout.LayoutParams(dp(a, 22), dp(a, 22)));
            cell.addView(pill, new LinearLayout.LayoutParams(dp(a, 60), dp(a, 30)));
            TextView name = new TextView(a);
            name.setText(labels[i]);
            name.setTextSize(12);
            name.setTextColor(on ? th.text : th.muted);
            if (on) name.setTypeface(Typeface.DEFAULT_BOLD);
            LinearLayout.LayoutParams nlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            nlp.topMargin = dp(a, 4);
            cell.addView(name, nlp);
            cell.setOnClickListener(v -> {
                if (index == selected) return;
                android.content.Intent go;
                if (index == NAV_HOME) go = new android.content.Intent(a, MainActivity.class).addFlags(android.content.Intent.FLAG_ACTIVITY_CLEAR_TOP | android.content.Intent.FLAG_ACTIVITY_SINGLE_TOP);
                else if (index == NAV_PARENT) go = new android.content.Intent(a, AdminCodeActivity.class);
                else go = new android.content.Intent(a, UserActivity.class).putExtra(UserActivity.EXTRA_TAB, index == NAV_APPS ? "apps" : "ask");
                a.startActivity(go);
                a.overridePendingTransition(0, 0);
                if (!(a instanceof MainActivity) && index != NAV_PARENT) a.finish();
            });
            bar.addView(cell, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        }
        return bar;
    }

    /** A main screen: the content scrolls, the bottom bar stays put. */
    static void setScreen(android.app.Activity a, View content, int navSelected) {
        LinearLayout frame = new LinearLayout(a);
        frame.setOrientation(LinearLayout.VERTICAL);
        frame.setBackgroundColor(color(a, R.color.m3_surface));
        android.widget.ScrollView scroll = new android.widget.ScrollView(a);
        scroll.addView(content);
        frame.addView(scroll, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        View line = new View(a);
        line.setBackgroundColor(th(a) == Theme.CLASSIC ? 0xFF1E2330 : th(a).outline);
        frame.addView(line, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(a, 1)));
        frame.addView(bottomNav(a, navSelected), new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        a.setContentView(frame);
    }

    /** Same look as field(), but narrows a dropdown of suggestions as you type instead of a plain box. */
    static android.widget.AutoCompleteTextView autoCompleteField(Context c, String hint) {
        android.widget.AutoCompleteTextView e = new android.widget.AutoCompleteTextView(c);
        e.setHint(hint);
        e.setSingleLine(true);
        e.setTextSize(15);
        e.setTextColor(color(c, R.color.m3_on_surface));
        e.setHintTextColor(color(c, R.color.m3_on_surface_variant));
        e.setPadding(dp(c, 14), dp(c, 12), dp(c, 14), dp(c, 12));
        e.setBackground(shape(th(c).surface, dp(c, Math.min(th(c).buttonRadius, 16)), color(c, R.color.m3_outline), dp(c, 1)));
        e.setThreshold(1);
        return e;
    }
}
