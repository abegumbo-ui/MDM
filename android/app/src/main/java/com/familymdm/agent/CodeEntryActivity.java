package com.familymdm.agent;

import android.animation.ObjectAnimator;
import android.animation.ValueAnimator;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.InputMethodManager;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Every code prompt in the app (the parent code, the app PIN, one-time install and remove codes): what the code is for, a dot for each number
 * typed, and a number pad that takes the room there is, so nothing ever has to be scrolled. "ABC" switches to the keyboard for codes with
 * letters. This page only collects the code and hands it back via onActivityResult; the caller does its own check (CodeRedeem, Master.check,
 * AppPin.check) and opens it again with EXTRA_ERROR when the code was wrong.
 */
public class CodeEntryActivity extends Screen {
    static final String EXTRA_TITLE = "title";
    static final String EXTRA_SUBTITLE = "subtitle";
    static final String EXTRA_BUTTON = "button";
    static final String EXTRA_CODE = "code";
    /** Why the last try did not work: shown in red instead of the line under the title. */
    static final String EXTRA_ERROR = "error";

    private final StringBuilder typed = new StringBuilder();
    private Dots dots;
    private EditText letters;
    private Pad pad;
    private TextView line, numbers;
    private android.widget.Button go;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Theme t = Ui.th(this);
        int side = Ui.gutter(this);
        boolean small = getResources().getConfiguration().screenHeightDp < 620;
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(t.bg);

        LinearLayout bar = new LinearLayout(this);
        ImageView close = Ui.icon(this, R.drawable.ic_close, t.text);
        int p = Ui.dp(this, 12);
        close.setPadding(p, p, p, p);
        close.setContentDescription("Close");
        close.setBackground(Ui.press(this, 0, 24));
        close.setOnClickListener(v -> onBackPressed());
        LinearLayout.LayoutParams cl = new LinearLayout.LayoutParams(Ui.dp(this, 48), Ui.dp(this, 48));
        cl.leftMargin = side - Ui.dp(this, 13);
        cl.topMargin = Ui.dp(this, 2);
        bar.addView(close, cl);
        root.addView(bar);

        LinearLayout words = new LinearLayout(this);
        words.setOrientation(LinearLayout.VERTICAL);
        words.setGravity(Gravity.CENTER_HORIZONTAL);
        words.setPadding(side + Ui.dp(this, 8), Ui.dp(this, small ? 0 : 10), side + Ui.dp(this, 8), 0);
        if (!small) words.addView(Ui.icon(this, R.drawable.ic_lock_tile, t.text), new LinearLayout.LayoutParams(Ui.dp(this, 30), Ui.dp(this, 30)));
        TextView title = Ui.text(this, nonNull(getIntent().getStringExtra(EXTRA_TITLE), "Enter a code"), 25, true, t.text);
        title.setGravity(Gravity.CENTER);
        Ui.add(words, title, small ? 0 : 14);
        String error = getIntent().getStringExtra(EXTRA_ERROR);
        line = Ui.text(this, error != null ? error : nonNull(getIntent().getStringExtra(EXTRA_SUBTITLE), ""), 15, false, error != null ? t.error : t.muted);
        line.setGravity(Gravity.CENTER);
        line.setLineSpacing(0f, 1.15f);
        line.setMinHeight(Ui.dp(this, 20));
        Ui.add(words, line, 7);
        root.addView(words);

