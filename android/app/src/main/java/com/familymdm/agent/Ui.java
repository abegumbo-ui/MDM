package com.familymdm.agent;

import android.animation.AnimatorSet;
import android.animation.ObjectAnimator;
import android.animation.PropertyValuesHolder;
import android.animation.StateListAnimator;
import android.animation.ValueAnimator;
import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.graphics.drawable.StateListDrawable;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * What every LockGuard screen is built from, drawn by hand so the app needs no extra libraries.
 * RULE: the colors, corners and letters can all be chosen (Look.java, "Customize" on Home). Build every new screen and feature from these
 * pieces (Page for a page, Stage for a full-screen message, Sheet for a pop-up), or take colors from Ui.th(); never a fixed color.
 *
 * The page is plain and goes edge to edge: a big title, section titles, rows with real app icons, and at most one filled button. Boxes are
 * only for things to press (tiles, fields, buttons), never around everything.
 */
final class Ui {
    static final int FILLED = 0;
    static final int TONAL = 1;
    static final int OUTLINED = 2;
    static final int DANGER = 3;

    /** The letters in use: the app's own (Inter), the same on every phone, unless others were chosen. */
    static Typeface REGULAR = Typeface.DEFAULT, BOLD = Typeface.DEFAULT_BOLD;

    private Ui() {}

    /** The letters for everything drawn from now on (Look.letters; Theme calls this). */
    static void letters(Context c, String which) {
        REGULAR = face(c, which, false);
        BOLD = face(c, which, true);
    }

    /** One of the kinds of letters (Look.LETTERS). The book, typewriter and handwriting ones are on every Android phone. */
    static Typeface face(Context c, String which, boolean bold) {
        try {
            if ("app".equals(which)) return c.getResources().getFont(bold ? R.font.inter_semibold : R.font.inter_regular);
            if ("phone".equals(which)) return !bold ? Typeface.DEFAULT : android.os.Build.VERSION.SDK_INT >= 28 ? Typeface.create(Typeface.DEFAULT, 600, false) : Typeface.DEFAULT_BOLD;
            return Typeface.create("serif".equals(which) ? "serif" : "typewriter".equals(which) ? "monospace" : "casual", bold ? Typeface.BOLD : Typeface.NORMAL);
        } catch (Throwable e) { // the phone's own then
            return bold ? Typeface.DEFAULT_BOLD : Typeface.DEFAULT;
        }
    }

    /** Every pop-up comes from here (see Sheet). */
    static Sheet.Builder alertDialog(Context c) {
        return new Sheet.Builder(c);
    }

    static int dp(Context c, int v) {
        return (int) (v * c.getResources().getDisplayMetrics().density + 0.5f);
    }

    static float px(Context c, float v) {
        return v * c.getResources().getDisplayMetrics().density;
    }

    /** The space left and right of everything on a page: 20, and on a tablet as much as keeps the content 600 wide in the middle. */
    static int gutter(Context c) {
        int w = c.getResources().getConfiguration().screenWidthDp;
        return dp(c, w > 640 ? (w - 600) / 2 : 20);
    }

    /** The color for one of the app's color names, in the look chosen on this phone (Theme). */
    static int color(Context c, int res) {
        Theme t = Theme.get(c);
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

    /** part of a over b, as a solid color. */
    static int mix(int a, int b, float part) {
        int out = 0xFF;
        for (int s = 16; s >= 0; s -= 8) out = (out << 8) | Math.round(((a >> s) & 255) * part + ((b >> s) & 255) * (1 - part));
        return out;
    }

    /** Touch ripple: light on dark looks, dark on light looks. */
    static int ripple(Context c) {
        return th(c).light ? 0x14000000 : 0x24FFFFFF;
    }

    /** The color of an icon that stands for this thing: its own ("Many colors"), or that of the words. */
    static int iconTint(Context c, String key) {
        return th(c).colorfulCards ? th(c).own(key) : th(c).text;
    }

    /** The color of a thing to press that is not the main one: a chip, a small button, a field. */
    static int soft(Context c) {
        return th(c).light ? th(c).surface : th(c).surfaceHigh;
    }

    /* ---------------- times ---------------- */

    /** A moment as a time of day, the way this phone writes it (9:30 PM or 21:30). */
    static String time(Context c, long at) {
        return android.text.format.DateFormat.getTimeFormat(c).format(new java.util.Date(at));
    }

    /** "21:30" from the settings, the way this phone writes it. */
    static String clock(Context c, String hhmm) {
        try {
            String[] p = hhmm.split(":");
            java.util.Calendar cal = java.util.Calendar.getInstance();
            cal.set(java.util.Calendar.HOUR_OF_DAY, Integer.parseInt(p[0].trim()));
            cal.set(java.util.Calendar.MINUTE, Integer.parseInt(p[1].trim()));
            return time(c, cal.getTimeInMillis());
        } catch (Exception e) {
            return hhmm;
        }
    }

    /** A length of time in minutes: "45 min", "1h 20m", "2 hours". */
    static String span(int m) {
        if (m < 60) return m + " min";
        if (m % 60 == 0) return m == 60 ? "1 hour" : m / 60 + " hours";
        return m / 60 + "h " + m % 60 + "m";
    }

    /* ---------------- shapes ---------------- */

    static GradientDrawable shape(int fill, int radiusPx, int strokeColor, int strokePx) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(fill);
        g.setCornerRadius(radiusPx);
        if (strokePx > 0) g.setStroke(strokePx, strokeColor);
        return g;
    }

    /** A rounded thing to press: its fill, with a ripple. */
    static Drawable press(Context c, int fill, int radiusDp) {
        return new RippleDrawable(ColorStateList.valueOf(Theme.bright(fill) || (Color.alpha(fill) == 0 && th(c).light) ? 0x1C000000 : 0x2CFFFFFF),
                shape(fill, dp(c, radiusDp), 0, 0), shape(Color.WHITE, dp(c, radiusDp), 0, 0));
    }

