package com.familymdm.agent;

import android.app.Activity;
import android.content.Context;
import android.graphics.Typeface;

/**
 * The app's looks, chosen on the phone (Home, the palette button). Every color, heading font and corner size on LockGuard's own
 * screens comes from here: Ui's helpers and Ui.color() read the current look, so a new screen or feature built with them works in
 * every look without extra work. Add a look = add one Theme below and its dialog style in themes.xml.
 */
final class Theme {
    final String id;
    final String name;
    final String hint;
    final boolean light;
    final int bg, surface, surfaceHigh, outline, text, muted, accent, onAccent, accentContainer, onAccentContainer, navBg, error;
    final int dangerContainer, goodContainer, good, warnContainer, warn;
    /** Card and button corners (dp). */
    final int radius, buttonRadius;
    /** Headings: serif, heavy sans, or the normal bold. */
    final Typeface heading;
    /** Big action cards in their own soft colors (Garden), instead of all one surface color. */
    final boolean colorfulCards;
    final int dialogStyle;

    private Theme(String id, String name, String hint, boolean light, int bg, int surface, int surfaceHigh, int outline, int text, int muted,
                  int accent, int onAccent, int accentContainer, int onAccentContainer, int navBg, int error, int radius, int buttonRadius,
                  Typeface heading, boolean colorfulCards, int dialogStyle) {
        this.id = id;
        this.name = name;
        this.hint = hint;
        this.light = light;
        this.bg = bg;
        this.surface = surface;
        this.surfaceHigh = surfaceHigh;
        this.outline = outline;
        this.text = text;
        this.muted = muted;
        this.accent = accent;
        this.onAccent = onAccent;
        this.accentContainer = accentContainer;
        this.onAccentContainer = onAccentContainer;
        this.navBg = navBg;
        this.error = error;
        this.radius = radius;
        this.buttonRadius = buttonRadius;
        this.heading = heading;
        this.colorfulCards = colorfulCards;
        this.dialogStyle = dialogStyle;
        this.dangerContainer = light ? 0xFFFDE2E1 : 0xFF3A1518;
        this.good = light ? 0xFF15803D : 0xFF4ADE80;
        this.goodContainer = light ? 0xFFDCF3E3 : 0xFF13301F;
        this.warn = light ? 0xFFB45309 : 0xFFFDB022;
        this.warnContainer = light ? 0xFFFCEFD9 : 0xFF33290F;
    }

    private static final Typeface HEADING = Typeface.create("sans-serif-medium", Typeface.NORMAL);

    static final Theme CLASSIC = new Theme("classic", "Classic", "Dark with blue", false,
            0xFF101214, 0xFF1A1D20, 0xFF26292D, 0xFF2E3236, 0xFFECEEF0, 0xFF9BA1A8,
            0xFF7AB2F5, 0xFF0A1B2E, 0xFF1D3146, 0xFFCFE4FC, 0xFF101214, 0xFFF2766B, 12, 10,
            HEADING, false, R.style.AppAlertDialogTheme);
    static final Theme DAYLIGHT = new Theme("daylight", "Daylight", "White with green", true,
            0xFFFFFFFF, 0xFFF5F6F5, 0xFFEBEDEB, 0xFFE3E6E3, 0xFF17191A, 0xFF626A66,
            0xFF1B6B47, 0xFFFFFFFF, 0xFFDFEFE6, 0xFF14523A, 0xFFFFFFFF, 0xFFB3261E, 12, 10,
            HEADING, false, R.style.AppAlertDialogTheme_Daylight);
    static final Theme MIDNIGHT = new Theme("midnight", "Midnight", "Black with amber", false,
            0xFF000000, 0xFF151515, 0xFF222222, 0xFF2A2A2A, 0xFFF0EEEA, 0xFF9C9993,
            0xFFF0A93B, 0xFF1C1200, 0xFF33260D, 0xFFFFDFA6, 0xFF000000, 0xFFF2766B, 12, 10,
            HEADING, false, R.style.AppAlertDialogTheme_Midnight);
    static final Theme GARDEN = new Theme("garden", "Garden", "Light with colored icons", true,
            0xFFF8FAF8, 0xFFFFFFFF, 0xFFE9EEEA, 0xFFDDE4DF, 0xFF1B2421, 0xFF5B6762,
            0xFF0F5C55, 0xFFFFFFFF, 0xFFD6E9E5, 0xFF0A403B, 0xFFF8FAF8, 0xFFB3261E, 12, 10,
            HEADING, true, R.style.AppAlertDialogTheme_Garden);

