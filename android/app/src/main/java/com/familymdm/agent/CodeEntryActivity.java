package com.familymdm.agent;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Every code prompt in the app (App PIN unlock, the Administrator bypass from the lock screen, the one-time install/uninstall codes):
 * a shield, a title, dots for what is typed and a big number pad. "ABC" switches to the keyboard for codes with letters. This activity
 * only collects the typed code and hands it back via onActivityResult; the caller still does its own check (CodeRedeem, Master.check,
 * AppPin.check), exactly as before.
 */
public class CodeEntryActivity extends Activity {
    static final String EXTRA_TITLE = "title";
    static final String EXTRA_SUBTITLE = "subtitle";
    static final String EXTRA_BUTTON = "button";
    static final String EXTRA_CODE = "code";

    private final StringBuilder typed = new StringBuilder();
    private TextView dots;
    private EditText letters;
    private LinearLayout pad;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER_HORIZONTAL);
        root.setBackgroundColor(Ui.color(this, R.color.m3_surface));
        int side = Ui.dp(this, 24);
        root.setPadding(side, Ui.dp(this, 40), side, Ui.dp(this, 24));

        LinearLayout badge = new LinearLayout(this);
        badge.setGravity(Gravity.CENTER);
        GradientDrawable bb = new GradientDrawable();
        bb.setColor(Ui.th(this) == Theme.CLASSIC ? 0xFF2B2D5C : Ui.th(this).accentContainer);
        bb.setCornerRadius(Ui.dp(this, 20));
        badge.setBackground(bb);
        ImageView shield = new ImageView(this);
        shield.setImageResource(R.drawable.ic_shield);
        shield.setColorFilter(Ui.color(this, R.color.m3_primary));
        badge.addView(shield, new LinearLayout.LayoutParams(Ui.dp(this, 30), Ui.dp(this, 30)));
        root.addView(badge, new LinearLayout.LayoutParams(Ui.dp(this, 64), Ui.dp(this, 64)));

        TextView title = Ui.headline(this, nonNull(getIntent().getStringExtra(EXTRA_TITLE), "Enter a code"));
        title.setTextSize(24);
        title.setTypeface(Ui.th(this).heading);
        title.setGravity(Gravity.CENTER);
        Ui.add(root, title, 14);

        String subtitle = getIntent().getStringExtra(EXTRA_SUBTITLE);
        if (subtitle != null && !subtitle.isEmpty()) {
            TextView sub = Ui.body(this, subtitle, true);
            sub.setGravity(Gravity.CENTER);
            Ui.add(root, sub, 6);
        }

        dots = new TextView(this);
        dots.setGravity(Gravity.CENTER);
        dots.setTextSize(26);
        dots.setLetterSpacing(0.3f);
        dots.setTextColor(Ui.color(this, R.color.m3_primary));
        dots.setMinHeight(Ui.dp(this, 40));
        Ui.add(root, dots, 18);
        showDots();

        letters = Ui.field(this, "Code");
        letters.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        letters.setGravity(Gravity.CENTER);
        letters.setVisibility(View.GONE);
        Ui.add(root, letters, 12);

        pad = new LinearLayout(this);
        pad.setOrientation(LinearLayout.VERTICAL);
        String[][] keys = {{"1", "2", "3"}, {"4", "5", "6"}, {"7", "8", "9"}, {"ABC", "0", "⌫"}};
        for (int r = 0; r < keys.length; r++) {
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            for (int k = 0; k < 3; k++) {
                final String key = keys[r][k];
                boolean digit = key.length() == 1 && Character.isDigit(key.charAt(0));
                TextView b = new TextView(this);
                b.setText(key);
                b.setGravity(Gravity.CENTER);
                b.setTextSize(digit ? 24 : key.equals("ABC") ? 14 : 22);
                b.setTypeface(digit ? Typeface.DEFAULT : Typeface.DEFAULT_BOLD);
                b.setTextColor(key.equals("ABC") ? (Ui.th(this) == Theme.CLASSIC ? 0xFFA5A8FF : Ui.th(this).accent) : Ui.th(this).text);
                b.setClickable(true);
                b.setFocusable(true);
                b.setContentDescription(key.equals("⌫") ? "Delete" : key.equals("ABC") ? "Type letters" : key);
                GradientDrawable kb = new GradientDrawable();
                kb.setColor(digit ? Ui.th(this).surface : 0x00000000);
                kb.setCornerRadius(Ui.dp(this, Ui.th(this).buttonRadius));
                b.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(Ui.ripple(this)), kb, null));
                b.setOnClickListener(v -> press(key));
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, Ui.dp(this, 62), 1f);
                if (k > 0) lp.leftMargin = Ui.dp(this, 10);
                row.addView(b, lp);
            }
            Ui.add(pad, row, r == 0 ? 0 : 10);
        }
        Ui.add(root, pad, 22);

        android.widget.Button submit = Ui.button(this, nonNull(getIntent().getStringExtra(EXTRA_BUTTON), "Submit"), Ui.FILLED, v -> {
            String code = letters.getVisibility() == View.VISIBLE ? letters.getText().toString() : typed.toString();
            setResult(RESULT_OK, new Intent().putExtra(EXTRA_CODE, code));
            finish();
        });
        Ui.add(root, submit, 20);
        android.widget.Button cancel = Ui.button(this, "Cancel", Ui.TONAL, v -> {
            setResult(RESULT_CANCELED);
            finish();
        });
        Ui.add(root, cancel, 10);

        android.widget.ScrollView scroll = new android.widget.ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setBackgroundColor(Ui.color(this, R.color.m3_surface));
        scroll.addView(root, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        setContentView(scroll);
    }

    private void press(String key) {
        if (key.equals("ABC")) {
            // Codes with letters: the keyboard instead of the pad, keeping what was typed.
            letters.setText(typed.toString());
            letters.setSelection(letters.getText().length());
            letters.setVisibility(View.VISIBLE);
            dots.setVisibility(View.GONE);
            pad.setVisibility(View.GONE);
            letters.requestFocus();
            android.view.inputmethod.InputMethodManager im = (android.view.inputmethod.InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
            if (im != null) im.showSoftInput(letters, 0);
            return;
        }
        if (key.equals("⌫")) {
            if (typed.length() > 0) typed.setLength(typed.length() - 1);
        } else if (typed.length() < 64) {
            typed.append(key);
        }
        showDots();
    }

    private void showDots() {
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < typed.length(); i++) s.append('●');
        dots.setText(s.length() == 0 ? " " : s.toString());
    }

    private static String nonNull(String s, String fallback) {
        return s == null ? fallback : s;
    }
}