    /** It gives a little while the finger is on it. */
    static <V extends View> V springy(V v) {
        StateListAnimator s = new StateListAnimator();
        s.addState(new int[]{android.R.attr.state_pressed, android.R.attr.state_enabled}, scale(v, 0.97f, 80));
        s.addState(new int[0], scale(v, 1f, 140));
        v.setStateListAnimator(s);
        return v;
    }

    private static ObjectAnimator scale(View v, float to, int ms) {
        ObjectAnimator o = ObjectAnimator.ofPropertyValuesHolder(v, PropertyValuesHolder.ofFloat("scaleX", to), PropertyValuesHolder.ofFloat("scaleY", to));
        o.setDuration(ms);
        return o;
    }

    /* ---------------- putting things on a page ---------------- */

    /** Goes from edge to edge of the page and keeps its own space at the sides (rows, section titles, columns of them). */
    interface Bleed {}

    /** A column on a page, filled with put(). */
    static class Col extends LinearLayout implements Bleed {
        Col(Context c) {
            super(c);
            setOrientation(VERTICAL);
        }
    }

    /** Adds something to a page or a column on it: with the page's space at the sides, unless it goes edge to edge itself. */
    static void put(LinearLayout parent, View child, int topMarginDp) {
        Context c = parent.getContext();
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(c, topMarginDp);
        if (!(child instanceof Bleed)) lp.leftMargin = lp.rightMargin = gutter(c);
        parent.addView(child, lp);
    }

