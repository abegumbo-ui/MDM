package com.familymdm.agent;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.drawable.Drawable;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/**
 * A page that says one thing, filled with one strong color: a blocked app, time's up, a locked phone, a message from the parent. A picture,
 * a few big words and one line under them in the middle; what can be done about it at the bottom, where the thumb is.
 */
final class Stage {
    final Activity a;
    /** The color of the page and of everything written on it. */
    final int color, ink;
    private final LinearLayout middle, bottom;

    Stage(Activity a, int color, int ink) {
        this.a = a;
        this.color = color;
        this.ink = ink;
        middle = new LinearLayout(a);
        middle.setOrientation(LinearLayout.VERTICAL);
        bottom = new LinearLayout(a);
        bottom.setOrientation(LinearLayout.VERTICAL);
    }

    /** In any color: black or white words on it, whichever can be read. */
    static Stage in(Activity a, int color) {
        return new Stage(a, color, Theme.ink(color));
    }

    /** In the look's own strong color. */
    static Stage plain(Activity a) {
        Theme t = Theme.get(a);
        return new Stage(a, t.hero, t.onHero);
    }

    static Stage state(Activity a, int[] colors) {
        return new Stage(a, colors[0], colors[1]);
    }

    /** What is written on it, less strong. */
    int soft(float part) {
        return Ui.mix(ink, color, part);
    }

    Stage picture(View v, int sizeDp) {
        middle.addView(v, new LinearLayout.LayoutParams(sizeDp <= 0 ? ViewGroup.LayoutParams.WRAP_CONTENT : Ui.dp(a, sizeDp), sizeDp <= 0 ? ViewGroup.LayoutParams.WRAP_CONTENT : Ui.dp(a, sizeDp)));
        return this;
    }

    Stage icon(int res) {
        ImageView i = Ui.icon(a, res, ink);
        i.setTranslationX(-Ui.dp(a, 9)); // the air inside the icon: its edge lines up with the words
        return picture(i, 60);
    }

    /** An app's icon with a small lock on its corner. */
    Stage app(Drawable d) {
        FrameLayout box = new FrameLayout(a);
        ImageView icon = new ImageView(a);
        icon.setImageDrawable(d);
        box.addView(icon, new FrameLayout.LayoutParams(Ui.dp(a, 84), Ui.dp(a, 84)));
        ImageView lock = Ui.icon(a, R.drawable.ic_lock_tile, color);
        int p = Ui.dp(a, 8);
        lock.setPadding(p, p, p, p);
        lock.setBackground(Ui.shape(ink, Ui.dp(a, 18), color, Ui.dp(a, 3)));
        box.addView(lock, new FrameLayout.LayoutParams(Ui.dp(a, 36), Ui.dp(a, 36), Gravity.BOTTOM | Gravity.END));
        middle.addView(box, new LinearLayout.LayoutParams(Ui.dp(a, 93), Ui.dp(a, 92)));
        return this;
    }

    /** An emoji the parent picked for this page. */
    Stage emoji(String s) {
        TextView e = new TextView(a);
        e.setText(s);
        e.setTextSize(60);
        e.setIncludeFontPadding(false);
        return picture(e, 0);
    }

    TextView title(String s) {
        TextView v = Ui.text(a, s, s.length() > 60 ? 26 : 36, true, ink);
        v.setLineSpacing(0f, 0.98f);
        if (android.os.Build.VERSION.SDK_INT >= 28) v.setAccessibilityHeading(true);
        Ui.add(middle, v, middle.getChildCount() == 0 ? 0 : 24);
        return v;
    }

    TextView text(String s) {
        TextView v = Ui.text(a, s, 17, false, Theme.soft(ink, color));
        v.setLineSpacing(0f, 1.18f);
        Ui.add(middle, v, 12);
        return v;
    }

    /** Something of its own in the middle. */
    Stage middle(View v, int topMarginDp) {
        Ui.add(middle, v, topMarginDp);
        return this;
    }

    /** Something of its own at the bottom. */
    Stage bottom(View v, int topMarginDp) {
        Ui.add(bottom, v, topMarginDp);
        return this;
    }

    EditText field(String hint) {
        EditText e = Ui.field(a, hint);
        e.setTextColor(ink);
        e.setHintTextColor(soft(0.76f));
        e.setBackground(Ui.fieldBox(a, soft(0.13f), soft(0.7f), Theme.get(a).buttonRadius));
        Ui.cursor(e, ink);
        Ui.add(bottom, e, bottom.getChildCount() == 0 ? 0 : 10);
        return e;
    }

    /** The one thing to do here. */
    Button main(String label, View.OnClickListener l) {
        return button(label, color, ink, l);
    }

    /** Something else that can be done. */
    Button other(String label, View.OnClickListener l) {
        return button(label, ink, soft(0.13f), l);
    }

    /** Leaving it at that. */
    Button quiet(String label, View.OnClickListener l) {
        return button(label, ink, Color.TRANSPARENT, l);
    }

    private Button button(String label, int words, int fill, View.OnClickListener l) {
        Button b = Ui.plainButton(a, label, words, l);
        b.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(Theme.bright(fill == Color.TRANSPARENT ? color : fill) ? 0x1C000000 : 0x2CFFFFFF),
                Ui.shape(fill, Ui.dp(a, Theme.get(a).buttonRadius), 0, 0), Ui.shape(Color.WHITE, Ui.dp(a, Theme.get(a).buttonRadius), 0, 0)));
        Ui.add(bottom, b, bottom.getChildCount() == 0 ? 0 : fill == Color.TRANSPARENT ? 4 : 10);
        return b;
    }

    void show() {
        LinearLayout root = new LinearLayout(a);
        root.setOrientation(LinearLayout.VERTICAL);
        int side = Ui.gutter(a);
        root.setPadding(side, Ui.dp(a, 28), side, Ui.dp(a, 14));
        root.setClipChildren(false);
        root.setClipToPadding(false);
        root.addView(new View(a), new LinearLayout.LayoutParams(0, 0, 1f));
        middle.setPadding(Ui.dp(a, 8), 0, Ui.dp(a, 8), 0);
        root.addView(middle, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        root.addView(new View(a), new LinearLayout.LayoutParams(0, 0, 1f));
        LinearLayout.LayoutParams bl = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        bl.topMargin = Ui.dp(a, 28);
        bottom.setClipChildren(false);
        root.addView(bottom, bl);
        ScrollView scroll = new ScrollView(a);
        scroll.setFillViewport(true);
        scroll.setVerticalScrollBarEnabled(false);
        scroll.setDefaultFocusHighlightEnabled(false);
        scroll.setBackgroundColor(color);
        scroll.addView(root);
        a.setContentView(scroll);
        a.getWindow().setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(color));
        Theme.bars(a, color, color);
    }
}
