package com.familymdm.agent;

import android.content.Context;

import com.familymdm.agent.sitepolicy.BlockedPage;

/** Gives our pages in a browser (BlockedPage) the colors of LockGuard's look on this phone. */
final class SitePages {
    private SitePages() {}

    static void look(Context c) {
        Theme t = Theme.get(c);
        int panel = Sheet.fill(t);
        BlockedPage.setTheme(t.hero, t.onHero, panel, t.text, Ui.soft(c), t.accent, t.onAccent, t.buttonRadius);
    }
}
