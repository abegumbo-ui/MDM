package com.familymdm.agent;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/**
 * One LockGuard page: a big title (or, on Home, the block of strong color) that shrinks into a bar at the top while scrolling, the content,
 * and the bar with Home, Ask, Apps and Parent at the bottom. Showing a page again keeps the place it was scrolled to, so a list that is
 * filled in again (an update that finishes, an answer that comes in) does not jump.
 */
final class Page {
    private static final Object SCROLL = "lockguard-page";
    private static final int BAR = 52;

    final Activity a;
    /** The page itself, filled with put(). */
    final Ui.Col body;
    private final Theme t;
    private final LinearLayout bar, tools;
    private final TextView small;
    private final View line;
    private View hero, big;
    private int heroColor;
    private int nav = -1;
    private boolean fixedBar;

    Page(Activity a) {
        this.a = a;
        t = Theme.get(a);
        body = new Ui.Col(a);
        bar = new LinearLayout(a);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(t.bg);
        bar.setClickable(true); // what slides under it is not pressed by mistake
        small = Ui.oneLine(Ui.text(a, "", 17, true, t.text));
        LinearLayout.LayoutParams sl = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        sl.leftMargin = Ui.gutter(a);
        bar.addView(small, sl);
        tools = new LinearLayout(a);
        tools.setPadding(0, 0, Ui.gutter(a) - Ui.dp(a, 12), 0);
        bar.addView(tools);
        line = new View(a);
        line.setBackgroundColor(t.outline);
    }

    /** The name of the page, big at its top and small in the bar once that is out of sight. */
    Page title(String s) {
        small.setText(s);
        TextView b = Ui.text(a, s, 32, true, t.text);
        if (android.os.Build.VERSION.SDK_INT >= 28) b.setAccessibilityHeading(true);
        b.setPadding(0, Ui.dp(a, fixedBar ? 2 : 20), 0, Ui.dp(a, 12));
        big = b;
        Ui.put(body, b, 0);
        return this;
    }

    /** A page one step in: an arrow back at the top left. Before title(). */
    Page back() {
        fixedBar = true;
        ImageView b = tool(R.drawable.ic_back, "Back", v -> a.onBackPressed());
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(Ui.dp(a, 48), Ui.dp(a, 48));
        lp.leftMargin = Ui.gutter(a) - Ui.dp(a, 14);
        bar.addView(b, 0, lp);
        ((LinearLayout.LayoutParams) small.getLayoutParams()).leftMargin = Ui.dp(a, 4);
        return this;
    }

    /** Something to press at the top right. */
    ImageView action(int icon, String what, View.OnClickListener l) {
        ImageView i = tool(icon, what, l);
        tools.addView(i, new LinearLayout.LayoutParams(Ui.dp(a, 48), Ui.dp(a, 48)));
        return i;
    }

    private ImageView tool(int icon, String what, View.OnClickListener l) {
        ImageView i = Ui.icon(a, icon, t.text);
        int p = Ui.dp(a, 12);
        i.setPadding(p, p, p, p);
        i.setContentDescription(what);
        i.setBackground(Ui.press(a, Color.TRANSPARENT, 24));
        i.setOnClickListener(l);
        return i;
    }

    /** Home's block of strong color at the top, up to and behind the clock. name: what the bar says once it is out of sight. */
    Page hero(View h, int color, String name) {
        hero = h;
        heroColor = color;
        small.setText(name);
        body.addView(h, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return this;
    }

    Page nav(int which) {
        nav = which;
        return this;
    }

    Page put(View v, int topMarginDp) {
        Ui.put(body, v, topMarginDp);
        return this;
    }

    void show() {
        body.setPadding(0, fixedBar ? Ui.dp(a, BAR) : 0, 0, Ui.dp(a, 28));
        Scroll scroll = new Scroll(a);
        View old = a.getWindow().getDecorView().findViewWithTag(SCROLL);
        if (old != null) scroll.want = old.getScrollY();
        scroll.setTag(SCROLL);
        scroll.setVerticalScrollBarEnabled(false);
        scroll.setFillViewport(true);
        scroll.setDefaultFocusHighlightEnabled(false); // else the whole page turns gray after a key press
        scroll.addView(body);
        FrameLayout top = new FrameLayout(a);
        top.addView(scroll, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        top.addView(bar, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(a, BAR)));
        FrameLayout.LayoutParams ll = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, Ui.dp(a, 1) / 2));
        ll.topMargin = Ui.dp(a, BAR);
        top.addView(line, ll);
        final View below = nav >= 0 ? Ui.bottomNav(a, nav) : null;
        LinearLayout frame = new LinearLayout(a) {
            private int tallest;

            @Override
            protected void onMeasure(int w, int h) {
                int high = MeasureSpec.getSize(h);
                tallest = Math.max(tallest, high);
                if (below != null) below.setVisibility(tallest - high > Ui.dp(a, 140) ? GONE : VISIBLE); // the keyboard is up
                super.onMeasure(w, h);
            }
        };
        frame.setOrientation(LinearLayout.VERTICAL);
        frame.setBackgroundColor(t.bg);
        frame.addView(top, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        if (below != null) frame.addView(below, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        scroll.setOnScrollChangeListener((v, x, y, ox, oy) -> scrolled(y));
        a.setContentView(frame);
        scrolled(scroll.want);
    }

    /** How much of the big title (or of Home's block) is out of sight decides what the bar at the top shows. */
    private void scrolled(int y) {
        float p;
        if (hero != null) p = hero.getHeight() == 0 ? 0f : (y - hero.getHeight() + Ui.dp(a, BAR + 30)) / Ui.px(a, 30);
        else if (big != null) p = big.getHeight() == 0 ? 0f : (y - (big.getBottom() - Ui.dp(a, fixedBar ? BAR + 20 : 34))) / Ui.px(a, 14);
        else p = 0f;
        p = Math.max(0f, Math.min(1f, p));
        small.setAlpha(p);
        line.setAlpha(p);
        if (!fixedBar) {
            bar.setAlpha(p);
            bar.setVisibility(p == 0f ? View.INVISIBLE : View.VISIBLE);
        }
        if (hero != null) Theme.bars(a, p == 0f ? heroColor : Ui.mix(t.bg, heroColor, p), t.navBg);
    }

    /** The tab that is open was pressed again: back to its top. */
    static void toTop(Activity a) {
        View s = a.getWindow().getDecorView().findViewWithTag(SCROLL);
        if (s instanceof ScrollView) ((ScrollView) s).smoothScrollTo(0, 0);
    }

    /** Opens a page one step in: it slides in over the one it came from. */
    static void open(Activity a, Intent i) {
        a.startActivity(i);
        a.overridePendingTransition(R.anim.page_in, R.anim.stay);
    }

    /** ...and slides away again. Called from finish() of such a page. */
    static void closing(Activity a) {
        a.overridePendingTransition(R.anim.stay, R.anim.page_out);
    }

    /** Starts at the place the page had before it was drawn again. */
    private static final class Scroll extends ScrollView {
        int want;

        Scroll(Activity a) {
            super(a);
        }

        @Override
        protected void onLayout(boolean changed, int l, int t, int r, int b) {
            super.onLayout(changed, l, t, r, b);
            if (want > 0) {
                int w = want;
                want = 0;
                scrollTo(0, w);
            }
        }
    }
}
