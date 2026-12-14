package com.familymdm.agent;

import android.app.Activity;
import android.app.AlertDialog;
import android.graphics.drawable.GradientDrawable;
import android.view.View;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** "Change the look": every look in Theme.ALL as a small preview card. Picking one applies it to all of LockGuard's screens. */
final class LookPicker {
    private LookPicker() {}

    static void show(Activity a) {
        Theme current = Theme.get(a);
        LinearLayout list = new LinearLayout(a);
        list.setOrientation(LinearLayout.VERTICAL);
        int pad = Ui.dp(a, 16);
        list.setPadding(pad, Ui.dp(a, 4), pad, Ui.dp(a, 8));
        ScrollView scroll = new ScrollView(a);
        scroll.addView(list);
        AlertDialog dialog = Ui.alertDialog(a).setTitle("Change the look").setView(scroll).setNegativeButton("Close", null).create();
        for (Theme t : Theme.ALL) {
            View card = preview(a, t, t == current);
            card.setOnClickListener(v -> {
                dialog.dismiss();
                if (t == current) return;
                Theme.set(a, t.id);
                Agent.addEvent(a, "look", "The app's look was changed to " + t.name);
                a.recreate();
            });
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            lp.topMargin = Ui.dp(a, 10);
            list.addView(card, lp);
        }
        dialog.show();
    }

    /** A card drawn in the look itself: its background, a mini action card, a button, and its name. */
    private static View preview(Activity a, Theme t, boolean selected) {
        LinearLayout card = new LinearLayout(a);
        card.setOrientation(LinearLayout.HORIZONTAL);
        card.setGravity(android.view.Gravity.CENTER_VERTICAL);
        int pad = Ui.dp(a, 14);
        card.setPadding(pad, pad, pad, pad);
        card.setClickable(true);
        card.setFocusable(true);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(t.bg);
        bg.setCornerRadius(Ui.dp(a, t.radius));
        bg.setStroke(Ui.dp(a, selected ? 3 : 1), selected ? t.accent : t.outline);
        card.setBackground(bg);

        // Mini sample: an icon square and a pill in the look's colors.
        LinearLayout sample = new LinearLayout(a);
        sample.setOrientation(LinearLayout.VERTICAL);
        sample.setGravity(android.view.Gravity.CENTER);
        GradientDrawable sbg = new GradientDrawable();
        int[] pastel = t.colorfulCards ? Theme.pastel("Ask for a site") : null;
        sbg.setColor(pastel != null ? pastel[0] : t.surface);
        sbg.setCornerRadius(Ui.dp(a, Math.max(10, t.radius - 6)));
        sample.setBackground(sbg);
        sample.setPadding(Ui.dp(a, 10), Ui.dp(a, 10), Ui.dp(a, 10), Ui.dp(a, 10));
        ImageView icon = new ImageView(a);
        icon.setImageResource(R.drawable.ic_shield);
        icon.setColorFilter(pastel != null ? pastel[1] : t.accent);
        sample.addView(icon, new LinearLayout.LayoutParams(Ui.dp(a, 26), Ui.dp(a, 26)));
        View pill = new View(a);
        GradientDrawable pbg = new GradientDrawable();
        pbg.setColor(t.accent);
        pbg.setCornerRadius(Ui.dp(a, t.buttonRadius));
        pill.setBackground(pbg);
        LinearLayout.LayoutParams plp = new LinearLayout.LayoutParams(Ui.dp(a, 44), Ui.dp(a, 12));
        plp.topMargin = Ui.dp(a, 8);
        sample.addView(pill, plp);
        card.addView(sample, new LinearLayout.LayoutParams(Ui.dp(a, 72), Ui.dp(a, 72)));

        LinearLayout words = new LinearLayout(a);
        words.setOrientation(LinearLayout.VERTICAL);
        TextView name = new TextView(a);
        name.setText(t.name + (selected ? "  ✓" : ""));
        name.setTextSize(18);
        name.setTypeface(t.heading);
        name.setTextColor(t.text);
        words.addView(name);
        TextView hint = new TextView(a);
        hint.setText(t.hint);
        hint.setTextSize(13);
        hint.setTextColor(t.muted);
        words.addView(hint);
        LinearLayout.LayoutParams wlp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        wlp.leftMargin = Ui.dp(a, 14);
        card.addView(words, wlp);
        return card;
    }
}
