package com.familymdm.agent;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.drawable.Drawable;
import android.os.Bundle;
import android.widget.Button;

import org.json.JSONObject;

/**
 * Shown full screen, in LockGuard's look, when a closed app is opened: its icon with a lock, "X is blocked", and one button. Everything else
 * (why, for how long, a code) is in the panel that is pulled down over it (AskBox). When the parent says yes while it is open, it turns into
 * "X is open". What can't be asked for has no "Ask" (AskRules).
 */
public class AppBlockedActivity extends Screen {
    /** May anything be asked for on this phone? */
    static boolean appealOn(Context c) {
        try {
            return new JSONObject(Agent.prefs(c).getString("policy", "{}")).optBoolean("blockAppeal", true);
        } catch (Exception e) {
            return true;
        }
    }

    /** The parent's own words for this app's blocked screen (or for every app), if they wrote any. */
    static String parentMessage(Context c, String pkg) {
        try {
            JSONObject m = new JSONObject(Agent.prefs(c).getString("policy", "{}")).optJSONObject("blockMessages");
            if (m == null) return null;
            String s = pkg != null ? m.optString(pkg, "") : "";
            if (s.isEmpty()) s = m.optString("*", "");
            return s.isEmpty() ? null : s;
        } catch (Exception e) {
            return null;
        }
    }

    /** The parent's design for this app's block page: its own, on top of the one for every app. {title, color, icon, noAsk, noCode} */
    static JSONObject look(Context c, String pkg) {
        JSONObject out = new JSONObject();
        try {
            JSONObject all = new JSONObject(Agent.prefs(c).getString("policy", "{}")).optJSONObject("blockLooks");
            for (String k : new String[] {"*", pkg == null ? "" : pkg}) {
                JSONObject one = all == null ? null : all.optJSONObject(k);
                if (one == null) continue;
                for (java.util.Iterator<String> it = one.keys(); it.hasNext(); ) {
                    String f = it.next();
                    out.put(f, one.get(f));
                }
            }
        } catch (Exception ignored) {
        }
        return out;
    }

    /** "from 4:00 PM to 6:00 PM on Mon, Tue" when this app has allowed hours and it is outside them, else null. */
    static String hoursText(Context c, String pkg) {
        try {
            if (!Protection.scheduleLocked(c, pkg)) return null;
            JSONObject s = new JSONObject(Agent.prefs(c).getString("policy", "{}")).optJSONObject("schedules");
            JSONObject w = s == null ? null : s.optJSONObject(pkg);
            if (w == null || PolicyApplier.withinSchedule(w)) return null;
            org.json.JSONArray d = w.optJSONArray("days");
            String when = SchedulesActivity.daysText(d);
            return "from " + Ui.clock(c, w.optString("from")) + " to " + Ui.clock(c, w.optString("to")) + ("every day".equals(when) ? " every day" : ", " + when);
        } catch (Exception e) {
            return null;
        }
    }

    static boolean show(Context c, String pkg) {
        try {
            c.startActivity(new Intent(c, AppBlockedActivity.class).putExtra("pkg", pkg) // null: it is not known which one
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_NO_ANIMATION));
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /** A website the filter refused by name, over the browser that wanted it (see SiteShut). why: the kind of site. */
    static void site(Context c, String host, String why) {
        try {
            c.startActivity(new Intent(c, AppBlockedActivity.class).putExtra("site", host).putExtra("why", why)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_NO_ANIMATION));
        } catch (Exception ignored) {
        }
    }

    /** The same page a browser shows itself when it goes through Inspection (BlockedPage). */
    private void closedSite(String host, String why) {
        Stage s = Stage.plain(this).site(host);
        page = s;
        s.title(host + " is blocked");
        if (why != null && !why.startsWith("This site")) s.text(why);
        final String url = "https://" + host + "/";
        boolean canAsk = AskRules.site(this, url), canCode = UnlockCode.siteCodesPossible(this) && UnlockCode.adultRefusal(this, url) == null;
        ask = null;
        if (canAsk || canCode) {
            s.panel(AskBox.site(this, url, canAsk, canCode ? this::back : null, () -> {
                page.pushUp();
                paintSite(url);
            }));
            ask = s.mainOrClose(canAsk ? "Ask to open it" : "I have a code", v -> page.pull(), v -> back());
            if (canAsk) paintSite(url);
        } else s.main("Back", v -> back());
        s.show();
    }

    private void paintSite(String url) {
        if (ask == null) return;
        if (AskBox.siteWaiting(this, url) != null) page.rest(ask, "Asked", R.drawable.ic_check);
        else page.wake(ask, "Ask to open it");
    }

    /** Back to the browser, and one page back in it: what it still stands on is the closed site. */
    private void back() {
        finish();
        BlockAccessibilityService.backSoon();
    }