        dots = new Dots(this);
        LinearLayout.LayoutParams dl = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(this, 18));
        dl.topMargin = Ui.dp(this, small ? 14 : 28);
        dl.bottomMargin = Ui.dp(this, small ? 12 : 22);
        root.addView(dots, dl);

        letters = Ui.field(this, "Code");
        letters.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        letters.setTypeface(Ui.REGULAR); // Android gives a password field its own typeface
        letters.setImeOptions(android.view.inputmethod.EditorInfo.IME_ACTION_DONE);
        letters.setOnEditorActionListener((v, id, e) -> {
            submit();
            return true;
        });
        letters.addTextChangedListener(new android.text.TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) {}
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) {}
            @Override public void afterTextChanged(android.text.Editable s) { ready(); }
        });
        letters.setVisibility(View.GONE);
        LinearLayout.LayoutParams ll = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        ll.leftMargin = ll.rightMargin = side;
        ll.topMargin = Ui.dp(this, 24);
        root.addView(letters, ll);

        pad = new Pad(this);
        for (String k : new String[]{"1", "2", "3", "4", "5", "6", "7", "8", "9", "ABC", "0", "⌫"}) pad.addView(key(k));
        root.addView(pad, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        go = Ui.button(this, nonNull(getIntent().getStringExtra(EXTRA_BUTTON), "OK"), Ui.FILLED, v -> submit());
        LinearLayout.LayoutParams gl = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        gl.leftMargin = gl.rightMargin = side;
        gl.topMargin = Ui.dp(this, small ? 10 : 18);
        gl.bottomMargin = Ui.dp(this, small ? 10 : 18);
        root.addView(go, gl);
        numbers = Ui.text(this, "Use the number pad", 15, true, t.link);
        numbers.setGravity(Gravity.CENTER);
        numbers.setPadding(p, p, p, p);
        numbers.setVisibility(View.GONE);
        numbers.setOnClickListener(v -> write(false));
        root.addView(numbers);
        ready();
        setContentView(root);

        if (error != null) {
            dots.post(() -> {
                ObjectAnimator shake = ObjectAnimator.ofFloat(dots, "translationX", 0, -22, 20, -14, 10, -5, 0);
                shake.setDuration(420);
                shake.start();
                dots.performHapticFeedback(android.os.Build.VERSION.SDK_INT >= 30 ? HapticFeedbackConstants.REJECT : HapticFeedbackConstants.LONG_PRESS);
            });
        }
    }

    private View key(final String k) {
        Theme t = Ui.th(this);
        boolean digit = Character.isDigit(k.charAt(0));
        View v;
        if (k.equals("⌫")) {
            ImageView i = Ui.icon(this, R.drawable.ic_backspace, t.text);
            i.setScaleType(ImageView.ScaleType.CENTER_INSIDE);
            int p = Ui.dp(this, 18);
            i.setPadding(p, p, p, p);
            i.setOnLongClickListener(x -> {
                typed.setLength(0);
                changed();
                return true;
            });
            v = i;
        } else {
            TextView b = Ui.text(this, k, digit ? 30 : 15, !digit, digit ? t.text : t.muted);
            b.setGravity(Gravity.CENTER);
            b.setLetterSpacing(0f);
            v = b;
        }
        v.setContentDescription(k.equals("⌫") ? "Delete" : k.equals("ABC") ? "Type letters" : k);
        v.setBackground(Ui.press(this, digit ? t.surface : 0, 60));
        v.setOnClickListener(x -> {
            x.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP);
            press(k);
        });
        return Ui.springy(v);
    }

    private void press(String k) {
        if (k.equals("ABC")) {
            write(true);
            return;
        }
        if (k.equals("⌫")) {
            if (typed.length() > 0) typed.setLength(typed.length() - 1);
        } else if (typed.length() < 64) typed.append(k);
        changed();
    }

    private void changed() {
        if (getIntent().getStringExtra(EXTRA_ERROR) != null) { // typing again: what it is for, not what went wrong
            getIntent().removeExtra(EXTRA_ERROR);
            line.setText(nonNull(getIntent().getStringExtra(EXTRA_SUBTITLE), ""));
            line.setTextColor(Ui.th(this).muted);
        }
        dots.set(typed.length());
        ready();
    }

    private String code() {
        return letters.getVisibility() == View.VISIBLE ? letters.getText().toString() : typed.toString();
    }

    private void ready() {
        boolean on = !code().isEmpty();
        go.setEnabled(on);
        go.setAlpha(on ? 1f : 0.4f);
    }

    /** Codes with letters: the keyboard instead of the pad, keeping what was typed; and back. */
    private void write(boolean on) {
        if (on) {
            letters.setText(typed.toString());
            letters.setSelection(letters.getText().length());
        } else {
            typed.setLength(0);
            typed.append(letters.getText().toString());
        }
        letters.setVisibility(on ? View.VISIBLE : View.GONE);
        numbers.setVisibility(on ? View.VISIBLE : View.GONE);
        dots.setVisibility(on ? View.GONE : View.VISIBLE);
        pad.setVisibility(on ? View.GONE : View.VISIBLE);
        dots.set(typed.length());
        ready();
        InputMethodManager im = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
        if (im == null) return;
        if (on) {
            letters.requestFocus();
            letters.post(() -> im.showSoftInput(letters, 0));
        } else im.hideSoftInputFromWindow(letters.getWindowToken(), 0);
    }

    private void submit() {
        if (code().isEmpty()) return;
        setResult(RESULT_OK, new Intent().putExtra(EXTRA_CODE, code()));
        finish();
        overridePendingTransition(0, 0);
    }

    @Override
    public void onBackPressed() {
        setResult(RESULT_CANCELED);
        finish();
    }

    private static String nonNull(String s, String fallback) {
        return s == null ? fallback : s;
    }

    /** A dot for each number typed; four empty ones to begin with. */
    private static final class Dots extends View {
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Theme t;
        private int n;
        private float pop = 1f;

        Dots(Context c) {
            super(c);
            t = Ui.th(c);
        }

        void set(int count) {
            boolean more = count > n;
            n = count;
            setContentDescription(count + (count == 1 ? " number typed" : " numbers typed"));
            if (more) {
                ValueAnimator a = ValueAnimator.ofFloat(0.3f, 1f);
                a.setDuration(130);
                a.addUpdateListener(x -> {
                    pop = (float) x.getAnimatedValue();
                    invalidate();
                });
                a.start();
            } else pop = 1f;
            invalidate();
        }

        @Override
        protected void onDraw(Canvas g) {
            int all = Math.max(4, n);
            float d = Ui.px(getContext(), 1), r = 6.5f * d, step = Math.min(30 * d, (getWidth() - 60 * d) / all), x = getWidth() / 2f - step * (all - 1) / 2f, y = getHeight() / 2f;
            for (int i = 0; i < all; i++, x += step) {
                if (i < n) {
                    paint.setStyle(Paint.Style.FILL);
                    paint.setColor(t.text);
                    g.drawCircle(x, y, r * (i == n - 1 ? pop : 1f), paint);
                } else {
                    paint.setStyle(Paint.Style.STROKE);
                    paint.setStrokeWidth(2 * d);
                    paint.setColor(Ui.mix(t.text, t.bg, 0.22f));
                    g.drawCircle(x, y, r - d, paint);
                }
            }
        }
    }

    /** Three round keys to a row, four rows, as big as the room allows. */
    private static final class Pad extends ViewGroup {
        private int key, gapX, gapY;

        Pad(Context c) {
            super(c);
            setClipChildren(false);
            gapX = Ui.dp(c, 24);
        }

        @Override
        protected void onMeasure(int wSpec, int hSpec) {
            int w = MeasureSpec.getSize(wSpec), h = MeasureSpec.getSize(hSpec);
            gapY = h < Ui.dp(getContext(), 290) ? Ui.dp(getContext(), 5) : Ui.dp(getContext(), 12);
            key = Math.max(Ui.dp(getContext(), 40), Math.min(Ui.dp(getContext(), 78), Math.min((w - 2 * gapX - Ui.dp(getContext(), 32)) / 3, (h - 3 * gapY) / 4)));
            int s = MeasureSpec.makeMeasureSpec(key, MeasureSpec.EXACTLY);
            for (int i = 0; i < getChildCount(); i++) getChildAt(i).measure(s, s);
            setMeasuredDimension(w, h);
        }

        @Override
        protected void onLayout(boolean changed, int l, int t, int r, int b) {
            int x0 = (r - l - 3 * key - 2 * gapX) / 2, y0 = Math.max(0, (b - t - 4 * key - 3 * gapY) / 2);
            for (int i = 0; i < getChildCount(); i++) {
                int x = x0 + i % 3 * (key + gapX), y = y0 + i / 3 * (key + gapY);
                getChildAt(i).layout(x, y, x + key, y + key);
            }
        }
    }
}
