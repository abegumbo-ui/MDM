package com.familymdm.agent;

import android.app.Activity;
import android.content.Context;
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
    final Context a;
    /** The color of the page and of everything written on it. */
    final int color, ink;
    private final LinearLayout middle, bottom;

    /** a: the page's activity; or the accessibility service, for the same page drawn on its sheet (AppBlockedActivity.sheet), which only has a face. */
    Stage(Context a, int color, int ink) {
        this.a = a;
        this.color = color;
        this.ink = ink;
        middle = new LinearLayout(a);
        middle.setOrientation(LinearLayout.VERTICAL);
        bottom = new LinearLayout(a);
        bottom.setOrientation(LinearLayout.VERTICAL);
    }

    /** In any color: black or white words on it, whichever can be read. */
    static Stage in(Context a, int color) {
        return new Stage(a, color, Theme.ink(color));
    }

    /** In the look's own strong color. */
    static Stage plain(Context a) {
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
        ImageView icon = new ImageView(a);
        icon.setImageDrawable(d);
        return badged(icon, R.drawable.ic_lock_tile);
    }

    /** A site: its first letter on a tile, with the same small lock. */
    Stage site(String host) {
        TextView v = AskBox.letter((Activity) a, host, soft(0.15f), ink);
        v.setTextSize(38);
        v.setBackground(Ui.shape(soft(0.15f), Ui.dp(a, 24), 0, 0));
        return badged(v, R.drawable.ic_lock_tile);
    }

    private boolean unlocked;

    /** The app is open again: the same icon, with an open lock, and the shield's padlock is open too. */
    Stage openApp(Drawable d) {
        unlocked = true;
        ImageView icon = new ImageView(a);
        icon.setImageDrawable(d);
        return badged(icon, R.drawable.ic_unlock);
    }

    private Stage badged(View icon, int badge) {
        FrameLayout box = new FrameLayout(a);
        box.addView(icon, new FrameLayout.LayoutParams(Ui.dp(a, 84), Ui.dp(a, 84)));
        ImageView lock = Ui.icon(a, badge, color);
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
        b.setBackground(ground(fill));
        Ui.add(bottom, b, bottom.getChildCount() == 0 ? 0 : fill == Color.TRANSPARENT ? 4 : 10);
        return b;
    }

    private Drawable ground(int fill) {
        return new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(Theme.bright(fill == Color.TRANSPARENT ? color : fill) ? 0x1C000000 : 0x2CFFFFFF),
                Ui.shape(fill, Ui.dp(a, Theme.get(a).buttonRadius), 0, 0), Ui.shape(Color.WHITE, Ui.dp(a, Theme.get(a).buttonRadius), 0, 0));
    }

    /** The one thing to do here, and next to it a cross to leave it at that. */
    Button mainOrClose(String label, View.OnClickListener l, View.OnClickListener close) {
        LinearLayout row = new LinearLayout(a);
        row.setClipChildren(false);
        Button b = Ui.plainButton(a, label, color, l);
        b.setBackground(ground(ink));
        row.addView(b, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        ImageView x = Ui.icon(a, R.drawable.ic_close, ink);
        int p = Ui.dp(a, 16);
        x.setPadding(p, p, p, p);
        x.setContentDescription("Close");
        x.setBackground(ground(soft(0.13f)));
        x.setOnClickListener(close);
        Ui.springy(x);
        LinearLayout.LayoutParams xl = new LinearLayout.LayoutParams(Ui.dp(a, 56), ViewGroup.LayoutParams.MATCH_PARENT);
        xl.leftMargin = Ui.dp(a, 10);
        row.addView(x, xl);
        Ui.add(bottom, row, bottom.getChildCount() == 0 ? 0 : 10);
        return b;
    }

    /** That button, when there is nothing more to do with it for now ("Asked"): not so strong any more. */
    void rest(Button b, String label, int icon) {
        b.setText(label);
        b.setTextColor(ink);
        b.setBackground(ground(soft(0.13f)));
        Drawable d = a.getDrawable(icon).mutate();
        d.setTint(ink);
        int s = Ui.dp(a, 20);
        d.setBounds(0, 0, s, s);
        android.text.SpannableString words = new android.text.SpannableString("   " + label);
        words.setSpan(new android.text.style.ImageSpan(d, android.os.Build.VERSION.SDK_INT >= 29 ? android.text.style.ImageSpan.ALIGN_CENTER : android.text.style.ImageSpan.ALIGN_BOTTOM), 0, 1, 0);
        b.setText(words);
        b.setContentDescription(label);
    }

    /** ...and strong again. */
    void wake(Button b, String label) {
        b.setText(label);
        b.setContentDescription(null);
        b.setTextColor(color);
        b.setBackground(ground(ink));
    }

    /** An app that can be opened from here: its icon with a small open lock (a closed one when it is shut by its own hours), and its name. */
    View openable(Drawable d, String name, boolean open, View.OnClickListener l) {
        LinearLayout box = new LinearLayout(a);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER_HORIZONTAL);
        box.setContentDescription(open ? "Open " + name : name + ", closed now");
        box.setClickable(true);
        box.setFocusable(true);
        box.setOnClickListener(l);
        FrameLayout f = new FrameLayout(a);
        ImageView icon = new ImageView(a);
        icon.setImageDrawable(d);
        icon.setAlpha(open ? 1f : 0.45f);
        f.addView(icon, new FrameLayout.LayoutParams(Ui.dp(a, 60), Ui.dp(a, 60)));
        ImageView lock = Ui.icon(a, open ? R.drawable.ic_unlock : R.drawable.ic_lock_tile, color);
        int p = Ui.dp(a, 5);
        lock.setPadding(p, p, p, p);
        lock.setBackground(Ui.shape(ink, Ui.dp(a, 13), color, Ui.dp(a, 2)));
        f.addView(lock, new FrameLayout.LayoutParams(Ui.dp(a, 26), Ui.dp(a, 26), Gravity.BOTTOM | Gravity.END));
        box.addView(f, new LinearLayout.LayoutParams(Ui.dp(a, 66), Ui.dp(a, 66)));
        TextView n = Ui.oneLine(Ui.text(a, name, 13, false, soft(0.86f)));
        n.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams nl = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        nl.topMargin = Ui.dp(a, 6);
        box.addView(n, nl);
        return Ui.springy(box);
    }

    /** Those in the middle of the page: four in a row and two rows; more than eight are on the next pages, with a swipe to the side. */
    void apps(java.util.List<View> all) {
        if (all.size() <= 8) {
            Ui.add(middle, page(all), 34);
            return;
        }
        final int pages = (all.size() + 7) / 8;
        LinearLayout strip = new LinearLayout(a);
        for (int i = 0; i < pages; i++) strip.addView(page(all.subList(i * 8, Math.min(all.size(), i * 8 + 8))), new LinearLayout.LayoutParams(1, ViewGroup.LayoutParams.WRAP_CONTENT)); // as wide as the row: see Pages
        final LinearLayout dots = new LinearLayout(a);
        dots.setGravity(Gravity.CENTER);
        for (int i = 0; i < pages; i++) {
            View d = new View(a);
            LinearLayout.LayoutParams dl = new LinearLayout.LayoutParams(Ui.dp(a, 7), Ui.dp(a, 7));
            dl.leftMargin = dl.rightMargin = Ui.dp(a, 4);
            dots.addView(d, dl);
        }
        Pages p = new Pages(a, pages, n -> {
            for (int i = 0; i < dots.getChildCount(); i++) dots.getChildAt(i).setBackground(Ui.shape(soft(i == n ? 1f : 0.32f), Ui.dp(a, 4), 0, 0));
        });
        p.addView(strip);
        Ui.add(middle, p, 34);
        Ui.add(middle, dots, 14);
    }

    private View page(java.util.List<View> all) {
        LinearLayout rows = new LinearLayout(a);
        rows.setOrientation(LinearLayout.VERTICAL);
        rows.setClipChildren(false);
        for (int i = 0; i < all.size(); i += 4) {
            LinearLayout row = new LinearLayout(a);
            row.setClipChildren(false);
            for (int k = i; k < i + 4; k++) {
                boolean one = k < all.size(); // an empty place has no height of its own: it would take all there is
                row.addView(one ? all.get(k) : new View(a), new LinearLayout.LayoutParams(0, one ? ViewGroup.LayoutParams.WRAP_CONTENT : 1, 1f));
            }
            Ui.add(rows, row, i == 0 ? 0 : 18);
        }
        return rows;
    }

    /** Pages side by side: a swipe goes to the next one and stops there. */
    private static final class Pages extends android.widget.HorizontalScrollView {
        private final int pages;
        private int wide = 1;
        private final java.util.function.IntConsumer shown;
        private int at;

        /** The next page starts exactly at the edge (the pages around this one let things draw past theirs). */
        @Override
        protected void onSizeChanged(int w, int h, int oldW, int oldH) {
            super.onSizeChanged(w, h, oldW, oldH);
            setClipBounds(new android.graphics.Rect(0, -h, w, 2 * h));
        }

        Pages(Context c, int pages, java.util.function.IntConsumer shown) {
            super(c);
            this.pages = pages;
            this.shown = shown;
            setHorizontalScrollBarEnabled(false);
            setOverScrollMode(OVER_SCROLL_NEVER);
            shown.accept(0);
        }

        @Override
        protected void onMeasure(int w, int h) {
            wide = Math.max(1, MeasureSpec.getSize(w));
            ViewGroup strip = (ViewGroup) getChildAt(0);
            for (int i = 0; strip != null && i < strip.getChildCount(); i++) strip.getChildAt(i).getLayoutParams().width = wide;
            super.onMeasure(w, h);
        }

        private void go(int n) {
            at = Math.max(0, Math.min(pages - 1, n));
            shown.accept(at);
            post(() -> smoothScrollTo(at * wide, 0));
        }

        @Override
        public void fling(int v) {
            if (Math.abs(v) > 300) go(at + (v > 0 ? 1 : -1));
        }

        @Override
        public boolean onTouchEvent(android.view.MotionEvent e) {
            boolean r = super.onTouchEvent(e);
            if ((e.getAction() == android.view.MotionEvent.ACTION_UP || e.getAction() == android.view.MotionEvent.ACTION_CANCEL) && getScrollX() != at * wide) {
                int near = Math.round(getScrollX() / (float) wide);
                if (near != at || Math.abs(getScrollX() - at * wide) < wide / 2) go(near == at ? at : near);
            }
            return r;
        }
    }

    /** A round button with a small name under it, for a row of them (rounds()). */
    View round(int icon, String name, String what, View.OnClickListener l) {
        LinearLayout box = new LinearLayout(a);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER_HORIZONTAL);
        box.setContentDescription(what);
        box.setClickable(true);
        box.setFocusable(true);
        box.setOnClickListener(l);
        ImageView i = Ui.icon(a, icon, ink);
        int p = Ui.dp(a, 17);
        i.setPadding(p, p, p, p);
        i.setBackground(Ui.shape(soft(0.13f), Ui.dp(a, 29), 0, 0));
        box.addView(i, new LinearLayout.LayoutParams(Ui.dp(a, 58), Ui.dp(a, 58)));
        TextView n = Ui.oneLine(Ui.text(a, name, 13, false, soft(0.86f)));
        n.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams nl = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        nl.topMargin = Ui.dp(a, 8);
        box.addView(n, nl);
        return Ui.springy(box);
    }

    void rounds(java.util.List<View> all) {
        LinearLayout row = new LinearLayout(a);
        row.setClipChildren(false);
        for (View v : all) row.addView(v, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        Ui.add(bottom, row, bottom.getChildCount() == 0 ? 0 : 20);
    }

    /* ---------------- the panel over it ---------------- */

    private View panel;
    private PullDown pull;
    /** The color and the shield are the window's (show), not the page's. */
    private boolean behind;

    /** What can be pulled down over this page: with a button (pull()), or by swiping the page down. */
    Stage panel(View content) {
        panel = content;
        return this;
    }

    void pull() {
        if (pull != null) pull.open();
    }

    /** True when the panel was down and goes up now. */
    boolean pushUp() {
        return pull != null && pull.close();
    }

    void show() {
        final Activity a = (Activity) this.a;
        behind = true;
        a.setContentView(view(true));
        a.getWindow().setBackgroundDrawable(new Watermark(a, color, ink, unlocked)); // the window's own: under the bars too
        Theme.bars(a, color, color);
        Theme.through(a);
        if (pull != null) pull.shut = () -> Theme.through(a);
    }

    /** whole: it is the whole screen, not a part of a page of its own. */
    View view(boolean whole) {
        LinearLayout root = new LinearLayout(a);
        root.setOrientation(LinearLayout.VERTICAL);
        int side = Ui.gutter(a);
        root.setPadding(side, Ui.dp(a, 28), side, Ui.dp(a, 14));
        root.setClipChildren(false);
        root.setClipToPadding(false);
        root.addView(new View(a), new LinearLayout.LayoutParams(0, 0, 1f));
        middle.setPadding(Ui.dp(a, 8), 0, Ui.dp(a, 8), 0);
        middle.setClipToPadding(false); // an icon is moved a little to the left there
        middle.setClipChildren(false);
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
        if (!whole) scroll.setBackgroundColor(color);
        else if (!behind) scroll.setBackground(new Watermark(a, color, ink, unlocked));
        scroll.addView(root);
        if (panel == null) return scroll;
        FrameLayout page = new FrameLayout(a);
        page.addView(scroll, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        FrameLayout grip = new FrameLayout(a); // a small handle at the top says that something can be pulled down
        View bar = new View(a);
        bar.setBackground(Ui.shape(soft(0.38f), Ui.dp(a, 3), 0, 0));
        FrameLayout.LayoutParams bl2 = new FrameLayout.LayoutParams(Ui.dp(a, 36), Ui.dp(a, 5), Gravity.CENTER_HORIZONTAL);
        bl2.topMargin = Ui.dp(a, 12);
        grip.addView(bar, bl2);
        grip.setContentDescription("Pull down to ask");
        grip.setOnClickListener(v -> pull());
        page.addView(grip, new FrameLayout.LayoutParams(Ui.dp(a, 96), Ui.dp(a, 44), Gravity.TOP | Gravity.CENTER_HORIZONTAL));
        pull = new PullDown((Activity) a, page, scroll, panel, color, whole);
        return pull;
    }
}