    /** Adds something inside a box (a pop-up, a card, the parent's own pages). Rows added one after the other become one rounded list by themselves. */
    static void add(LinearLayout parent, View child, int topMarginDp) {
        if (child instanceof Row && !((Row) child).plain && !(parent instanceof Group)) {
            View last = parent.getChildCount() == 0 ? null : parent.getChildAt(parent.getChildCount() - 1);
            if (last instanceof Group) {
                ((Group) last).addView(child, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
                return;
            }
            Group g = new Group(parent.getContext());
            g.addView(child, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
            child = g;
        }
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(parent.getContext(), topMarginDp);
        parent.addView(child, lp);
    }

    /* ---------------- words ---------------- */

    /** Words in the app's typeface; the bigger they are, the closer the letters. */
    static TextView text(Context c, CharSequence s, float sp, boolean bold, int color) {
        TextView t = new TextView(c);
        t.setText(s);
        t.setTextSize(sp);
        t.setTypeface(bold ? BOLD : REGULAR);
        t.setTextColor(color);
        t.setIncludeFontPadding(false);
        t.setLetterSpacing(sp >= 40 ? -0.04f : sp >= 26 ? -0.028f : sp >= 18 ? -0.014f : 0f);
        return t;
    }

    static TextView headline(Context c, String text) {
        return text(c, text, 28, true, th(c).text);
    }

    static TextView titleText(Context c, String text) {
        return text(c, text, 18, true, th(c).text);
    }

    static TextView body(Context c, String text, boolean secondary) {
        TextView t = text(c, text, 14, false, secondary ? th(c).muted : th(c).text);
        t.setIncludeFontPadding(true);
        t.setLineSpacing(0f, 1.1f);
        return t;
    }

    /** One line only, cut off with dots when it is too long. */
    static TextView oneLine(TextView t) {
        t.setSingleLine(true);
        t.setEllipsize(TextUtils.TruncateAt.END);
        return t;
    }

    /** A small quiet line on a page ("Checked 2 minutes ago"). */
    static TextView note(Context c, CharSequence s) {
        TextView t = text(c, s, 14, false, th(c).muted);
        t.setLineSpacing(0f, 1.15f);
        return t;
    }

    /** A title over a part of the page, with something to press at its end ("Update all") when there is. */
    static final class Head extends LinearLayout implements Bleed {
        final TextView title, action;

        Head(Context c, String text, String press, View.OnClickListener l) {
            super(c);
            setGravity(Gravity.CENTER_VERTICAL);
            setPadding(gutter(c), 0, gutter(c) - dp(c, 10), 0);
            setMinimumHeight(dp(c, 40));
            title = text(c, text, 19, true, th(c).text);
            if (android.os.Build.VERSION.SDK_INT >= 28) title.setAccessibilityHeading(true);
            addView(title, new LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f));
            action = text(c, press == null ? "" : press, 14, true, th(c).link);
            action.setPadding(dp(c, 10), dp(c, 10), dp(c, 10), dp(c, 10));
            action.setBackground(press(c, Color.TRANSPARENT, 10));
            action.setOnClickListener(l);
            action.setVisibility(press == null ? GONE : VISIBLE);
            addView(action);
        }
    }

    static Head section(Context c, String text) {
        return new Head(c, text, null, null);
    }

    static Head section(Context c, String text, String press, View.OnClickListener l) {
        return new Head(c, text, press, l);
    }

    /** The heading inside the parent's own pages. */
    static TextView sectionLabel(Context c, String text) {
        TextView t = text(c, text, 16, true, th(c).text);
        t.setPadding(dp(c, 2), 0, 0, 0);
        return t;
    }

    /** The big title of the parent's own pages (every other page: Page.title). */
    static TextView banner(Context c, String text) {
        TextView t = text(c, text, 32, true, th(c).text);
        t.setPadding(0, dp(c, 18), 0, dp(c, 12));
        return t;
    }

    /* ---------------- pictures ---------------- */

    static ImageView icon(Context c, int res, int tint) {
        ImageView i = new ImageView(c);
        i.setImageResource(res);
        i.setColorFilter(tint);
        return i;
    }

    /** An app's own icon; gray and faded when the app is closed. */
    static ImageView appIcon(Context c, Drawable d, boolean closed) {
        ImageView i = new ImageView(c);
        if (d != null) i.setImageDrawable(d);
        else {
            i.setImageResource(R.drawable.ic_apps_tile);
            i.setColorFilter(th(c).muted);
            int p = dp(c, 9);
            i.setPadding(p, p, p, p);
            i.setBackground(shape(th(c).surface, dp(c, 13), 0, 0));
        }
        if (closed) closed(i);
        return i;
    }

    static void closed(ImageView i) {
        android.graphics.ColorMatrix gray = new android.graphics.ColorMatrix();
        gray.setSaturation(0f);
        if (i.getDrawable() != null && i.getBackground() == null) i.setColorFilter(new android.graphics.ColorMatrixColorFilter(gray));
        i.setAlpha(0.55f);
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

    /* ---------------- rows ---------------- */

    /** One row of a list. On a page it goes edge to edge; inside a box, add() puts rows that follow each other into one rounded Group. */
    static final class Row extends LinearLayout implements Bleed {
        /** In a Group: where the thin line above the next row starts, from the left edge. */
        int inset;
        /** Not part of a Group. */
        boolean plain;

        Row(Context c) {
            super(c);
            inset = dp(c, 18);
        }
    }

    /** A rounded list: its rows, with a thin line between them. */
    static final class Group extends LinearLayout {
        private final Paint line = new Paint();

        Group(Context c) {
            super(c);
            setOrientation(VERTICAL);
            line.setColor(mix(th(c).text, th(c).surface, 0.09f));
            setBackground(shape(th(c).surface, dp(c, th(c).radius), 0, 0));
            setClipToOutline(true);
        }

        @Override
        protected void dispatchDraw(Canvas g) {
            super.dispatchDraw(g);
            int inset = -1, high = Math.max(1, dp(getContext(), 1) / 2);
            for (int i = 0; i < getChildCount(); i++) {
                View ch = getChildAt(i);
                if (ch.getVisibility() == GONE) continue;
                if (inset >= 0) g.drawRect(inset, ch.getTop(), getWidth(), ch.getTop() + high, line);
                inset = ch instanceof Row ? ((Row) ch).inset : dp(getContext(), 18);
            }
        }
    }

    private static Drawable rowRipple(Context c) {
        return new RippleDrawable(ColorStateList.valueOf(ripple(c)), null, new ColorDrawable(Color.WHITE));
    }

    /** An empty row to fill in, for lists inside a box (the parent's own pages). */
    static Row row(Context c, View.OnClickListener l) {
        Row r = new Row(c);
        r.setOrientation(LinearLayout.HORIZONTAL);
        r.setGravity(Gravity.CENTER_VERTICAL);
        r.setPadding(dp(c, 16), dp(c, 12), dp(c, 16), dp(c, 12));
        r.setMinimumHeight(dp(c, 58));
        pressable(r, l);
        return r;
    }

    private static void pressable(View r, View.OnClickListener l) {
        if (l == null) return;
        r.setClickable(true);
        r.setFocusable(true);
        r.setBackground(rowRipple(r.getContext()));
        r.setOnClickListener(l);
    }

    /**
     * A row on a page: a picture (an app icon, or an icon of ours), a name with a smaller line under it, and something at the end (a time, a
     * small button, a state). Everything but the name may be null.
     */
    static Row item(Context c, View lead, CharSequence title, CharSequence sub, View end, View.OnClickListener l) {
        Row r = new Row(c);
        r.setOrientation(LinearLayout.HORIZONTAL);
        r.setGravity(Gravity.CENTER_VERTICAL);
        r.setPadding(gutter(c), dp(c, 9), gutter(c), dp(c, 9));
        r.setMinimumHeight(dp(c, lead == null ? 58 : 62));
        if (lead != null) {
            boolean small = lead.getTag() == SMALL;
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(c, small ? 24 : 44), dp(c, small ? 24 : 44));
            lp.rightMargin = dp(c, 14);
            r.addView(lead, lp);
        }
        LinearLayout words = words(c, title, sub);
        r.addView(words, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        if (end != null) {
            LinearLayout.LayoutParams lp = end.getLayoutParams() instanceof LinearLayout.LayoutParams ? (LinearLayout.LayoutParams) end.getLayoutParams()
                    : new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.leftMargin = dp(c, 12);
            r.addView(end, lp);
        }
        pressable(r, l);
        return r;
    }

    /**
     * A row that opens a page of its own: an icon, a name, the first few apps in it, how many there are, and an arrow. strong: the number is
     * something to do (updates), not just a number.
     */
    static Row door(Context c, int icon, String title, java.util.List<String> pkgs, int count, boolean strong, View.OnClickListener l) {
        Theme t = th(c);
        LinearLayout end = new LinearLayout(c);
        end.setGravity(Gravity.CENTER_VERTICAL);
        int shown = pkgs == null ? 0 : Math.min(3, pkgs.size());
        for (int i = 0; i < shown; i++) {
            ImageView a = new ImageView(c);
            int p = dp(c, 2);
            a.setPadding(p, p, p, p);
            a.setBackground(shape(t.bg, dp(c, 11), 0, 0));
            Icons.into(a, pkgs.get(i), false);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(c, 32), dp(c, 32));
            if (i > 0) lp.leftMargin = -dp(c, 6);
            end.addView(a, lp);
        }
        if (count > 0) {
            TextView n = text(c, String.valueOf(count), strong ? 13 : 16, strong, strong ? t.onAccent : t.muted);
            n.setGravity(Gravity.CENTER);
            if (strong) {
                n.setMinWidth(dp(c, 26));
                n.setMinHeight(dp(c, 26));
                n.setPadding(dp(c, 8), 0, dp(c, 8), 0);
                n.setBackground(shape(t.accent, dp(c, Math.min(13, t.pill)), 0, 0));
            }
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.leftMargin = dp(c, shown == 0 ? 0 : 10);
            end.addView(n, lp);
        }
        LinearLayout.LayoutParams al = new LinearLayout.LayoutParams(dp(c, 18), dp(c, 18));
        al.leftMargin = dp(c, 8);
        end.addView(icon(c, R.drawable.ic_chevron, t.muted), al);
        Row r = item(c, lead(c, icon, title), title, null, end, l);
        r.setMinimumHeight(dp(c, 72));
        TextView name = (TextView) ((LinearLayout) r.getChildAt(1)).getChildAt(0);
        name.setTextSize(18);
        name.setTypeface(BOLD);
        r.setContentDescription(title + (count > 0 ? ", " + count : ""));
        return r;
    }

    /** The same row for a list inside a pop-up. */
    static Row boxItem(Context c, View lead, CharSequence title, CharSequence sub, View end, View.OnClickListener l) {
        Row r = item(c, lead, title, sub, end, l);
        r.setPadding(0, dp(c, 9), 0, dp(c, 9));
        r.plain = true;
        return r;
    }

    private static final Object SMALL = new Object();

    /** One of our own icons as the picture of a row. */
    static ImageView lead(Context c, int res, String key) {
        ImageView i = icon(c, res, iconTint(c, key));
        i.setTag(SMALL);
        return i;
    }

    /** One of our own icons as big as an app's, on a soft square: for a list that has real app icons too, so all the names begin at the same place. */
    static ImageView badge(Context c, int res, String key) {
        ImageView i = icon(c, res, iconTint(c, key));
        int p = dp(c, 11);
        i.setPadding(p, p, p, p);
        i.setBackground(shape(th(c).surface, dp(c, Math.min(13, th(c).buttonRadius)), 0, 0));
        return i;
    }

    /** A little smaller when its longest word would not fit (large letters): a word is never cut in two. */
    static void fitWord(TextView v, float width) {
        float widest = 0;
        for (String w : v.getText().toString().split("\\s+")) widest = Math.max(widest, v.getPaint().measureText(w));
        if (widest > width && widest > 0) v.setTextSize(android.util.TypedValue.COMPLEX_UNIT_PX, v.getTextSize() * Math.max(0.6f, width / widest) * 0.98f);
    }

    /** A name with a smaller line under it. The two are children 0 and 1. */
    static LinearLayout words(Context c, CharSequence title, CharSequence sub) {
        LinearLayout w = new LinearLayout(c);
        w.setOrientation(LinearLayout.VERTICAL);
        TextView name = text(c, title, 16, false, th(c).text);
        name.setLineSpacing(0f, 1.05f);
        name.setMaxLines(2);
        name.setEllipsize(TextUtils.TruncateAt.END);
        w.addView(name);
        TextView s = text(c, sub == null ? "" : sub, 13, false, th(c).muted);
        s.setLineSpacing(0f, 1.12f);
        s.setVisibility(TextUtils.isEmpty(sub) ? View.GONE : View.VISIBLE);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(c, 3);
        w.addView(s, lp);
        return w;
    }

    /** The words at the end of a row ("3h 32m"). */
    static TextView end(Context c, CharSequence s) {
        TextView t = text(c, s, 15, false, th(c).muted);
        t.setFontFeatureSettings("tnum");
        t.setSingleLine(true);
        return t;
    }

    /** A row that stands in for one still being looked up: gray shapes that breathe. */
    static View ghost(Context c, int index) {
        Theme t = th(c);
        View box = new View(c);
        box.setBackground(shape(t.surface, dp(c, 11), 0, 0));
        Row r = item(c, box, "", " ", null, null);
        LinearLayout words = (LinearLayout) r.getChildAt(1);
        words.removeAllViews();
        for (int i = 0; i < 2; i++) {
            View line = new View(c);
            line.setBackground(shape(t.surface, dp(c, 5), 0, 0));
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(c, i == 0 ? 130 + index * 37 % 60 : 90 + index * 23 % 40), dp(c, i == 0 ? 14 : 11));
            lp.topMargin = i == 0 ? 0 : dp(c, 8);
            words.addView(line, lp);
        }
        ObjectAnimator a = ObjectAnimator.ofFloat(r, "alpha", 1f, 0.45f);
        a.setDuration(700);
        a.setStartDelay(index * 60L);
        a.setRepeatCount(ValueAnimator.INFINITE);
        a.setRepeatMode(ValueAnimator.REVERSE);
        r.addOnAttachStateChangeListener(new View.OnAttachStateChangeListener() {
            @Override
            public void onViewAttachedToWindow(View v) {
                a.start();
            }

            @Override
            public void onViewDetachedFromWindow(View v) {
                a.cancel();
            }
        });
        return r;
    }

