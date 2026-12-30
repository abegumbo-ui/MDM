package com.familymdm.agent;

import android.app.Activity;
import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Color;

import java.util.Map;
import java.util.WeakHashMap;

/**
 * Every color on LockGuard's own screens, worked out from the few things that can be chosen (Look): the page behind everything and one strong
 * color. Whatever is chosen, words stay readable: each color is moved toward black or white until it stands out enough from what is behind it.
 * Ui's helpers read the current one, so a new screen built with them fits every look without extra work.
 *
 * The strong color (hero) fills the top of Home and the whole of the full-screen pages (a blocked app, time's up); the rest is plain: one
 * background, one softer color for tiles and fields, one color for the main button.
 */
final class Theme {
    final Look look;
    final boolean light;
    /** The page, tiles and fields on it, a stronger one (tracks, buttons on dark), thin lines, words and quieter words. */
    final int bg, surface, surfaceHigh, outline, text, muted;
    /** The main button and what is on it; the soft version for chosen things. */
    final int accent, onAccent, accentContainer, onAccentContainer;
    final int navBg, error;
    final int dangerContainer, goodContainer, good, warnContainer, warn;
    /** The strong color, what is written on it, the bars of the day on it; bars and links on a plain page. */
    final int hero, onHero, heroBar, data, link;
    /** The strong color while something is wrong or nearly over, and at night: {color, what is written on it}. */
    final int[] heroWarn, heroBad, heroNight;
    /** Corners (dp): cards, buttons and tiles, the small buttons at the end of a row, a pop-up. */
    final int radius, buttonRadius, pill, sheet;
    /** Icons in their own colors instead of all in the color of the words. */
    final boolean colorfulCards;

    static final int WHITE = 0xFFFFFFFF, INK = 0xFF17181A;

    Theme(Look l, boolean night) {
        look = l;
        light = isLight(l, night);
        boolean black = "black".equals(l.base), quiet = "quiet".equals(l.top);
        int c = l.color;
        if (light) {
            if ("tint".equals(l.base)) {
                // A little of the color in the page itself, with white tiles on it.
                float p = 0.06f;
                while (p < 0.34f && contrast(Ui.mix(c, WHITE, p), WHITE) < 1.1f) p += 0.02f;
                bg = Ui.mix(c, WHITE, p);
                surface = WHITE;
                surfaceHigh = Ui.mix(c, 0xFFE2E2E2, 0.12f);
                outline = Ui.mix(c, bg, 0.1f);
            } else {
                bg = WHITE;
                surface = Ui.mix(c, 0xFFF3F3F3, 0.035f);
                surfaceHigh = Ui.mix(c, 0xFFE6E6E6, 0.05f);
                outline = Ui.mix(c, 0xFFEBEBEB, 0.03f);
            }
            text = toward(Ui.mix(c, 0xFF131416, 0.06f), Color.BLACK, bg, 15f);
            muted = toward(Ui.mix(c, 0xFF63666A, 0.08f), Color.BLACK, bg, 5.4f);
            boolean strong = contrast(c, bg) >= 4f;
            accent = strong ? c : INK;
            link = strong ? c : toward(c, Color.BLACK, bg, 4.6f);
            data = contrast(c, surfaceHigh) >= 1.35f ? c : link;
            accentContainer = Ui.mix(c, bg, strong ? 0.13f : 0.3f);
            onAccentContainer = toward(c, Color.BLACK, accentContainer, 7f);
        } else {
            bg = black ? Color.BLACK : Ui.mix(c, 0xFF0B0C0F, 0.03f);
            surface = Ui.mix(c, Ui.mix(WHITE, bg, 0.075f), 0.04f);
            surfaceHigh = Ui.mix(c, Ui.mix(WHITE, bg, 0.145f), 0.05f);
            outline = Ui.mix(WHITE, bg, 0.11f);
            text = black ? WHITE : 0xFFF3F5F8;
            muted = toward(Ui.mix(WHITE, bg, 0.6f), WHITE, bg, 6.4f);
            int pale = toward(c, WHITE, bg, 7.5f);
            accent = pale;
            link = data = pale;
            accentContainer = Ui.mix(c, bg, 0.32f);
            onAccentContainer = toward(pale, WHITE, accentContainer, 7f);
        }
        onAccent = ink(accent);
        navBg = bg;
        hero = !quiet ? c : light ? surface : Ui.mix(WHITE, bg, 0.08f);
        onHero = quiet ? text : ink(hero);
        heroBar = !quiet ? onHero : light ? (contrast(c, surface) >= 1.8f ? c : link) : link;
        error = light ? 0xFFB3261E : 0xFFFF8B82;
        dangerContainer = light ? 0xFFFBE3E1 : 0xFF3B1714;
        good = light ? 0xFF0F7A45 : 0xFF5DD693;
        goodContainer = light ? 0xFFDDF3E6 : 0xFF12301F;
        warn = light ? 0xFF9A5400 : 0xFFFFBF5C;
        warnContainer = light ? 0xFFFCEBD3 : 0xFF35270D;
        heroWarn = new int[]{light ? 0xFFC2410C : 0xFF983B0A, WHITE};
        heroBad = new int[]{light ? 0xFFB3261E : 0xFF8E1F18, WHITE};
        heroNight = new int[]{light ? 0xFF232B66 : 0xFF1C2358, WHITE};
        boolean round = "round".equals(l.corners), square = "square".equals(l.corners);
        radius = round ? 26 : square ? 4 : 16;
        buttonRadius = round ? 27 : square ? 4 : 14;
        pill = square ? 4 : 19;
        sheet = round ? 32 : square ? 6 : 24;
        colorfulCards = "colored".equals(l.icons);
    }

