package com.familymdm.agent;

import android.app.Activity;
import android.content.Intent;

/**
 * Its own launcher icon, named and shaped like the real Settings app, showing only the categories
 * that are safe -- each row jumps straight to the real screen (see SettingsMenu for how). Never
 * shows the real Settings app's own list, so a category left out of SettingsMenu.ORDER is simply
 * not a row here at all, not a disabled one.
 */
public class SettingsMenuActivity extends Screen {
    @Override
    protected void onResume() {
        super.onResume();
        build();
    }

    private void build() {
        Page page = new Page(this).title("Settings");
        java.util.Set<String> hidden = SettingsMenu.hiddenCategories(this);
        for (String category : SettingsMenu.ORDER) {
            if (hidden.contains(category)) continue;
            String label = SettingsMenu.label(category);
            boolean ready = !SettingsMenu.NEEDS_LEARN.contains(category) || SettingsMenu.learnedTarget(this, category) != null;
            page.put(Ui.item(this, null, label, ready ? null : "Not set up yet", Ui.chevron(this), v -> open(category, label)), 0);
        }
        page.show();
    }

    private void open(String category, String label) {
        Intent i = SettingsMenu.intentFor(this, category);
        if (i == null) {
            String msg = category.equals("androidAuto")
                    ? "Android Auto is not installed on this phone."
                    : "Your parent has to set this one up first.";
            Say.it(this, msg, true);
            return;
        }
        try {
            startActivity(i);
        } catch (Exception e) {
            Say.it(this, "Could not open " + label + ".", false);
        }
    }
}