    /** A browser no website opens in on this phone (see BrowserCheck). */
    static void browser(Context c, String pkg) {
        try {
            c.startActivity(new Intent(c, AppBlockedActivity.class).putExtra("pkg", pkg).putExtra("browser", true)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_NO_ANIMATION));
        } catch (Exception ignored) {
        }
    }

    /** "Firefox doesn't work here", and the browser that does. */
    private void otherBrowser(String pkg, String label) {
        Stage s = Stage.plain(this);
        Drawable d = MyAppsActivity.iconOf(getPackageManager(), pkg);
        if (d != null) s.app(d);
        s.title(label + " doesn't work here");
        s.text("Websites don't open in it on this phone.");
        Intent go = null;
        String other = null;
        for (String p : new String[] {"com.android.chrome", "com.sec.android.app.sbrowser"}) {
            Intent i = getPackageManager().getLaunchIntentForPackage(p); // null while it is hidden
            if (i == null || Protection.crashes(this, p) || Agent.getSet(this, "heldSuspend").contains(p) || Agent.getSet(this, "overLimit").contains(p)) continue;
            go = i;
            other = MyAppsActivity.labelOf(getPackageManager(), p);
            break;
        }
        final Intent open = go;
        if (open != null && other != null) s.mainOrClose("Use " + other, v -> {
            startActivity(open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            finish();
        }, v -> leave());
        else s.main("OK", v -> leave());
        page = s;
        ask = null;
        s.show();
    }

    /**
     * OK / Back: to the home screen, then close. This page can now come up straight over Android's own "Action not allowed" box (no Home
     * pressed first), and closing it alone would show that box again.
     */
    private void leave() {
        try {
            startActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception ignored) {
        }
        finish();
    }

    @Override
    public void onBackPressed() {
        if (page != null && page.pushUp()) return;
        if (getIntent().getStringExtra("site") != null) back();
        else leave();
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        build();
    }

    @Override
    public void onWindowFocusChanged(boolean has) {
        super.onWindowFocusChanged(has);
        if (!has) return;
        if (android.os.Build.VERSION.SDK_INT >= 29) getWindow().getDecorView().getViewTreeObserver().registerFrameCommitCallback(BlockAccessibilityService::pageIsUp);
        getWindow().getDecorView().invalidate();
        if (android.os.Build.VERSION.SDK_INT < 29) BlockAccessibilityService.pageIsUp();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        build();
    }

    private Stage page;
    private Button ask;
    private boolean couldAsk;
    private final android.os.Handler look = new android.os.Handler(android.os.Looper.getMainLooper());
    /** While this page is open: the parent said yes, or its time began. Then it says so by itself. */
    private final Runnable watch = new Runnable() {
        @Override
        public void run() {
            String pkg = getIntent().getStringExtra("pkg");
            if (pkg != null && !closedNow(pkg)) {
                nowOpen(pkg);
                return;
            }
            if (pkg != null && couldAsk != AskRules.app(AppBlockedActivity.this, pkg)) build(); // the time to ask is over
            look.postDelayed(this, 1500);
        }
    };

    /** Is it still LockGuard that keeps this app closed? */
    private boolean closedNow(String pkg) {
        return Protection.crashes(this, pkg) || Agent.getSet(this, "hidden").contains(pkg) || Agent.getSet(this, "heldSuspend").contains(pkg) || Agent.getSet(this, "overLimit").contains(pkg);
    }

    @Override
    protected void onResume() {
        super.onResume();
        String pkg = getIntent().getStringExtra("pkg");
        look.removeCallbacks(watch);
        if (pkg != null && ask != null && AskRules.app(this, pkg)) paintAsk(pkg); // answered since this page was left open: they can ask again
        if (pkg != null && closedNow(pkg)) look.postDelayed(watch, 1500); // closed for another reason: nothing to wait for here
    }

    @Override
    protected void onPause() {
        super.onPause();
        look.removeCallbacks(watch);
    }

    private void build() {
        if (getIntent().getStringExtra("site") != null) {
            closedSite(getIntent().getStringExtra("site"), getIntent().getStringExtra("why"));
            return;
        }
        final String pkg = getIntent().getStringExtra("pkg");
        String l = pkg == null ? null : MyAppsActivity.labelOf(getPackageManager(), pkg);
        final String label = l == null ? "This app" : l;
        if (pkg != null && getIntent().getBooleanExtra("browser", false)) {
            otherBrowser(pkg, label);
            return;
        }

        JSONObject look = look(this, pkg);
        Stage s = face(this, pkg);
        page = s;

        boolean canAsk = AskRules.app(this, pkg);
        couldAsk = canAsk;
        boolean canCode = pkg != null && UserActivity.menuOn(this, "codes") && !look.optBoolean("noCode", false);
        ask = null;
        if (canAsk || canCode) {
            s.panel(AskBox.app(this, pkg, label, canAsk, canCode ? this::finish : null, () -> {
                page.pushUp();
                paintAsk(pkg);
            }));
            ask = s.mainOrClose(canAsk ? AskRules.word(this, pkg) : "I have a code", v -> page.pull(), v -> leave());
            if (canAsk) paintAsk(pkg);
        } else if (pkg == null && !MyAppsActivity.Lists.of(this).locked.isEmpty()) {
            s.mainOrClose("See the locked apps", v -> {
                startActivity(AppListActivity.open(this, AppListActivity.LOCKED));
                finish();
            }, v -> leave());
        } else s.main("OK", v -> leave());
        s.show();
    }

    /** What the page of a closed app says: its icon with a lock, a few words, and the countdown when it opens again by itself. */
    private static Stage face(Context c, String pkg) {
        String l = pkg == null ? null : MyAppsActivity.labelOf(c.getPackageManager(), pkg);
        final String label = l == null ? "This app" : l;
        JSONObject look = look(c, pkg);
        ClosedTime closed = ClosedTime.of(c, pkg, label); // it opens again by itself
        Stage s = closed != null ? Stage.in(c, ClosedTime.BLACK) : Stage.plain(c);
        try {
            if (!look.optString("color").isEmpty()) s = Stage.in(c, android.graphics.Color.parseColor(look.optString("color"))); // the parent's own color fills the page
        } catch (Exception ignored) {
        }
        String picture = look.optString("icon");
        Drawable d = pkg == null || !picture.isEmpty() ? null : MyAppsActivity.iconOf(c.getPackageManager(), pkg);
        if (!picture.isEmpty() && !"none".equals(picture)) s.emoji(picture);
        else if (d != null) s.app(d);
        s.title(!look.optString("title").isEmpty() ? look.optString("title").replace("{app}", label) : closed != null ? closed.title : label + " is blocked");
        // One line only when it says something: the parent's own words, or when it opens again.
        String own = parentMessage(c, pkg), line = closed != null ? closed.text : own;
        if (line != null) s.text(line);
        if (closed != null && closed.until > System.currentTimeMillis()) s.middle(closed.countdown(c, s), 34);
        return s;
    }

    /**
     * The same page as a picture, for the sheet the accessibility service puts up the moment a locked icon is tapped: the page is there at once, and the real
     * one comes up behind it. (The sheet was plain black before, for almost half a second.) Null when it could not be drawn.
     */
    static android.view.View sheet(Context c, String pkg) {
        try {
            Context t = new android.view.ContextThemeWrapper(c, R.style.AppTheme);
            Stage s = face(t, pkg);
            boolean ask = AskRules.app(c, pkg), code = pkg != null && UserActivity.menuOn(c, "codes") && !look(c, pkg).optBoolean("noCode", false);
            if (ask || code) {
                Button b = s.mainOrClose(ask ? AskRules.word(c, pkg) : "I have a code", v -> { }, v -> { });
                if (ask && MyAppsActivity.asked(c, pkg)) s.rest(b, "Asked", R.drawable.ic_check);
            } else s.main("OK", v -> { });
            android.view.View v = s.view(true);
            android.content.res.Resources r = c.getResources();
            int top = r.getIdentifier("status_bar_height", "dimen", "android"), low = r.getIdentifier("navigation_bar_height", "dimen", "android");
            android.widget.FrameLayout box = new android.widget.FrameLayout(t);
            box.setBackground(v.getBackground()); // the color and the shield are the whole screen's, as on the page itself
            v.setBackground(null);
            box.setPadding(0, top > 0 ? r.getDimensionPixelSize(top) : 0, 0, low > 0 ? r.getDimensionPixelSize(low) : 0);
            box.addView(v, new android.widget.FrameLayout.LayoutParams(android.view.ViewGroup.LayoutParams.MATCH_PARENT, android.view.ViewGroup.LayoutParams.MATCH_PARENT));
            return box;
        } catch (Throwable e) {
            return null;
        }
    }

    private void paintAsk(String pkg) {
        if (ask == null) return;
        if (MyAppsActivity.asked(this, pkg)) page.rest(ask, "Asked", R.drawable.ic_check);
        else page.wake(ask, AskRules.word(this, pkg));
    }

    /** It opened while this page was up. */
    private void nowOpen(String pkg) {
        final Intent go = getPackageManager().getLaunchIntentForPackage(pkg);
        if (go == null) {
            leave();
            return;
        }
        Stage s = new Stage(this, page.color, page.ink);
        Drawable d = MyAppsActivity.iconOf(getPackageManager(), pkg);
        if (d != null) s.openApp(d);
        String l = MyAppsActivity.labelOf(getPackageManager(), pkg);
        s.title((l == null ? "It" : l) + " is unlocked");
        s.text("You can use it now.");
        s.mainOrClose("Open " + (l == null || l.length() > 18 ? "it" : l), v -> {
            startActivity(go.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            finish();
        }, v -> leave());
        page = s;
        ask = null;
        s.show();
    }
}