    /** A thin line from edge to edge. */
    static View rule(Context c) {
        class Rule extends View implements Bleed {
            Rule() {
                super(c);
            }

            @Override
            protected void onMeasure(int w, int h) {
                setMeasuredDimension(MeasureSpec.getSize(w), Math.max(1, dp(getContext(), 1) / 2));
            }
        }
        Rule r = new Rule();
        r.setBackgroundColor(th(c).outline);
        return r;
    }

    /** The small arrow at the end of a row that opens something. */
    static View chevron(Context c) {
        ImageView i = icon(c, R.drawable.ic_chevron, th(c).muted);
        i.setAlpha(0.75f);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(dp(c, 18), dp(c, 18));
        lp.leftMargin = dp(c, 10);
        i.setLayoutParams(lp);
        return i;
    }

    /** A state in words with its sign: allowed, waiting, no. */
    static LinearLayout state(Context c, String text, int iconRes, int color) {
        LinearLayout r = new LinearLayout(c);
        r.setGravity(Gravity.CENTER_VERTICAL);
        r.addView(icon(c, iconRes, color), new LinearLayout.LayoutParams(dp(c, 17), dp(c, 17)));
        TextView t = text(c, text, 14, true, color);
        t.setSingleLine(true);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.leftMargin = dp(c, 5);
        r.addView(t, lp);
        return r;
    }

    /** A row that opens something, for lists inside a box (the parent's own pages). */
    static LinearLayout rowTile(Context c, String label, int iconRes, View.OnClickListener l) {
        return rowTile(c, label, null, iconRes, l);
    }