    private static boolean isLight(Look l, boolean night) {
        return "light".equals(l.base) || "tint".equals(l.base) || ("auto".equals(l.base) && !night);
    }

    /* ---------------- colors that can be read ---------------- */

    /** How much one stands out from the other: 1 (the same) to 21 (black on white). */
    static float contrast(int a, int b) {
        float x = Color.luminance(a), y = Color.luminance(b);
        return (Math.max(x, y) + 0.05f) / (Math.min(x, y) + 0.05f);
    }

    /** The color, moved toward another one just as far as it takes to stand out this much from what is behind it. */
    static int toward(int color, int to, int behind, float want) {
        for (float p = 0f; p <= 1f; p += 0.04f) {
            int c = Ui.mix(to, color, p);
            if (contrast(c, behind) >= want) return c;
        }
        return to;
    }

    /** Is black easier to read on this color than white? */
    static boolean bright(int color) {
        return Color.luminance(color) > 0.27f;
    }

    /** Black or white, whichever can be read on it. */
    static int ink(int color) {
        return bright(color) ? INK : WHITE;
    }

    /** What is written on a strong color, a little less strong, but never so much that small words are hard to read. */
    static int soft(int ink, int on) {
        return toward(Ui.mix(ink, on, 0.8f), ink, on, 4.8f);
    }

    /** Colors for icons that have their own: {on a light page, on a dark one}. */
    private static final int[][] PASTELS = {{0xFF2456D6, 0xFF8FB4FF}, {0xFFD4432A, 0xFFFF9B85}, {0xFF14804A, 0xFF6FD9A0},
            {0xFF6B3FD4, 0xFFB9A0FF}, {0xFFB46A00, 0xFFFFC466}, {0xFF0C7C88, 0xFF6BD3DE}};

    /** The color of the icon for a thing with this name, so the same thing keeps its color everywhere. */
    int own(String key) {
        String k = key == null ? "" : key.toLowerCase(java.util.Locale.ROOT);
        int i = k.contains("time") || k.contains("limit") ? 0 : k.contains("site") || k.contains("internet") ? 2 : k.contains("store") || k.contains("code") ? 3
                : k.contains("app") ? 1 : k.contains("update") || k.contains("chore") ? 4 : k.contains("message") || k.contains("where") ? 5
                : (k.hashCode() & 0x7FFFFFFF) % PASTELS.length;
        return PASTELS[i][light ? 0 : 1];
    }

    /* ---------------- the one in use ---------------- */

    private static Theme cached;
    private static String kPolicy, kOwn, kOver, kLook;
    private static boolean kNight;

    static synchronized Theme get(Context c) {
        android.content.SharedPreferences s = Agent.prefs(c);
        String policy = s.getString("policy", ""), own = s.getString("uiLook", ""), over = s.getString("uiLookOver", "");
        boolean night = night(c);
        // The very same words as last time (not only equal ones): asked for hundreds of times while a page is drawn.
        if (cached != null && night == kNight && policy == kPolicy && own == kOwn && over == kOver) return cached;
        kPolicy = policy;
        kOwn = own;
        kOver = over;
        Look l = Look.get(c);
        String now = l.json().toString();
        if (cached == null || night != kNight || !now.equals(kLook)) {
            Ui.letters(c, l.letters);
            cached = new Theme(l, night);
        }
        kNight = night;
        kLook = now;
        return cached;
    }

