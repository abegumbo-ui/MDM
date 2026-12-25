package com.familymdm.agent;

import android.animation.ValueAnimator;
import android.app.Activity;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.VelocityTracker;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;

/**
 * A page with a panel above it that is pulled down: with a button, or by swiping the page down. It follows the finger, and goes back up with a
 * swipe, a press beside it, or Back. The page stays as empty as it can be, and what can be asked for is one pull away.
 */
final class PullDown extends FrameLayout {
    private final Activity a;
    private final View page, scrolls, shade;
    private final LinearLayout panel;
    private final ScrollView scroll;
    private final int pageColor, panelColor, slop;
    /** The phone's bars take the colors of the page and the panel (not when the page is only a part of the screen). */
    private final boolean bars;
    private float open, downX, downY, from;
    private boolean dragging;
    private VelocityTracker speed;
    private ValueAnimator run;
    private int tallest, wide;

    /** scrolls: the part of the page that scrolls, when it does not all fit. */
    PullDown(Activity a, View page, View scrolls, View content, int pageColor, boolean bars) {
        super(a);
        this.a = a;
        this.page = page;
        this.scrolls = scrolls;
        this.pageColor = pageColor;
        this.bars = bars;
        Theme t = Theme.get(a);
        panelColor = Sheet.fill(t);
        slop = ViewConfiguration.get(a).getScaledTouchSlop();
        a.getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);