    static LinearLayout rowTile(Context c, String label, String hint, int iconRes, View.OnClickListener l) {
        Row t = row(c, l);
        t.inset = dp(c, 54);
        t.addView(icon(c, iconRes, iconTint(c, label)), new LinearLayout.LayoutParams(dp(c, 24), dp(c, 24)));
        LinearLayout.LayoutParams wl = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        wl.leftMargin = dp(c, 14);
        t.addView(words(c, label, hint), wl);
        t.addView(chevron(c));
        return t;
    }

    /* ---------------- things to press ---------------- */

    static Button button(Context c, String text, int style, View.OnClickListener l) {
        Theme t = th(c);
        int fill = Color.TRANSPARENT, ink = t.text, line = 0;
        if (style == FILLED) {
            fill = t.accent;
            ink = t.onAccent;
        } else if (style == TONAL) {
            fill = soft(c);
        } else if (style == DANGER) {
            fill = t.dangerContainer;
            ink = t.error;
        } else line = t.surfaceHigh;
        Button b = plainButton(c, text, ink, l);
        b.setBackground(line == 0 ? press(c, fill, t.buttonRadius) : new RippleDrawable(ColorStateList.valueOf(ripple(c)),
                shape(fill, dp(c, t.buttonRadius), line, dp(c, 2)), shape(Color.WHITE, dp(c, t.buttonRadius), 0, 0)));
        return b;
    }

    /** A button without a background yet, in the app's typeface. */
    static Button plainButton(Context c, String text, int ink, View.OnClickListener l) {
        Button b = new Button(c);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextSize(16);
        b.setTypeface(BOLD);
        b.setLetterSpacing(-0.005f);
        b.setTextColor(ink);
        b.setElevation(0);
        b.setMinHeight(dp(c, 52));
        b.setMinimumHeight(dp(c, 52));
        b.setPadding(dp(c, 18), dp(c, 6), dp(c, 18), dp(c, 6));
        b.setOnClickListener(l);
        return springy(b);
    }

    /** A small button at the end of a row: "Ask", "Update". strong: in the color of the main button. */
    static TextView small(Context c, String text, boolean strong, View.OnClickListener l) {
        Theme t = th(c);
        TextView b = text(c, text, 14, true, strong ? t.onAccent : t.text);
        b.setGravity(Gravity.CENTER);
        b.setSingleLine(true);
        b.setMinHeight(dp(c, 36));
        b.setMinWidth(dp(c, 58));
        b.setPadding(dp(c, 16), 0, dp(c, 16), 0);
        b.setBackground(press(c, strong ? t.accent : soft(c), t.pill));
        b.setOnClickListener(l);
        b.setAccessibilityDelegate(new View.AccessibilityDelegate() {
            @Override
            public void onInitializeAccessibilityNodeInfo(View host, android.view.accessibility.AccessibilityNodeInfo info) {
                super.onInitializeAccessibilityNodeInfo(host, info);
                info.setClassName(Button.class.getName());
            }
        });
        return springy(b);
    }

    /** A button half the page wide with its icon: the things to do on a page, two next to each other (tiles()). */
    static LinearLayout tile(Context c, String label, int iconRes, String count, View.OnClickListener l) {
        Theme t = th(c);
        LinearLayout r = new LinearLayout(c);
        r.setGravity(Gravity.CENTER_VERTICAL);
        r.setMinimumHeight(dp(c, 54));
        r.setPadding(dp(c, 14), dp(c, 8), dp(c, 12), dp(c, 8));
        r.setBackground(press(c, t.surface, t.buttonRadius));
        r.setClickable(true);
        r.setFocusable(true);
        r.setOnClickListener(l);
        r.addView(icon(c, iconRes, iconTint(c, label)), new LinearLayout.LayoutParams(dp(c, 22), dp(c, 22)));
        TextView name = text(c, label, 15, true, t.text);
        name.setMaxLines(2);
        name.setEllipsize(TextUtils.TruncateAt.END);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        lp.leftMargin = dp(c, 11);
        TextView n = count == null ? null : text(c, count, 12, true, t.onAccent);
        // As wide as the number really is: with "63" the name got less room than was counted on, and broke in the middle of the word.
        float number = n == null ? 0 : dp(c, 6) + Math.max(dp(c, 22), n.getPaint().measureText(count) + 2 * dp(c, 6));
        fitWord(name, (c.getResources().getDisplayMetrics().widthPixels - 2 * gutter(c) - dp(c, 8)) / 2f - dp(c, 14 + 22 + 11 + 12) - number - dp(c, 2));
        r.addView(name, lp);
        if (n != null) {
            n.setGravity(Gravity.CENTER);
            n.setMinWidth(dp(c, 22));
            n.setMinHeight(dp(c, 22));
            n.setPadding(dp(c, 6), 0, dp(c, 6), 0);
            n.setBackground(shape(t.accent, dp(c, Math.min(11, t.pill)), 0, 0));
            LinearLayout.LayoutParams nl = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            nl.leftMargin = dp(c, 6);
            r.addView(n, nl);
        }
        return springy(r);
    }