    static boolean night(Context c) {
        return (c.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    /** The screen with the words as big as chosen (Screen.attachBaseContext). */
    static Context sized(Context c) {
        try {
            int text = Look.get(c).text;
            if (text == 100) return c;
            Configuration k = new Configuration(); // only this one thing; the rest stays as the phone has it
            k.fontScale = c.getResources().getConfiguration().fontScale * text / 100f;
            return c.createConfigurationContext(k);
        } catch (Exception e) {
            return c;
        }
    }

    /* ---------------- windows ---------------- */

    /** The look each open screen was drawn in: one that comes back after it was changed is made again. */
    private static final Map<Activity, String> drawn = new WeakHashMap<>();

    private static String key(Activity a) {
        Theme t = get(a);
        return t.light + t.look.json().toString();
    }

    /** Window, status bar and navigation bar in the look's colors (called for every LockGuard screen as it opens). */
    static void paintWindow(Activity a) {
        Theme t = get(a);
        drawn.put(a, key(a));
        a.getWindow().setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(t.bg));
        bars(a, t.bg, t.navBg);
    }

    /** The bars above and below the screen in these colors, with dark or light icons, whichever can be read on them. */
    static void bars(Activity a, int top, int bottom) {
        android.view.Window w = a.getWindow();
        w.setStatusBarColor(top);
        w.setNavigationBarColor(bottom);
        android.view.View d = w.getDecorView();
        int flags = d.getSystemUiVisibility();
        flags = bright(top) ? flags | android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR : flags & ~android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        flags = bright(bottom) ? flags | android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : flags & ~android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        d.setSystemUiVisibility(flags);
    }

    /** Android's bar at the bottom without a color of its own: the picture behind the page (Watermark) goes on down to the edge. After bars(). */
    static void through(Activity a) {
        if (android.os.Build.VERSION.SDK_INT < 29) return;
        a.getWindow().setNavigationBarContrastEnforced(false);
        a.getWindow().setNavigationBarColor(android.graphics.Color.TRANSPARENT);
    }

    private static boolean installed;

    /** Paints every LockGuard screen in the current look as it opens. Called once per process (service start, app start). */
    static synchronized void install(Context c) {
        if (installed) return;
        installed = true;
        get(c);
        ((android.app.Application) c.getApplicationContext()).registerActivityLifecycleCallbacks(new android.app.Application.ActivityLifecycleCallbacks() {
            @Override public void onActivityPreCreated(Activity a, android.os.Bundle b) { if (themed(a)) applyStyle(a); }
            @Override public void onActivityCreated(Activity a, android.os.Bundle b) {
                if (!themed(a)) return;
                if (android.os.Build.VERSION.SDK_INT < 29) applyStyle(a);
                paintWindow(a);
            }
            @Override public void onActivityStarted(Activity a) { Say.started++; }
            @Override public void onActivityResumed(Activity a) {
                String was = drawn.get(a);
                if (was != null && !(a instanceof LookActivity) && !was.equals(key(a))) a.recreate(); // changed on the Customize page, or by the parent
            }
            @Override public void onActivityPaused(Activity a) {}
            @Override public void onActivityStopped(Activity a) { if (Say.started > 0) Say.started--; }
            @Override public void onActivitySaveInstanceState(Activity a, android.os.Bundle b) {}
            @Override public void onActivityDestroyed(Activity a) {}
        });
    }

    /** What Android draws itself (plain text, the cursor, scroll marks) on a light or a dark page, in the chosen letters. */
    static void applyStyle(Activity a) {
        Theme t = get(a);
        if (t.light) a.setTheme(R.style.AppTheme_Light);
        letters(a, t);
    }

    static void letters(Context c, Theme t) {
        int s = lettersStyle(t.look.letters);
        if (s != 0) c.getTheme().applyStyle(s, true);
    }

    private static int lettersStyle(String l) {
        return "phone".equals(l) ? R.style.Letters_Phone : "serif".equals(l) ? R.style.Letters_Serif : "typewriter".equals(l) ? R.style.Letters_Typewriter
                : "hand".equals(l) ? R.style.Letters_Hand : 0;
    }

    /** LockGuard's own screens that take the look (not the browser, video players, see-through or launcher screens). */
    static boolean themed(Activity a) {
        String n = a.getClass().getName();
        if (!n.startsWith("com.familymdm.agent.")) return false;
        String s = a.getClass().getSimpleName();
        return !(s.equals("AdminCodeActivity") || s.equals("CallSetupActivity") || s.equals("HomeActivity") || s.equals("BrowserAddonActivity") || s.equals("SiteAppActivity")
                || s.equals("YoutubeAddonActivity") || s.equals("DownloadPlayerActivity") || s.equals("YoutubeMusicActivity")
                || s.equals("BetterThanThatActivity") || s.equals("PanelActivity") || s.equals("DownloadsActivity") || s.equals("DownloadSheetActivity") || s.equals("ShareActivity"));
    }
}