        addView(page, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));
        shade = new View(a);
        shade.setBackgroundColor(Color.BLACK);
        shade.setContentDescription("Close");
        shade.setOnClickListener(v -> settle(false));
        addView(shade, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));

        panel = new LinearLayout(a);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setClickable(true);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(panelColor);
        float r = Ui.dp(a, t.sheet);
        bg.setCornerRadii(new float[]{0, 0, 0, 0, r, r, r, r});
        panel.setBackground(bg);
        if (android.os.Build.VERSION.SDK_INT >= 28) panel.setAccessibilityPaneTitle("Ask");
        scroll = new ScrollView(a);
        scroll.setVerticalScrollBarEnabled(false);
        scroll.setDefaultFocusHighlightEnabled(false);
        int side = Ui.dp(a, 24);
        LinearLayout inner = new LinearLayout(a);
        inner.setOrientation(LinearLayout.VERTICAL);
        inner.setPadding(side, Ui.dp(a, 20), side, Ui.dp(a, 6));
        inner.addView(content, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        scroll.addView(inner);
        panel.addView(scroll, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        View grip = new View(a);
        grip.setBackground(Ui.shape(Ui.mix(t.text, panelColor, 0.2f), Ui.dp(a, 3), 0, 0));
        LinearLayout.LayoutParams gl = new LinearLayout.LayoutParams(Ui.dp(a, 36), Ui.dp(a, 4));
        gl.gravity = Gravity.CENTER_HORIZONTAL;
        gl.topMargin = Ui.dp(a, 12);
        gl.bottomMargin = Ui.dp(a, 10);
        panel.addView(grip, gl);
        addView(panel, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT, Gravity.TOP | Gravity.CENTER_HORIZONTAL));
        set(0f);
    }

    /** The page's own size does not change while the keyboard is up; the panel gets what is left above it. */
    @Override
    protected void onMeasure(int w, int h) {
        int width = MeasureSpec.getSize(w), height = MeasureSpec.getSize(h);
        if (width != wide) {
            wide = width;
            tallest = 0;
        }
        tallest = Math.max(tallest, height);
        LayoutParams lp = (LayoutParams) panel.getLayoutParams();
        lp.width = width > Ui.dp(a, 640) ? Ui.dp(a, 600) : LayoutParams.MATCH_PARENT;
        super.onMeasure(w, h);
        panel.measure(MeasureSpec.makeMeasureSpec(lp.width > 0 ? lp.width : width, MeasureSpec.EXACTLY),
                MeasureSpec.makeMeasureSpec(Math.max(Ui.dp(a, 120), height - (height < tallest ? 0 : Ui.dp(a, 72))), MeasureSpec.AT_MOST));
        page.measure(MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(tallest, MeasureSpec.EXACTLY));
    }

    @Override
    protected void onLayout(boolean changed, int l, int t, int r, int b) {
        super.onLayout(changed, l, t, r, b);
        page.layout(0, 0, r - l, tallest);
        panel.setTranslationY((open - 1f) * panel.getHeight());
    }

    private void set(float o) {
        open = Math.max(0f, Math.min(1f, o));
        panel.setTranslationY((open - 1f) * panel.getHeight());
        panel.setVisibility(open == 0f ? INVISIBLE : VISIBLE);
        shade.setAlpha(open * 0.5f);
        shade.setVisibility(open == 0f ? GONE : VISIBLE);
        page.setImportantForAccessibility(open == 0f ? IMPORTANT_FOR_ACCESSIBILITY_AUTO : IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        if (bars) Theme.bars(a, Ui.mix(panelColor, pageColor, open), Ui.mix(Color.BLACK, pageColor, open * 0.5f));
        if (open == 0f && shut != null) shut.run();
    }

    /** What to do each time it is all the way up again. */
    Runnable shut;

    void open() {
        settle(true);
    }

    /** True when there was something to close (for Back). */
    boolean close() {
        if (open == 0f) return false;
        settle(false);
        return true;
    }

    private void settle(boolean to) {
        if (run != null) run.cancel();
        if (!to) {
            InputMethodManager im = (InputMethodManager) a.getSystemService(Activity.INPUT_METHOD_SERVICE);
            if (im != null) im.hideSoftInputFromWindow(getWindowToken(), 0);
            View f = panel.findFocus();
            if (f != null) f.clearFocus();
        }
        float end = to ? 1f : 0f;
        run = ValueAnimator.ofFloat(open, end);
        run.setDuration((long) (120 + 220 * Math.abs(end - open)));
        run.setInterpolator(new android.view.animation.PathInterpolator(0.2f, 0f, 0f, 1f));
        run.addUpdateListener(v -> set((float) v.getAnimatedValue()));
        run.start();
    }

    /** Is this the start of pulling the panel down (or pushing it up)? */
    private boolean startsDrag(MotionEvent e) {
        float dx = e.getX() - downX, dy = e.getY() - downY;
        if (Math.abs(dy) < slop || Math.abs(dy) < Math.abs(dx) * 1.2f) return false;
        if (open < 1f) return dy > 0 ? !scrolls.canScrollVertically(-1) : open > 0f;
        // Down already: up again with a swipe up, unless that scrolls what is in it.
        boolean inPanel = downY < panel.getHeight();
        return dy < 0 && (!inPanel || !scroll.canScrollVertically(1));
    }

    private void begin(MotionEvent e) {
        dragging = true;
        if (run != null) run.cancel();
        from = open;
        downY = e.getY();
        if (getParent() != null) getParent().requestDisallowInterceptTouchEvent(true);
    }

    @Override
    public boolean onInterceptTouchEvent(MotionEvent e) {
        switch (e.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                downX = e.getX();
                downY = e.getY();
                dragging = false;
                if (speed != null) speed.recycle();
                speed = VelocityTracker.obtain();
                speed.addMovement(e);
                return false;
            case MotionEvent.ACTION_MOVE:
                if (speed != null) speed.addMovement(e);
                if (!dragging && startsDrag(e)) begin(e);
                return dragging;
            default:
                return dragging;
        }
    }

    @Override
    public boolean onTouchEvent(MotionEvent e) {
        if (speed != null) speed.addMovement(e);
        switch (e.getActionMasked()) {
            case MotionEvent.ACTION_MOVE:
                if (!dragging && startsDrag(e)) begin(e);
                if (dragging && panel.getHeight() > 0) set(from + (e.getY() - downY) / panel.getHeight());
                return true;
            case MotionEvent.ACTION_UP:
            case MotionEvent.ACTION_CANCEL:
                if (dragging) {
                    float v = 0;
                    if (speed != null) {
                        speed.computeCurrentVelocity(1000);
                        v = speed.getYVelocity();
                    }
                    int quick = Ui.dp(a, 500);
                    settle(v > quick || (v > -quick && open > (from < 0.5f ? 0.25f : 0.75f)));
                }
                dragging = false;
                return true;
            default:
                return true;
        }
    }

    @Override
    protected void onDetachedFromWindow() {
        super.onDetachedFromWindow();
        if (run != null) run.cancel();
        if (speed != null) {
            speed.recycle();
            speed = null;
        }
    }
}