    static final Theme[] ALL = {CLASSIC, DAYLIGHT, MIDNIGHT, GARDEN};

    /** Soft card colors for Garden: background and the darker color for its icon and words. */
    private static final int[][] PASTELS = {
            {0xFFFCE7D6, 0xFF6B3410}, {0xFFDCEBFB, 0xFF123E6B}, {0xFFE9E2F8, 0xFF3B2470},
            {0xFFFFF3C4, 0xFF5C4A05}, {0xFFDDF3E4, 0xFF14532D}, {0xFFFBE0EA, 0xFF701A3E},
    };

    /** {background, foreground} for a colorful card, picked from its title so the same action keeps its color. */
    static int[] pastel(String key) {
        return PASTELS[Math.abs((key == null ? "" : key).hashCode()) % PASTELS.length];
    }

    private static Theme cached;
    private static String cachedId;

    static Theme get(Context c) {
        String id = Agent.prefs(c).getString("uiTheme", "classic");
        if (cached != null && id.equals(cachedId)) return cached;
        Theme t = CLASSIC;
        for (Theme x : ALL) if (x.id.equals(id)) t = x;
        cached = t;
        cachedId = id;
        return t;
    }

    static void set(Context c, String id) {
        Agent.prefs(c).edit().putString("uiTheme", id).apply();
        cached = null;
    }

    /** Window, status bar and navigation bar in the look's colors (called for every LockGuard screen as it opens). */
    static void paintWindow(Activity a) {
        Theme t = get(a);
        android.view.Window w = a.getWindow();
        w.setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(t.bg));
        w.setStatusBarColor(t.bg);
        w.setNavigationBarColor(t.navBg);
        android.view.View d = w.getDecorView();
        int flags = d.getSystemUiVisibility();
        if (t.light) flags |= android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        else flags &= ~(android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        d.setSystemUiVisibility(flags);
    }

    private static boolean installed;

    /** Paints every LockGuard screen in the current look as it opens. Called once per process (service start, app start). */
    static synchronized void install(Context c) {
        if (installed) return;
        installed = true;
        ((android.app.Application) c.getApplicationContext()).registerActivityLifecycleCallbacks(new android.app.Application.ActivityLifecycleCallbacks() {
            @Override public void onActivityPreCreated(Activity a, android.os.Bundle b) { if (themed(a)) applyStyle(a); }
            @Override public void onActivityCreated(Activity a, android.os.Bundle b) {
                if (!themed(a)) return;
                if (android.os.Build.VERSION.SDK_INT < 29) applyStyle(a);
                paintWindow(a);
            }
            @Override public void onActivityStarted(Activity a) { Say.started++; }
            @Override public void onActivityResumed(Activity a) {}
            @Override public void onActivityPaused(Activity a) {}
            @Override public void onActivityStopped(Activity a) { if (Say.started > 0) Say.started--; }
            @Override public void onActivitySaveInstanceState(Activity a, android.os.Bundle b) {}
            @Override public void onActivityDestroyed(Activity a) {}
        });
    }

    /** Default text and window colors for the look (so even plain text on a screen is readable on a light background). */
    static void applyStyle(Activity a) {
        Theme t = get(a);
        if (t == DAYLIGHT) a.setTheme(R.style.AppTheme_Daylight);
        else if (t == MIDNIGHT) a.setTheme(R.style.AppTheme_Midnight);
        else if (t == GARDEN) a.setTheme(R.style.AppTheme_Garden);
    }

    /** LockGuard's own screens that take the look (not the browser, video players, see-through or launcher screens). */
    static boolean themed(Activity a) {
        String n = a.getClass().getName();
        if (!n.startsWith("com.familymdm.agent.")) return false;
        String s = a.getClass().getSimpleName();
        return !(s.equals("AdminCodeActivity") || s.equals("CallSetupActivity") || s.equals("HomeActivity") || s.equals("BrowserAddonActivity")
                || s.equals("YoutubeAddonActivity") || s.equals("DownloadPlayerActivity") || s.equals("YoutubeMusicActivity")
                || s.equals("BetterThanThatActivity") || s.equals("PanelActivity") || s.equals("DownloadsActivity"));
    }
}
