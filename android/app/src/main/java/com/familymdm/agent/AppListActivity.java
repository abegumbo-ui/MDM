package com.familymdm.agent;

import android.content.Context;
import android.content.Intent;
import android.graphics.Typeface;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.GridLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * One list of apps, opened from Apps: the locked ones, or the new ones that wait for the parent. Their icons in a grid, with a box to search in when
 * there are many. Pressing one asks for it (AskBox); one that was asked for has a small clock on it.
 */
public class AppListActivity extends Screen implements Ui.SubPage {
    static final String LOCKED = "locked", WAITING = "waiting";
    private static final int SEARCH_FROM = 13;

    static Intent open(Context c, String which) {
        return new Intent(c, AppListActivity.class).putExtra("which", which);
    }

    private String find = "";
    private GridLayout grid;
    private TextView none;
    private List<String[]> apps = new ArrayList<>();

    @Override
    protected void onResume() {
        super.onResume();
        build();
    }

    @Override
    public void finish() {
        super.finish();
        Page.closing(this);
    }

    private void build() {
        boolean waiting = WAITING.equals(getIntent().getStringExtra("which"));
        MyAppsActivity.Lists l = MyAppsActivity.Lists.of(this);
        apps = waiting ? l.waiting : l.locked;
        Page page = new Page(this).back().title(waiting ? "Waiting for your parent" : "Locked");
        if (apps.size() >= SEARCH_FROM || !find.isEmpty()) {
            EditText box = Ui.field(this, "Search " + apps.size() + " apps");
            box.setSingleLine(true);
            box.setImeOptions(android.view.inputmethod.EditorInfo.IME_ACTION_DONE);
            box.setText(find);
            box.addTextChangedListener(new TextWatcher() {
                @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) {}
                @Override public void onTextChanged(CharSequence s, int a, int b, int c) {}
                @Override public void afterTextChanged(Editable s) {
                    find = s.toString();
                    fill();
                }
            });
            page.put(box, 4);
        }
        grid = new GridLayout(this);
        float wide = getResources().getDisplayMetrics().widthPixels - 2f * Ui.gutter(this) + Ui.dp(this, 12);
        grid.setColumnCount(Math.max(3, (int) (wide / (Ui.px(this, 78) * Math.max(1f, getResources().getConfiguration().fontScale)))));
        page.put(grid, 12);
        none = Ui.note(this, "");
        page.put(none, 8);
        fill();
        page.show();
    }

    private void fill() {
        grid.removeAllViews();
        String q = find.trim().toLowerCase(Locale.ROOT);
        for (String[] app : apps) if (q.isEmpty() || app[1].toLowerCase(Locale.ROOT).contains(q)) Ui.addTile(grid, tile(app[0], app[1]));
        // An almost empty row must not stretch its few icons over the whole width.
        for (int i = grid.getChildCount(); i > 0 && i < grid.getColumnCount(); i++) Ui.addTile(grid, new View(this));
        none.setText(apps.isEmpty() ? "None." : "No app with that name.");
        none.setVisibility(grid.getChildCount() == 0 ? View.VISIBLE : View.GONE);
    }

    private View tile(String pkg, String label) {
        boolean asked = MyAppsActivity.asked(this, pkg);
        LinearLayout t = new LinearLayout(this);
        t.setOrientation(LinearLayout.VERTICAL);
        t.setGravity(Gravity.CENTER_HORIZONTAL);
        t.setPadding(Ui.dp(this, 2), Ui.dp(this, 10), Ui.dp(this, 2), Ui.dp(this, 10));
        t.setBackground(Ui.press(this, 0, 14));
        t.setClickable(true);
        t.setFocusable(true);
        t.setContentDescription(label + (asked ? ", asked" : ", locked"));
        t.setOnClickListener(v -> press(pkg, label));
        FrameLayout box = new FrameLayout(this);
        ImageView i = new ImageView(this);
        i.setBackground(Ui.shape(Ui.th(this).surface, Ui.dp(this, 15), 0, 0));
        Icons.into(i, pkg, false);
        i.setAlpha(asked ? 1f : Ui.th(this).light ? 0.6f : 0.75f); // in color, so it can be found, but faded
        if (i.getDrawable() != null) i.setBackground(null);
        else i.addOnLayoutChangeListener((v, a, b, c, d, e, f, g, h) -> { if (i.getDrawable() != null) i.setBackground(null); });
        int s = Ui.dp(this, 54);
        box.addView(i, new FrameLayout.LayoutParams(s, s, Gravity.CENTER));
        if (asked) {
            ImageView clock = Ui.icon(this, R.drawable.ic_schedule_tile, Ui.th(this).onAccent);
            int p = Ui.dp(this, 4);
            clock.setPadding(p, p, p, p);
            clock.setBackground(Ui.shape(Ui.th(this).accent, Ui.dp(this, 12), Ui.th(this).bg, Ui.dp(this, 2)));
            box.addView(clock, new FrameLayout.LayoutParams(Ui.dp(this, 24), Ui.dp(this, 24), Gravity.BOTTOM | Gravity.END));
        }
        t.addView(box, new LinearLayout.LayoutParams(s + Ui.dp(this, 8), s + Ui.dp(this, 4)));
        TextView name = Ui.text(this, label, 12.5f, false, asked ? Ui.th(this).text : Ui.th(this).muted);
        name.setGravity(Gravity.CENTER);
        name.setMaxLines(2);
        name.setLineSpacing(0f, 1.04f);
        name.setEllipsize(android.text.TextUtils.TruncateAt.END);
        if (asked) name.setTypeface(Ui.BOLD, Typeface.NORMAL);
        LinearLayout.LayoutParams nl = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        nl.topMargin = Ui.dp(this, 7);
        t.addView(name, nl);
        return Ui.springy(t);
    }

    private void press(String pkg, String label) {
        boolean online = !Agent.standalone(this) && Agent.prefs(this).getString("token", null) != null, codes = UserActivity.menuOn(this, "codes");
        if (!online && !codes) {
            Say.it(this, label + " is locked.", false);
            return;
        }
        final Sheet[] s = new Sheet[1];
        AskBox b = AskBox.app(this, pkg, label, online, codes ? () -> {
            if (s[0] != null) s[0].dismiss();
            build();
        } : null, () -> {
            if (s[0] != null) s[0].dismiss();
            build();
        });
        s[0] = Ui.alertDialog(this).setView(b).setKeyboard(false).create();
        s[0].show();
    }
}