    /** Tiles two next to each other; a last one alone gets the whole width. */
    static LinearLayout tiles(Context c, java.util.List<? extends View> all) {
        LinearLayout col = new LinearLayout(c);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setClipChildren(false);
        for (int i = 0; i < all.size(); i += 2) {
            LinearLayout row = new LinearLayout(c);
            row.setClipChildren(false);
            for (int j = i; j < Math.min(i + 2, all.size()); j++) {
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, 1f);
                if (j > i) lp.leftMargin = dp(c, 8);
                row.addView(all.get(j), lp);
            }
            add(col, row, i == 0 ? 0 : 8);
        }
        return col;
    }

    /** One of several to choose from; the chosen one stands out. */
    static TextView chip(Context c, String text, boolean on, View.OnClickListener l) {
        Theme t = th(c);
        TextView b = text(c, text, 14, true, t.text);
        b.setGravity(Gravity.CENTER);
        b.setSingleLine(true);
        b.setMinHeight(dp(c, 38));
        b.setPadding(dp(c, 15), 0, dp(c, 15), 0);
        paintChip(b, on);
        b.setOnClickListener(l);
        return springy(b);
    }

    static void paintChip(TextView b, boolean on) {
        Theme t = th(b.getContext());
        b.setTextColor(on ? t.bg : t.text);
        b.setBackground(press(b.getContext(), on ? t.text : soft(b.getContext()), t.pill));
        b.setSelected(on);
    }

    /** Chips in one line that goes on past the edge of the page. */
    static View chipLine(Context c, java.util.List<? extends View> chips) {
        class Line extends android.widget.HorizontalScrollView implements Bleed {
            Line() {
                super(c);
            }
        }
        Line hs = new Line();
        hs.setHorizontalScrollBarEnabled(false);
        LinearLayout row = new LinearLayout(c);
        row.setPadding(gutter(c), 0, gutter(c) - dp(c, 8), 0);
        row.setClipChildren(false);
        for (View v : chips) {
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.rightMargin = dp(c, 8);
            row.addView(v, lp);
        }
        hs.addView(row);
        return hs;
    }

    /** Buttons two to a row, each half the width. */
    static LinearLayout buttonPairs(Context c, java.util.List<Button> buttons) {
        return tiles(c, buttons);
    }

    /* ---------------- fields ---------------- */

    static EditText field(Context c, String hint) {
        EditText e = new EditText(c);
        dress(e, hint);
        return e;
    }

    /** Same look as field(), but narrows a dropdown of suggestions as you type instead of a plain box. */
    static android.widget.AutoCompleteTextView autoCompleteField(Context c, String hint) {
        android.widget.AutoCompleteTextView e = new android.widget.AutoCompleteTextView(c);
        dress(e, hint);
        e.setThreshold(1);
        return e;
    }

    private static void dress(EditText e, String hint) {
        Context c = e.getContext();
        Theme t = th(c);
        e.setHint(hint);
        e.setSingleLine(true);
        e.setTypeface(REGULAR);
        e.setTextSize(16);
        e.setTextColor(t.text);
        e.setHintTextColor(t.muted);
        e.setMinHeight(dp(c, 52));
        e.setPadding(dp(c, 16), dp(c, 14), dp(c, 16), dp(c, 14));
        e.setBackground(fieldBox(c, soft(c), t.link, t.buttonRadius));
        cursor(e, t.link);
    }

    /** The line where the next letter goes, the drop under it and marked words, in this color (Android 10 and newer). */
    static void cursor(EditText e, int color) {
        e.setHighlightColor((color & 0xFFFFFF) | 0x48000000);
        if (android.os.Build.VERSION.SDK_INT < 29) return;
        GradientDrawable line = shape(color, dp(e.getContext(), 1), 0, 0);
        line.setSize(dp(e.getContext(), 2), 0);
        e.setTextCursorDrawable(line);
        try {
            for (Drawable d : new Drawable[]{e.getTextSelectHandle(), e.getTextSelectHandleLeft(), e.getTextSelectHandleRight()}) if (d != null) d.mutate().setTint(color);
        } catch (Throwable ignored) { // a phone that draws them its own way
        }
    }

    /** A field's box: filled, with a line around it while it is being written in. */
    static Drawable fieldBox(Context c, int fill, int line, int radiusDp) {
        StateListDrawable s = new StateListDrawable();
        s.addState(new int[]{android.R.attr.state_focused}, shape(fill, dp(c, radiusDp), line, dp(c, 2)));
        s.addState(new int[0], shape(fill, dp(c, radiusDp), 0, 0));
        return s;
    }

    /** A field to search in: with the glass inside it. */
    static EditText searchField(Context c, String hint) {
        EditText e = field(c, hint);
        Drawable d = c.getDrawable(R.drawable.ic_search_line).mutate();
        d.setTint(th(c).muted);
        int s = dp(c, 21);
        d.setBounds(0, 0, s, s);
        e.setCompoundDrawablesRelative(d, null, null, null);
        e.setCompoundDrawablePadding(dp(c, 12));
        e.setPadding(dp(c, 14), dp(c, 14), dp(c, 14), dp(c, 14));
        e.setImeOptions(android.view.inputmethod.EditorInfo.IME_ACTION_SEARCH);
        return e;
    }

    /** A switch in the look's colors. */
    static android.widget.Switch toggle(Context c) {
        Theme t = th(c);
        android.widget.Switch s = new android.widget.Switch(c);
        int[][] states = {{android.R.attr.state_checked}, {}};
        boolean pale = Theme.bright(t.link) && !t.light;
        GradientDrawable knob = new GradientDrawable();
        knob.setShape(GradientDrawable.OVAL);
        knob.setColor(new ColorStateList(states, new int[]{pale ? t.bg : Color.WHITE, t.light ? Color.WHITE : t.muted}));
        knob.setSize(dp(c, 28), dp(c, 28));
        knob.setStroke(dp(c, 5), Color.TRANSPARENT);
        GradientDrawable track = new GradientDrawable();
        track.setColor(new ColorStateList(states, new int[]{t.link, t.light ? mix(t.text, t.bg, 0.24f) : t.surfaceHigh}));
        track.setCornerRadius(dp(c, 14));
        track.setSize(dp(c, 48), dp(c, 28));
        s.setThumbDrawable(knob);
        s.setTrackDrawable(track);
        s.setThumbTintList(null);
        s.setTrackTintList(null);
        s.setSwitchMinWidth(dp(c, 48));
        s.setShowText(false);
        s.setBackground(null);
        return s;
    }

    /* ---------------- progress ---------------- */

    /** How far something is: a bar that fills, or runs along when it is not known (below 0). */
    static final class Bar extends View {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private int track, fill;
        private float at, run;
        private boolean unknown;
        private ValueAnimator anim;
        private final int high;

        Bar(Context c, int highDp, int fill, int track) {
            super(c);
            this.high = dp(c, highDp);
            this.fill = fill;
            this.track = track;
        }

        void colors(int fill, int track) {
            this.fill = fill;
            this.track = track;
            invalidate();
        }

        void set(float f, boolean animate) {
            boolean un = f < 0;
            if (un) {
                if (!unknown || anim == null) {
                    unknown = true;
                    stop();
                    if (isAttachedToWindow()) runAlong();
                }
                invalidate();
                return;
            }
            f = Math.min(1f, f);
            if (unknown || !animate) {
                unknown = false;
                stop();
                at = f;
                invalidate();
                return;
            }
            if (Math.abs(f - at) < 0.001f) return;
            stop();
            anim = ValueAnimator.ofFloat(at, f);
            anim.setDuration(350);
            anim.setInterpolator(new android.view.animation.DecelerateInterpolator());
            anim.addUpdateListener(a -> {
                at = (float) a.getAnimatedValue();
                invalidate();
            });
            anim.start();
        }

        private void runAlong() {
            anim = ValueAnimator.ofFloat(0f, 1f);
            anim.setDuration(1200);
            anim.setRepeatCount(ValueAnimator.INFINITE);
            anim.setInterpolator(new android.view.animation.LinearInterpolator());
            anim.addUpdateListener(a -> {
                run = (float) a.getAnimatedValue();
                invalidate();
            });
            anim.start();
        }

        private void stop() {
            if (anim != null) anim.cancel();
            anim = null;
        }

        @Override
        protected void onAttachedToWindow() {
            super.onAttachedToWindow();
            if (unknown && anim == null) runAlong();
        }

        @Override
        protected void onDetachedFromWindow() {
            super.onDetachedFromWindow();
            stop();
        }

        @Override
        protected void onMeasure(int w, int h) {
            setMeasuredDimension(MeasureSpec.getSize(w), high);
        }

        @Override
        protected void onDraw(Canvas g) {
            float w = getWidth(), r = high / 2f;
            paint.setColor(track);
            g.drawRoundRect(0, 0, w, high, r, r, paint);
            paint.setColor(fill);
            if (unknown) {
                float a = (run * 1.4f - 0.4f) * w, b = a + 0.4f * w;
                g.save();
                g.clipRect(0, 0, w, high);
                g.drawRoundRect(Math.max(0, a), 0, Math.min(w, b), high, r, r, paint);
                g.restore();
            } else if (at > 0) g.drawRoundRect(0, 0, Math.max(high, w * at), high, r, r, paint);
        }
    }

    /** A bar for part of a limit: red once it is used up. */
    static Bar limitBar(Context c, int used, int limit) {
        Theme t = th(c);
        Bar b = new Bar(c, 5, used >= limit ? t.error : t.data, t.surfaceHigh);
        b.set(limit <= 0 ? 0f : (float) used / limit, false);
        return b;
    }

    /** Something is being looked up: a small circle going round. */
    static final class Spin extends View {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private float turn;
        private ValueAnimator anim;

        Spin(Context c, int color) {
            super(c);
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeCap(Paint.Cap.ROUND);
            paint.setStrokeWidth(px(c, 2.2f));
            paint.setColor(color);
        }

        @Override
        protected void onAttachedToWindow() {
            super.onAttachedToWindow();
            anim = ValueAnimator.ofFloat(0f, 360f);
            anim.setDuration(900);
            anim.setRepeatCount(ValueAnimator.INFINITE);
            anim.setInterpolator(new android.view.animation.LinearInterpolator());
            anim.addUpdateListener(a -> {
                turn = (float) a.getAnimatedValue();
                invalidate();
            });
            anim.start();
        }

        @Override
        protected void onDetachedFromWindow() {
            super.onDetachedFromWindow();
            if (anim != null) anim.cancel();
        }

        @Override
        protected void onDraw(Canvas g) {
            float p = paint.getStrokeWidth();
            g.drawArc(p, p, getWidth() - p, getHeight() - p, turn, 270f, false, paint);
        }
    }

    /* ---------------- boxes (the parent's own pages, the first set-up) ---------------- */

    static LinearLayout card(Context c, LinearLayout parent) {
        LinearLayout box = new LinearLayout(c);
        box.setOrientation(LinearLayout.VERTICAL);
        int pad = dp(c, 18);
        box.setPadding(pad, pad, pad, pad);
        box.setBackground(shape(th(c).surface, dp(c, th(c).radius), 0, 0));
        if (parent instanceof Bleed) put(parent, box, 12);
        else add(parent, box, 12);
        return box;
    }

    /** An app in a grid of apps: its own icon and its name. */
    static LinearLayout appTile(Context c, String label, Drawable icon, int sizeDp, View.OnClickListener l) {
        LinearLayout t = new LinearLayout(c);
        t.setOrientation(LinearLayout.VERTICAL);
        t.setGravity(Gravity.CENTER_HORIZONTAL);
        t.setClickable(true);
        t.setFocusable(true);
        t.setPadding(dp(c, 4), dp(c, 8), dp(c, 4), dp(c, 8));
        t.setBackground(press(c, Color.TRANSPARENT, 14));
        int s = dp(c, Math.round(sizeDp * 0.82f));
        t.addView(appIcon(c, icon, false), new LinearLayout.LayoutParams(s, s));
        TextView name = text(c, label, 13, false, th(c).text);
        name.setGravity(Gravity.CENTER);
        name.setMaxLines(3);
        name.setLineSpacing(0f, 1.05f);
        name.setEllipsize(TextUtils.TruncateAt.END);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(c, 8);
        t.addView(name, lp);
        t.setOnClickListener(l);
        return springy(t);
    }

    /** A 2-column grid of appTile()s, sized to fill the width with even spacing. */
    static android.widget.GridLayout tileGrid(Context c) {
        android.widget.GridLayout g = new android.widget.GridLayout(c);
        g.setColumnCount(2);
        return g;
    }

    /** Adds a tile to a tileGrid(). */
    static void addTile(android.widget.GridLayout grid, View tile) {
        android.widget.GridLayout.LayoutParams lp = new android.widget.GridLayout.LayoutParams();
        lp.width = 0;
        lp.height = ViewGroup.LayoutParams.WRAP_CONTENT;
        lp.columnSpec = android.widget.GridLayout.spec(android.widget.GridLayout.UNDEFINED, 1f);
        lp.topMargin = dp(grid.getContext(), 6);
        grid.addView(tile, lp);
    }

    interface Pick { void pick(int index); }

    /** A line of tabs that goes on past the edge. pills=false: words with a line under the chosen one (the main groups); pills=true: chips (inside a group). */
    static View tabs(Context c, String[] labels, int selected, boolean pills, Pick pick) {
        android.widget.HorizontalScrollView hs = new android.widget.HorizontalScrollView(c);
        hs.setHorizontalScrollBarEnabled(false);
        LinearLayout row = new LinearLayout(c);
        row.setOrientation(LinearLayout.HORIZONTAL);
        hs.addView(row);
        for (int i = 0; i < labels.length; i++) {
            final int index = i;
            boolean on = i == selected;
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            if (pills) {
                lp.rightMargin = dp(c, 8);
                row.addView(chip(c, labels[i], on, v -> pick.pick(index)), lp);
            } else {
                TextView t = text(c, labels[i], 15, true, on ? th(c).text : th(c).muted);
                t.setSingleLine(true);
                t.setPadding(0, dp(c, 12), 0, dp(c, 10));
                LinearLayout cell = new LinearLayout(c);
                cell.setOrientation(LinearLayout.VERTICAL);
                cell.addView(t);
                View bar = new View(c);
                bar.setBackground(shape(on ? th(c).link : Color.TRANSPARENT, dp(c, 2), 0, 0));
                cell.addView(bar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(c, 3)));
                cell.setOnClickListener(v -> pick.pick(index));
                lp.rightMargin = dp(c, 22);
                row.addView(cell, lp);
            }
        }
        return hs;
    }

    /** Things side by side that go on to the next line when the row is full (instead of past the edge). */
    static ViewGroup wrapRow(Context c, java.util.List<? extends View> views) {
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
        flow.setClipChildren(false);
        for (View v : views) flow.addView(v);
        return flow;
    }

    /* ---------------- the bar at the bottom ---------------- */

    static final int NAV_HOME = 0, NAV_ASK = 1, NAV_APPS = 2, NAV_PARENT = 3;

    /**
     * Home, Ask, Apps, and Parent when that is switched on for this phone. The one that is open is filled in. Home is the app's start screen; the others open over it and replace each
     * other, so Back always goes Home.
     */
    static View bottomNav(android.app.Activity a, int selected) {
        Theme th = th(a);
        LinearLayout all = new LinearLayout(a);
        all.setOrientation(LinearLayout.VERTICAL);
        all.setBackgroundColor(th.navBg);
        View line = new View(a);
        line.setBackgroundColor(th.outline);
        all.addView(line, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, dp(a, 1) / 2)));
        LinearLayout bar = new LinearLayout(a);
        bar.setPadding(dp(a, 8), 0, dp(a, 8), 0);
        all.addView(bar);
        String[] labels = {"Home", "Ask", "Apps", "Parent"};
        int[] plain = {R.drawable.ic_home_tile, R.drawable.ic_message_tile, R.drawable.ic_apps_tile, R.drawable.ic_shield_line};
        int[] filled = {R.drawable.ic_home_fill, R.drawable.ic_chat_fill, R.drawable.ic_grid_fill, R.drawable.ic_shield_fill};
        for (int i = 0; i < labels.length; i++) {
            if (i == NAV_PARENT && Agent.phoneAdminLocked(a)) continue;
            final int index = i;
            boolean on = i == selected;
            LinearLayout cell = new LinearLayout(a);
            cell.setOrientation(LinearLayout.VERTICAL);
            cell.setGravity(Gravity.CENTER);
            cell.setMinimumHeight(dp(a, 58));
            cell.setClickable(true);
            cell.setFocusable(true);
            cell.setSelected(on);
            cell.setContentDescription(labels[i]);
            cell.setBackground(new RippleDrawable(ColorStateList.valueOf(ripple(a)), null, null));
            cell.addView(icon(a, on ? filled[i] : plain[i], on ? th.text : th.muted), new LinearLayout.LayoutParams(dp(a, 25), dp(a, 25)));
            TextView name = text(a, labels[i], 11, on, on ? th.text : th.muted);
            LinearLayout.LayoutParams nlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            nlp.topMargin = dp(a, 4);
            cell.addView(name, nlp);
            cell.setOnClickListener(v -> {
                if (index == selected && !(a instanceof SubPage)) {
                    Page.toTop(a);
                    return;
                }
                android.content.Intent go;
                if (index == NAV_HOME) go = new android.content.Intent(a, MainActivity.class).addFlags(android.content.Intent.FLAG_ACTIVITY_CLEAR_TOP | android.content.Intent.FLAG_ACTIVITY_SINGLE_TOP);
                else if (index == NAV_PARENT) go = new android.content.Intent(a, AdminCodeActivity.class);
                else if (index == NAV_APPS) go = MyAppsActivity.open(a);
                else go = new android.content.Intent(a, UserActivity.class);
                if (index != NAV_PARENT) go.addFlags(android.content.Intent.FLAG_ACTIVITY_CLEAR_TOP);
                a.startActivity(go);
                a.overridePendingTransition(index == NAV_PARENT ? 0 : R.anim.tab_in, index == NAV_PARENT ? 0 : R.anim.stay);
                if (!(a instanceof MainActivity) && index != NAV_PARENT) a.finish();
            });
            bar.addView(cell, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        }
        return all;
    }

    /** A page one step in from a tab (Updates, App store, Screen time): the tab in the bottom bar goes back to it. */
    interface SubPage {}
}
