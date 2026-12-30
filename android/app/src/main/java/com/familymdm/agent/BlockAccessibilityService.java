package com.familymdm.agent;

import android.accessibilityservice.AccessibilityService;
import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.widget.Toast;

import com.familymdm.agent.sitepolicy.InAppRules;

import java.util.ArrayDeque;

/**
 * Two jobs, both switched on from the dashboard, both needing this service turned on once in the
 * phone's Settings → Accessibility (Android allows no app to turn it on for itself):
 * 1. Blocked app screens (AppBlocklist): backs out of them the instant they open.
 * 2. Web pages inside apps (InAppRules): closes the browser page an app opens on top of itself
 *    and, in the stricter mode, any app screen that contains a web page.
 * 3. Message alerts and screenshots on request (see Monitor), only when switched on from the
 *    dashboard; the phone tells the child when either is used. Otherwise it looks only at what
 *    kind of screen is open (class names), never at what is written on it.
 */
public class BlockAccessibilityService extends AccessibilityService {
    /** The running service, for Monitor.screenshot(); null while switched off. */
    static volatile BlockAccessibilityService instance;
    private String lastPkg;
    private long lastSearchLook;

    @Override
    protected void onServiceConnected() {
        super.onServiceConnected();
        instance = this;
        BrowserSites.start(this);
        liftBriefSuspensions(this); // a brief 'Looks broken' suspension left over from before a restart
    }

    /** Android calls this the moment the service is switched off (in Settings, a shortcut or anywhere): put the switch back at once. */
    @Override
    public boolean onUnbind(android.content.Intent intent) {
        SelfSetup.reenableAtOnce(this);
        return super.onUnbind(intent);
    }

    @Override
    public void onDestroy() {
        SelfSetup.reenableAtOnce(this);
        instance = null;
        BrowserSites.stop();
        uncover.run();
        if (dragWatch != null) dragWatch.getLooper().quitSafely();
        PartBlocker.stopPicking(this);
        PartBlocker.clearCovers(this);
        super.onDestroy();
    }
    private long lastWindowAt, lastCheckAt, lastNoteAt, lastHomeAt;
    /** The app a screen really belongs to while it is a window of another app (Gemini's screens inside the Google app); null otherwise. */
    private String embeddedOwner;
    private long lastGeminiAppAt;
    /** What the last Google window reported (event type and screen name); added to the log line when Google is blocked, so it shows why a screen counted as Google. */
    private String googleDiag = "";
    /** The text of this service's own description (res/values/lg_a11y.xml). Settings shows it on the service's page, on every phone, so it marks that page. */
    private static final String A11Y_MARK = "LockGuard keeps the filter and app locks working";

    /** True when the Settings screen in front is this service's own accessibility page (the one with its on/off switch). */
    private boolean isOwnAccessibilityPage() {
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) return false;
        try {
            CharSequence rp = root.getPackageName();
            if (rp == null || !"com.android.settings".contentEquals(rp)) return false;
            java.util.List<AccessibilityNodeInfo> hit = root.findAccessibilityNodeInfosByText(A11Y_MARK);
            if (hit != null && !hit.isEmpty()) return true;
            // The description can sit below the fold (and is then not on the screen at all). Then: this app's name, the word
            // "accessibility" and one or two switches. The list of all accessibility services has many rows and no such pair.
            java.util.List<AccessibilityNodeInfo> name = root.findAccessibilityNodeInfosByText("LockGuard");
            if (name == null || name.isEmpty()) return false;
            java.util.List<AccessibilityNodeInfo> acc = root.findAccessibilityNodeInfosByText("ccessibility");
            if (acc == null || acc.isEmpty()) return false;
            int sw = countSwitches(root, 0);
            return sw >= 1 && sw <= 2;
        } catch (Exception e) {
            return false;
        }
    }

    private static int countSwitches(AccessibilityNodeInfo n, int depth) {
        if (n == null || depth > 14) return 0;
        int c = n.isCheckable() ? 1 : 0;
        for (int i = 0; i < n.getChildCount(); i++) c += countSwitches(n.getChild(i), depth + 1);
        return c;
    }

    private long a11yPollUntil, a11yLoggedAt;
    // ---------- the switch of the Discover panel itself ----------

    private static final String HOME_APP = "com.sec.android.app.launcher", PIXEL_HOME = "com.google.android.apps.nexuslauncher";
    private static final String MEDIA_PAGE = "com.android.homescreen.settings.MinusOnePageSettingActivity";
    private boolean mediaWorking;
    private long mediaTriedAt;

    /** Google locked for good (not just outside its hours), so the Discover panel must be switched off. */
    private boolean discoverMustBeOff() {
        try {
            return ("," + Agent.prefs(this).getString("crashApps", "") + ",").contains("," + Protection.GOOGLE + ",")
                    && !EmergencyUnlock.isActive(this) && Agent.dpm(this).isDeviceOwnerApp(getPackageName());
        } catch (Exception e) {
            return false;
        }
    }

    /**
     * Samsung's home screen has a page with one switch for the Discover panel ("Add media page to Home screen"). Android gives a manager no call for
     * it, so LockGuard presses it, like its other switches: off when Google is locked, and whoever opens the page meanwhile is sent home, like
     * from LockGuard's own accessibility page. Switched on some other way (editing the home screen), the next swipe to it switches it off again.
     */
    private void watchMediaPage(String cls) {
        if (mediaWorking) return;
        boolean page = MEDIA_PAGE.equals(cls);
        if (!page && !cls.endsWith("LauncherActivity")) return;
        android.content.SharedPreferences p = Agent.prefs(this);
        if (!discoverMustBeOff()) {
            if (p.getBoolean("mediaPageOff", false)) p.edit().remove("mediaPageOff").apply();
            return;
        }
        if (page) mediaPageOff(true);
        else if (!p.getBoolean("mediaPageOff", false) && !bouncing && System.currentTimeMillis() - p.getLong("mediaPageFailAt", 0) > 6 * 3600_000L) mediaPageOff(false);
    }

    /** opened: a person opened the page. Otherwise LockGuard opens it itself (only from the home screen, never over an app in use). */
    private void mediaPageOff(boolean opened) {
        long now = System.currentTimeMillis();
        if (mediaWorking || !discoverMustBeOff()) return;
        if (!opened) {
            if (now - mediaTriedAt < 20_000) return;
            mediaTriedAt = now;
            android.content.Intent i = new android.content.Intent().setClassName(HOME_APP, MEDIA_PAGE).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK
                    | android.content.Intent.FLAG_ACTIVITY_NO_ANIMATION | android.content.Intent.FLAG_ACTIVITY_NO_HISTORY | android.content.Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS);
            try {
                if (getSystemService(android.app.KeyguardManager.class).isKeyguardLocked()) return;
                if (getPackageManager().resolveActivity(i, 0) == null) { // another home screen: only the swipe is stopped there
                    Agent.prefs(this).edit().putLong("mediaPageFailAt", now).apply();
                    return;
                }
                coveredAt = now;
                coverNow();
                startActivity(i);
            } catch (Exception e) {
                Agent.prefs(this).edit().putLong("mediaPageFailAt", now).apply();
                main.post(uncover);
                return;
            }
        } else {
            coveredAt = now;
            coverNow();
        }
        mediaWorking = true;
        main.post(new Runnable() {
            int tries;
            boolean pressed;
            long pressedAt;

            @Override
            public void run() {
                long n = System.currentTimeMillis();
                coveredAt = n;
                coverNow();
                Boolean on = null;
                try {
                    AccessibilityNodeInfo root = getRootInActiveWindow();
                    AccessibilityNodeInfo sw = root == null ? null : byId(root, "sesl_switchbar_switch");
                    if (sw != null && sw.refresh()) {
                        on = sw.isChecked();
                        if (on && n - pressedAt > 900) {
                            AccessibilityNodeInfo t = sw;
                            while (t != null && !t.isClickable()) t = t.getParent();
                            if (t != null && t.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                                pressed = true;
                                pressedAt = n;
                            }
                        }
                    }
                } catch (Exception ignored) {
                }
                if (Boolean.FALSE.equals(on)) {
                    Agent.prefs(BlockAccessibilityService.this).edit().putBoolean("mediaPageOff", true).remove("mediaPageFailAt").apply();
                    end(opened ? "Someone opened the Discover switch: " + (pressed ? "switched off again and " : "") + "sent home"
                            : pressed ? "Google is locked: its Discover page was switched off on the home screen" : null);
                    return;
                }
                if (++tries > 30) {
                    if (!opened) Agent.prefs(BlockAccessibilityService.this).edit().putLong("mediaPageFailAt", n).apply();
                    end("The Discover switch could not be switched off here; swiping to it is still stopped");
                    return;
                }
                main.postDelayed(this, 120);
            }

            private void end(String note) {
                if (note != null) Agent.addEvent(BlockAccessibilityService.this, "restriction", note);
                lastHomeAt = System.currentTimeMillis();
                performGlobalAction(GLOBAL_ACTION_HOME);
                main.removeCallbacks(uncover);
                main.postDelayed(uncover, 450);
                main.postDelayed(() -> mediaWorking = false, 700);
            }
        });
    }

    private static AccessibilityNodeInfo byId(AccessibilityNodeInfo root, String id) {
        java.util.List<AccessibilityNodeInfo> l = root.findAccessibilityNodeInfosByViewId(HOME_APP + ":id/" + id);
        return l == null || l.isEmpty() ? null : l.get(0);
    }

    private long outAt, leftAt;
    private String leftPkg = "";

    /**
     * Out of a page that must not be used, for good. Pressing Home alone left the page standing behind the home screen: opened again from the recent
     * apps it was there at once, and quick enough its button could be pressed ("Reset accessibility settings", S25, 2026-12-28). So: a sheet that
     * takes every tap, and all windows of the app are thrown away (Android does that with an app that is suspended, the recent apps included; a
     * page can stand in a second window, so starting one of them over is not enough). Where that is not possible: back, and started over.
     */
    static void outOf(String pkg) {
        final BlockAccessibilityService s = instance;
        if (s == null || now0() - s.outAt < 900) return; // on its way out already
        s.outAt = now0();
        s.coverNow();
        if (suspendBriefly(s, pkg, 700)) {
            s.lastHomeAt = now0();
            s.performGlobalAction(GLOBAL_ACTION_HOME);
            s.main.removeCallbacks(s.uncover);
            s.main.postDelayed(s.uncover, 750);
            return;
        }
        s.performGlobalAction(GLOBAL_ACTION_BACK);
        s.main.postDelayed(() -> {
            try {
                android.content.Intent first = s.getPackageManager().getLaunchIntentForPackage(pkg); // what its icon opens: the window that is in the recent apps
                if (first == null && "com.android.settings".equals(pkg)) first = new android.content.Intent(android.provider.Settings.ACTION_SETTINGS).setPackage(pkg);
                if (first != null) s.startActivity(first.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK | android.content.Intent.FLAG_ACTIVITY_CLEAR_TASK
                        | android.content.Intent.FLAG_ACTIVITY_NO_ANIMATION));
            } catch (Exception e) {
                android.util.Log.w("LockGuard", "start over " + pkg + ": " + e);
            }
            s.lastHomeAt = now0();
            s.performGlobalAction(GLOBAL_ACTION_HOME);
            s.main.removeCallbacks(s.uncover);
            s.main.postDelayed(s.uncover, 600);
        }, 150);
    }

    /** One step back out of a closed screen of an app that may be used otherwise. Is it there again right after, the app starts over. */
    static void stepOut(String pkg) {
        final BlockAccessibilityService s = instance;
        if (s == null) return;
        long n = now0();
        boolean again = pkg.equals(s.leftPkg) && n - s.leftAt < 4000 && n - s.leftAt > 500;
        s.leftPkg = pkg;
        s.leftAt = n;
        if (again) outOf(pkg);
        else s.performGlobalAction(GLOBAL_ACTION_BACK);
    }

    private boolean a11yPolling;

    /**
     * Nobody gets to this service's switch in Settings. The page fills in a moment after Settings opens it, so one look at the
     * first event can miss it: after every Settings event the screen is checked every 150 ms for 2.5 seconds. Back at first,
     * the home screen if it is still there a moment later.
     */
    private void guardOwnAccessibilityPage() {
        a11yPollUntil = System.currentTimeMillis() + 2500;
        if (a11yPolling) return;
        try {
            if (EmergencyUnlock.isActive(this) || SelfSetup.released) return;
            if (!Agent.dpm(this).isDeviceOwnerApp(getPackageName())) return;
        } catch (Exception e) {
            return;
        }
        a11yPolling = true;
        main.post(new Runnable() {
            @Override
            public void run() {
                long n = System.currentTimeMillis();
                if (n > a11yPollUntil) {
                    a11yPolling = false;
                    return;
                }
                PartBlocker.lookAtSettings(BlockAccessibilityService.this); // the other protected pages too: their words can come after the last event
                if (isOwnAccessibilityPage()) {
                    outOf("com.android.settings");
                    a11yPollUntil = Math.max(a11yPollUntil, n + 1500);
                    if (n - a11yLoggedAt > 5000) {
                        a11yLoggedAt = n;
                        Agent.addEvent(BlockAccessibilityService.this, "restriction", "Someone opened LockGuard's accessibility page: sent back");
                    }
                }
                main.postDelayed(this, 150);
            }
        });
    }
    private final Handler main = new Handler(Looper.getMainLooper());
    private android.view.View cover;

    /** LockGuard's block page is up and drawn: the black sheet may lift. (Lifted any earlier, what is under it showed while the page faded in.) */
    /** It just turned out that no website opens in this browser: if they are looking at it now, our page takes its place. */
    static void browserFoundOut(String pkg) {
        final BlockAccessibilityService s = instance;
        if (s != null) s.main.post(() -> {
            if (s.inFront(pkg) && BrowserCheck.useless(s, pkg)) AppBlockedActivity.browser(s, pkg);
        });
    }

    private int quietLooks, quietBacks;
    /** Android's box away without a page of ours: a step back as soon as it is really in front (one that comes too early is lost), and once more if it stayed. */
    private final Runnable quietBox = new Runnable() {
        @Override
        public void run() {
            String front = frontPkg();
            boolean box = "com.android.settings".equals(front) || "android".equals(front);
            if (box) {
                performGlobalAction(GLOBAL_ACTION_BACK);
                quietBacks++;
            }
            if (++quietLooks < 14 && quietBacks < 5 && (box || quietBacks == 0)) main.postDelayed(this, box ? 450 : 150);
        }
    };

    /** These apps were closed just now (paused, or their time ended): if one of them is what is on the screen, our page takes its place. */
    static void shutIfOpen(java.util.Set<String> pkgs) {
        final BlockAccessibilityService s = instance;
        if (s == null || pkgs.isEmpty()) return;
        // Looked at now: a moment later Android has closed the frozen app by itself, and the home screen is in front (then no page came at all).
        final String was = s.frontPkg();
        if (was.isEmpty() || !pkgs.contains(was) || EmergencyUnlock.isActive(s)) return;
        s.main.postDelayed(() -> {
            if (!Protection.crashes(s, was) || s.inFront(s.getPackageName())) return;
            s.lastNoteAt = 0;
            if (s.inFront(was)) s.blockNow(was, was, System.currentTimeMillis());
            else s.showStopped(was, System.currentTimeMillis());
        }, 450);
    }

    static BlockAccessibilityService running() {
        return instance;
    }

    /** One step back in the app that comes to the front now: our page over a browser was closed. */
    static void backSoon() {
        final BlockAccessibilityService s = instance;
        if (s != null) s.main.postDelayed(() -> s.performGlobalAction(GLOBAL_ACTION_BACK), 350);
    }

    static void pageIsUp() {
        BlockAccessibilityService s = instance;
        if (s != null) s.main.postDelayed(s.uncover, android.os.Build.VERSION.SDK_INT >= 29 ? 60 : 250); // its picture is on the screen by then
    }

    /**
     * The icon of a locked app was tapped on the home screen: covered at once in the color of the block page, so that neither the app's first page
     * (one that is only closed) nor Android's own box (a frozen one) is ever seen. Its name has to be all there is (a folder says that it is one).
     */
    private String lockedIcon(AccessibilityEvent event, String pkg) {
        java.util.Set<String> all = Agent.getSet(this, "heldSuspend");
        for (String p : Agent.prefs(this).getString("crashClose", "").split(",")) if (!p.isEmpty()) all.add(p);
        if (all.isEmpty() || EmergencyUnlock.isActive(this) || SelfSetup.released) return null;
        return iconIn(event, pkg, all);
    }

    void main(Runnable r) {
        main.post(r);
    }

    /** Is the home screen in front right now? */
    boolean atHome() {
        return isHome(frontPkg());
    }

    private boolean isHome(String pkg) {
        android.content.pm.ResolveInfo home = getPackageManager().resolveActivity(new android.content.Intent(android.content.Intent.ACTION_MAIN).addCategory(android.content.Intent.CATEGORY_HOME), 0);
        return home != null && home.activityInfo != null && home.activityInfo.packageName.equals(pkg);
    }

    private final java.util.Map<String, java.util.Set<String>> names = new java.util.HashMap<>();
    private long namesAt;

    /**
     * What this app is called on the phone: its own name, and what is written under its icon. They can differ: the YouTube from Morphe calls itself
     * "YouTube Morphe", but its icon says "YouTube". (By its own name only, a tap on it was "some locked app": no countdown, no words of its own.)
     */
    private java.util.Set<String> names(String pkg) {
        long now = System.currentTimeMillis();
        if (now - namesAt > 600_000L) {
            names.clear();
            namesAt = now;
        }
        java.util.Set<String> out = names.get(pkg);
        if (out != null) return out;
        out = new java.util.LinkedHashSet<>();
        android.content.pm.PackageManager pm = getPackageManager();
        try {
            out.add(pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString());
            for (android.content.pm.ResolveInfo r : pm.queryIntentActivities(new android.content.Intent(android.content.Intent.ACTION_MAIN).addCategory(android.content.Intent.CATEGORY_LAUNCHER).setPackage(pkg), 0))
                out.add(String.valueOf(r.loadLabel(pm)));
        } catch (Exception ignored) {
        }
        out.remove("");
        names.put(pkg, out);
        return out;
    }

    /** Does an app that is not locked have an icon with this same name? Then a tap on it says nothing about the locked one. */
    private boolean otherIcon(String label, java.util.Set<String> locked) {
        android.content.pm.PackageManager pm = getPackageManager();
        for (android.content.pm.ResolveInfo r : pm.queryIntentActivities(new android.content.Intent(android.content.Intent.ACTION_MAIN).addCategory(android.content.Intent.CATEGORY_LAUNCHER), 0))
            if (r.activityInfo != null && !locked.contains(r.activityInfo.packageName) && label.contentEquals(r.loadLabel(pm))) return true;
        return false;
    }

    /** The locked app whose icon was tapped last (null: the last tap was something else). */
    private String lastLockedTap;

    /** Which of these apps' icons was tapped on the home screen? Null for none of them. */
    private String iconIn(AccessibilityEvent event, String pkg, java.util.Set<String> all) {
        try {
            android.content.pm.PackageManager pm = getPackageManager();
            if (!isHome(pkg)) return null;
            java.util.List<String> texts = new java.util.ArrayList<>();
            for (CharSequence cs : event.getText()) if (cs != null) texts.add(cs.toString());
            String said = event.getContentDescription() == null ? null : event.getContentDescription().toString();
            if (texts.isEmpty() && said == null) return null;
            for (String p : all) {
                for (String label : names(p)) {
                    if (com.familymdm.agent.sitepolicy.IconWords.is(label, texts, said) && !otherIcon(label, all)) return p; // two apps called "Calculator", one of them open: no page flashes up over that one (A16)
                }
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    // ---------- Gemini while Google is locked (see GeminiPass) ----------

    private long geminiTapAt, popUpAt;
    private int geminiAgain;
    /** Since Gemini was asked for: did a window of its come up inside the Google app, and did one say by its name that it is Gemini's? */
    private boolean geminiCame, geminiNamed, geminiNoted;
    /** How the assistant button was answered the last time (the pop-up, the whole app), for the phone's report. */
    static volatile String geminiButton = "";
    private Handler geminiWork; // Android takes a moment to wake and freeze an app: never on this service's own thread

    /**
     * Gemini was asked for while the Google app it lives in is frozen: Google is woken, and Gemini opens. sheet: behind a sheet in Gemini's own color, because
     * its icon was tapped and Android's box may be on its way. The assistant button starts nothing by itself, so there is nothing to hide.
     */
    private void openGemini(boolean sheet) {
        askedForGemini();
        geminiAgain = 0;
        if (sheet) {
            boolean dark = (getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK) == android.content.res.Configuration.UI_MODE_NIGHT_YES;
            coverNow(dark ? 0xFF131314 : 0xFFFFFFFF);
            main.removeCallbacks(uncover);
            main.postDelayed(uncover, 4000); // lifted as soon as Gemini shows
        }
        GeminiPass.begin();
        if (geminiWork == null) {
            android.os.HandlerThread th = new android.os.HandlerThread("gemini");
            th.start();
            geminiWork = new Handler(th.getLooper());
        }
        geminiWork.post(() -> GeminiPass.wake(this));
        main.removeCallbacks(geminiWatch);
        main.postDelayed(geminiWatch, 5_000);
    }

    private void askedForGemini() {
        geminiTapAt = now0();
        geminiCame = geminiNamed = geminiNoted = false;
    }

    /** Was the last thing pressed, a moment ago, something called Gemini? */
    private boolean saysGemini() {
        return now0() - lastClickAt < 3000 && lastClickText != null && lastClickText.toLowerCase(java.util.Locale.ROOT).contains("gemini");
    }

    /** The assistant button, with Google locked (AssistActivity); how: AssistKey.HOW. False when Gemini may not be used, or cannot be let in alone. */
    static boolean assistant(Context c, int how) {
        if (Protection.crashes(c, Protection.GEMINI) || Agent.getSet(c, "hidden").contains(Protection.GEMINI) || Agent.getSet(c, "overLimit").contains(Protection.GEMINI)
                || c.getPackageManager().getLaunchIntentForPackage(Protection.GEMINI) == null) return false;
        final BlockAccessibilityService s = instance;
        if (s == null) return false; // nobody would tell Gemini's screens from Google's
        if (QuietMode.active(c) && !QuietMode.allowed(c, Protection.GEMINI)) { // only calls now
            QuietMode.tell(c);
            return true;
        }
        s.main.post(() -> {
            if (GeminiPass.needed(s)) s.openGemini(false);
            else s.askedForGemini();
            s.popUp(how);
        });
        return true;
    }

    /**
     * Gemini's small pop-up over the app that is open, as the button does on any phone: Google is awake, so the button is lent back to it and pressed once
     * more. Where that does not bring it up (another assistant was chosen, a phone without that call), Gemini opens as a whole app.
     */
    private void popUp(int how) {
        if (GeminiPass.on() && !GeminiPass.awake()) {
            main.postDelayed(() -> popUp(how), 40);
            return;
        }
        boolean cameBack = now0() - popUpAt < AssistKey.LENT_MS; // the press came straight back to LockGuard: never round and round
        popUpAt = now0();
        boolean lent = !cameBack && GeminiPass.on() && AssistKey.lend(this), pressed = lent && AssistKey.press(this, how), asking = false;
        if (lent && !pressed) {
            try {
                startActivity(new android.content.Intent(this, AssistAskActivity.class).putExtra(AssistKey.HOW, how)
                        .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK | android.content.Intent.FLAG_ACTIVITY_NO_ANIMATION));
                asking = true;
            } catch (Exception ignored) {
            }
        }
        if (geminiWork != null) geminiWork.postDelayed(() -> Protection.holdSuspended(this), AssistKey.LENT_MS + 100); // the button is LockGuard's again
        note(pressed ? "asked for the pop-up" : asking ? "asked for the pop-up the second way" : "the whole app" + (cameBack ? " (the press came back)" : ""));
        main.removeCallbacks(wholeGemini);
        if (pressed || asking) main.postDelayed(wholeGemini, 3500);
        else startGemini();
    }

    /** No pop-up came: Gemini as a whole app. */
    private final Runnable wholeGemini = () -> {
        if (geminiCame || !GeminiPass.on()) return;
        note("no pop-up came, the whole app");
        startGemini();
    };

    /** Android said no to AssistAskActivity: nothing to wait for. */
    static void noPopUp() {
        BlockAccessibilityService s = instance;
        if (s == null) return;
        s.main.removeCallbacks(s.wholeGemini);
        s.main.post(s.wholeGemini);
    }

    private void note(String what) {
        geminiButton = new java.text.SimpleDateFormat("HH:mm:ss", java.util.Locale.US).format(new java.util.Date()) + " " + what;
    }

    /**
     * Android's box came up for Gemini: its own tap was quicker than the waking, or it was opened some other way than from its icon (a widget, a
     * notification). Away with the box, and Gemini once more.
     */
    private boolean geminiBox() {
        if (now0() - geminiTapAt > 5000) {
            if (!saysGemini() || !GeminiPass.needed(this)) return false;
            openGemini(true);
        } else if (!GeminiPass.on()) return false;
        if (geminiAgain++ < 2) {
            performGlobalAction(GLOBAL_ACTION_BACK);
            main.postDelayed(this::startGemini, 150);
        }
        return true;
    }

    private void startGemini() {
        if (GeminiPass.on() && !GeminiPass.awake()) {
            main.postDelayed(this::startGemini, 60);
            return;
        }
        try {
            android.content.Intent i = getPackageManager().getLaunchIntentForPackage(Protection.GEMINI);
            if (i != null) startActivity(i.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception ignored) {
        }
    }

    /** What came to the front while Google is awake for Gemini. */
    private void geminiWindow(String pkg, String owner, CharSequence cls) {
        if (Protection.GEMINI.equals(owner) || Protection.GEMINI.equals(pkg)) {
            GeminiPass.seen();
            if (!Protection.GOOGLE.equals(pkg)) return;
            String name = String.valueOf(cls);
            boolean named = Protection.isGeminiScreen(name);
            if (popUpAt >= geminiTapAt && (!geminiCame || named && !geminiNoted)) {
                geminiNoted = named;
                note(name.substring(name.lastIndexOf('.') + 1) + " came up after " + (now0() - geminiTapAt) + " ms");
            }
            geminiCame = true;
            main.postDelayed(uncover, 120);
        } else if (!isHome(pkg)) main.postDelayed(uncover, 120); // it was something else after all
        else { // back on the home screen, or not there yet: a slow phone takes seconds to bring Gemini up
            main.removeCallbacks(geminiGone);
            main.postDelayed(geminiGone, Math.max(400, (geminiCame ? 2500 : 6000) - (now0() - geminiTapAt)));
        }
    }

    /** Gemini's pop-up lies over another app, and that one goes on reporting things of its own: it is only in front once the pop-up is really gone. */
    private final Runnable popUpGone = () -> {
        if (!inFront(Protection.GOOGLE)) embeddedOwner = null;
    };

    /** What was pressed before Android's box came, for the log. The words only from the home screen and the status bar, never from inside an app. */
    private String pressed() {
        if (lastClickAt == 0 || now0() - lastClickAt > 3000) return " [nothing tapped: a button or a gesture]";
        if (lastClickPkg != null && !isHome(lastClickPkg) && !"com.android.systemui".equals(lastClickPkg)) return " [tapped in " + lastClickPkg + "]";
        String t = lastClickText == null ? "" : lastClickText.trim();
        return " [tapped \"" + (t.length() > 24 ? t.substring(0, 24) : t) + "\"]";
    }

    private final Runnable geminiGone = () -> {
        if (GeminiPass.on() && isHome(frontPkg()) && geminiWork != null) geminiWork.post(() -> GeminiPass.sleep(this));
    };

    /** Left some other way: another app, the screen off. */
    private final Runnable geminiWatch = new Runnable() {
        @Override
        public void run() {
            if (!GeminiPass.on()) return;
            android.os.PowerManager pm = (android.os.PowerManager) getSystemService(POWER_SERVICE);
            boolean lit = pm == null || pm.isInteractive();
            if (lit && Protection.GEMINI.equals(embeddedOwner) && inFront(Protection.GOOGLE)) GeminiPass.seen();
            boolean home = lit && now0() - geminiTapAt > 6000 && isHome(frontPkg()); // a pop-up over the home screen can close without a word from that
            if ((home || GeminiPass.left()) && geminiWork != null) geminiWork.post(() -> GeminiPass.sleep(BlockAccessibilityService.this));
            else main.postDelayed(this, 5_000);
        }
    };

    /** A black sheet over the whole screen, added at once; it lifts by itself once the home screen is up. */
    private void coverNow() {
        coverNow(0xFF000000);
    }

    /** The color of the block page that comes next for this app, so that the cover looks like that page opening. */
    private int pageColor(String pkg) {
        try {
            String own = AppBlockedActivity.look(this, pkg).optString("color");
            return own.isEmpty() ? Protection.scheduleLocked(this, pkg) ? ClosedTime.BLACK : Theme.get(this).hero : android.graphics.Color.parseColor(own);
        } catch (Exception e) {
            return 0xFF000000;
        }
    }

    private void coverNow(int color) {
        coverNow(color, null);
    }

    /** pkg: the sheet looks like the page of this app right away; null: only its color. */
    private void coverNow(int color, String pkg) {
        try {
            if (cover == null) {
                android.view.WindowManager.LayoutParams lp = new android.view.WindowManager.LayoutParams(
                        android.view.WindowManager.LayoutParams.MATCH_PARENT, android.view.WindowManager.LayoutParams.MATCH_PARENT,
                        android.view.WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
                        android.view.WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | android.view.WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                                | android.view.WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                        android.graphics.PixelFormat.OPAQUE);
                if (android.os.Build.VERSION.SDK_INT >= 30) { // the whole screen, under the status bar and the camera too
                    lp.setFitInsetsTypes(0);
                    lp.layoutInDisplayCutoutMode = android.view.WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
                }
                android.view.View face = pkg == null ? null : AppBlockedActivity.sheet(this, pkg);
                android.view.View v = face != null ? face : new android.view.View(this);
                if (face == null) v.setBackgroundColor(color);
                v.setClickable(true); // every tap lands on the sheet, never on the app under it
                v.setOnTouchListener((view, e) -> true);
                ((android.view.WindowManager) getSystemService(WINDOW_SERVICE)).addView(v, lp);
                cover = v;
            }
            main.removeCallbacks(uncover);
            main.postDelayed(uncover, 1500);
        } catch (Exception ignored) {
        }
    }

    private boolean musicPlaying() {
        try {
            android.media.AudioManager am = (android.media.AudioManager) getSystemService(AUDIO_SERVICE);
            return am != null && am.isMusicActive();
        } catch (Exception e) {
            return false;
        }
    }

    /**
     * "Looks broken" really closes the app, like a real crash: whatever it started in the moment it was open (a song
     * tapped quickly) is paused, and its process is ended once it is behind the home screen. Tried three times, since
     * a playing app only becomes killable after its music stops. Music that was already playing before (another app)
     * is left alone.
     */
    private void closeApp(final String pkg, final boolean musicBefore) {
        if (Protection.closedOnly(this, pkg)) return; // sent home is enough: it is meant to keep running
        // Google was only awake for Gemini, and one of its own screens was opened: frozen again right now, which closes all its screens.
        if (Protection.GOOGLE.equals(pkg) && GeminiPass.on() && geminiWork != null) {
            googleShutAt = now0();
            geminiWork.post(() -> GeminiPass.sleep(this));
            return;
        }
        final android.app.ActivityManager am = (android.app.ActivityManager) getSystemService(ACTIVITY_SERVICE);
        // Its screens close at once: Android finishes every screen of a suspended app (checked on the A16), so nothing in
        // it can be tapped. Lifted again 1.5 s later so the icon works (and "keeps stopping" shows) the next time.
        suspendBriefly(this, pkg);
        for (long delay : new long[]{350, 1200, 3000}) {
            main.postDelayed(() -> {
                try {
                    if (!musicBefore && musicPlaying()) {
                        android.media.AudioManager audio = (android.media.AudioManager) getSystemService(AUDIO_SERVICE);
                        long t = android.os.SystemClock.uptimeMillis();
                        for (int code : new int[]{android.view.KeyEvent.KEYCODE_MEDIA_PAUSE, android.view.KeyEvent.KEYCODE_MEDIA_STOP}) {
                            audio.dispatchMediaKeyEvent(new android.view.KeyEvent(t, t, android.view.KeyEvent.ACTION_DOWN, code, 0));
                            audio.dispatchMediaKeyEvent(new android.view.KeyEvent(t, t, android.view.KeyEvent.ACTION_UP, code, 0));
                        }
                    }
                    if (am != null) am.killBackgroundProcesses(pkg);
                    // The real force-stop: hidden for a moment, shown again. Not for an app that is kept frozen: it can't open anyway,
                    // and the hide-and-show made Samsung's home screen drop its icon (seen on the A16: Google's icon never came back).
                    // Nor for Google while it is locked at all: it may have been woken for Gemini and be frozen again by now (the icon went that way too).
                    if (delay == 1200 && !Agent.getSet(getApplicationContext(), "heldSuspend").contains(pkg)
                            && !(Protection.GOOGLE.equals(pkg) && Protection.crashes(getApplicationContext(), pkg))) forceStop(getApplicationContext(), pkg);
                } catch (Exception ignored) {
                }
            }, delay);
        }
    }

    /** Suspends an app for 1.5 s (closes all its screens), remembered so a restart in between lifts it too. */
    static void suspendBriefly(Context c, String pkg) {
        suspendBriefly(c, pkg, 1500);
    }

    /** The same for a time of choice. False when Android did not do it (not the device owner, or an app it never suspends). */
    static boolean suspendBriefly(Context c, String pkg, long ms) {
        final Context app = c.getApplicationContext();
        try {
            android.app.admin.DevicePolicyManager dpm = Agent.dpm(app);
            if (!dpm.isDeviceOwnerApp(app.getPackageName())) return false;
            java.util.Set<String> held = Agent.getSet(app, "briefSuspend");
            held.add(pkg);
            Agent.putSet(app, "briefSuspend", held);
            String[] refused = dpm.setPackagesSuspended(Agent.admin(app), new String[]{pkg}, true);
            new Handler(Looper.getMainLooper()).postDelayed(() -> liftBriefSuspensions(app), ms);
            return refused == null || refused.length == 0;
        } catch (Exception e) {
            return false;
        }
    }

    /** Lifts every brief suspension (also called when the agent starts, in case it stopped in between). */
    static void liftBriefSuspensions(Context c) {
        try {
            java.util.Set<String> held = Agent.getSet(c, "briefSuspend");
            held.removeAll(Agent.getSet(c, "heldSuspend")); // kept frozen on purpose ("looks broken")
            held.removeAll(Agent.getSet(c, "vpnFrozen")); // frozen while the filter is down
            if (!held.isEmpty()) {
                Agent.dpm(c).setPackagesSuspended(Agent.admin(c), held.toArray(new String[0]), false);
                Agent.putSet(c, "briefSuspend", new java.util.HashSet<>());
            }
        } catch (Exception ignored) {
        }
        unhideBrief(c);
    }

    /**
     * A real force-stop, the only way a device owner has: Android ends every process of an app the moment it is hidden
     * (on Android 14 an app may no longer end another app's processes any other way). Shown again at once, so it stays
     * on the phone. Never touches an app that is hidden on purpose (blocked).
     */
    static void forceStop(Context c, String pkg) {
        try {
            if (Agent.getSet(c, "hidden").contains(pkg)) return;
            android.app.admin.DevicePolicyManager dpm = Agent.dpm(c);
            if (!dpm.isDeviceOwnerApp(c.getPackageName()) || dpm.isApplicationHidden(Agent.admin(c), pkg)) return;
            java.util.Set<String> held = Agent.getSet(c, "briefHidden");
            held.add(pkg);
            Agent.putSet(c, "briefHidden", held);
            dpm.setApplicationHidden(Agent.admin(c), pkg, true);
        } catch (Exception ignored) {
        }
        unhideBrief(c);
    }

    /** Shows again every app hidden only for a force-stop (also when the agent starts, in case it stopped in between). */
    static void unhideBrief(Context c) {
        try {
            java.util.Set<String> held = Agent.getSet(c, "briefHidden");
            if (held.isEmpty()) return;
            java.util.Set<String> blocked = Agent.getSet(c, "hidden");
            for (String p : held) if (!blocked.contains(p)) Agent.dpm(c).setApplicationHidden(Agent.admin(c), p, false);
            Agent.putSet(c, "briefHidden", new java.util.HashSet<>());
        } catch (Exception ignored) {
        }
    }

    /** Is this app the one on the screen? (A content change can come from an app that is not in front.) */
    private final java.util.Map<String, java.util.ArrayDeque<Long>> brokenHits = new java.util.HashMap<>();
    private final java.util.Map<String, Long> quietUntil = new java.util.HashMap<>();

    /** True when a "looks broken" app came back 4 times within 20 s: for the next 5 minutes it gets no black cover or box. */
    private boolean reopensByItself(String pkg, long now) {
        Long until = quietUntil.get(pkg);
        if (until != null && now < until) return true;
        java.util.ArrayDeque<Long> hits = brokenHits.get(pkg);
        if (hits == null) brokenHits.put(pkg, hits = new java.util.ArrayDeque<>());
        // Several events of one opening come within a moment: count openings at least 1 s apart.
        if (!hits.isEmpty() && now - hits.peekLast() < 1000) return false;
        hits.addLast(now);
        while (!hits.isEmpty() && now - hits.peekFirst() > 20_000) hits.removeFirst();
        if (hits.size() < 4) return false;
        hits.clear();
        quietUntil.put(pkg, now + 5 * 60_000L);
        main.post(uncover);
        Agent.addEvent(this, "restriction", pkg + " keeps reopening by itself: for 5 minutes it is only sent home when it is on the screen (no black cover)");
        return true;
    }

    private String lastClickText = "";
    private static volatile String file;
    private static volatile long fileAt;
    private static final java.util.regex.Pattern APK = java.util.regex.Pattern.compile("([^\\n/,]{1,80}\\.(?:apk|apkm|apks|xapk))\\b", java.util.regex.Pattern.CASE_INSENSITIVE);

    /** The app file that was tapped in the last minute, by its name on the screen; null for none. */
    static String fileTapped() {
        return file != null && now0() - fileAt < 60_000 ? file : null;
    }
    private long lastClickAt, lastFrozenEvent, lastQuietNoteAt, lastRateNoteAt;

    private static long now0() {
        return System.currentTimeMillis();
    }

    /** Is Android's box the last screen that came up, and which of our pages takes its place (for = "": "this app")? */
    private boolean boxInFront;
    private String boxFor = "";
    private int boxTries;

    /**
     * A frozen app was tapped: LockGuard's page over Android's box, every time. Tapping again and again is somebody tapping, not an app that
     * keeps coming back by itself, so none of the rules against that count here (four quick taps used to leave Android's box for five minutes).
     */
    private void pageOverBox(String pkg) {
        boxInFront = true;
        boxFor = pkg == null ? "" : pkg;
        boxTries = 0;
        main.removeCallbacks(boxCheck);
        long now = now0();
        // Two events of the same box come within a moment: one page is enough, and the check below sees to it that it is there.
        if (now - lastNoteAt > 500) showPage(now);
        main.postDelayed(boxCheck, 600);
    }

    private void showPage(long now) {
        lastNoteAt = now;
        boolean shown = AppBlockedActivity.show(this, boxFor.isEmpty() ? null : boxFor);
        if (!shown) { // it did not open
            boxInFront = false;
            if (!boxFor.isEmpty()) {
                lastNoteAt = 0;
                showStopped(boxFor, now);
            }
        }
    }

    /** The page was started, but Android's box is still what is in front (a tap on the way, a slow phone): once more, and again, until it is gone. */
    private final Runnable boxCheck = new Runnable() {
        @Override
        public void run() {
            if (!boxInFront || boxTries >= 8) return;
            if (!inFront("com.android.settings") && !inFront("android")) return;
            boxTries++;
            showPage(now0());
            main.postDelayed(this, 700);
        }
    };

    private static volatile String opening;
    private static volatile long openingAt;

    /** LockGuard itself opens this app now (the page after an install, the store). Is it locked, the block page knows which one it is. */
    static void opening(String pkg) {
        opening = pkg;
        openingAt = now0();
    }

    /** Which frozen app Android's "not available" box is about: the app named in the box, or the icon tapped just before. */
    private String frozenAppIn(AccessibilityEvent event) {
        if (opening != null && now0() - openingAt < 3000 && Agent.getSet(this, "heldSuspend").contains(opening)) return opening;
        StringBuilder sb = new StringBuilder();
        for (CharSequence cs : event.getText()) sb.append(cs).append(' ');
        try {
            AccessibilityNodeInfo root = getRootInActiveWindow();
            if (root != null) collectText(root, sb, 0);
        } catch (Exception ignored) {
        }
        String text = sb.toString().replace(ManagedPhone.words(this), " "); // the parent's own words may name an app
        if (now0() - lastClickAt < 3000 && lastLockedTap != null) return lastLockedTap;
        // A press on a widget (Google's search bar) says which app it belongs to, not its name.
        if (now0() - lastClickAt < 3000 && lastClickPkg != null && Agent.getSet(this, "heldSuspend").contains(lastClickPkg)) return lastClickPkg;
        if (now0() - lastClickAt < 3000) text = text + " " + lastClickText;
        String best = null;
        int bestLen = 0;
        for (String p : Agent.getSet(this, "heldSuspend")) {
            try {
                for (String label : names(p)) if (label.length() > bestLen && text.contains(label)) { best = p; bestLen = label.length(); }
            } catch (Exception ignored) {
            }
        }
        return best;
    }

    /** Is Android's box about one of the apps LockGuard froze, and would LockGuard's own page show for every one of them? */
    private boolean lockedByUs(AccessibilityEvent event) {
        java.util.Set<String> held = Agent.getSet(this, "heldSuspend");
        if (held.isEmpty() || EmergencyUnlock.isActive(this) || SelfSetup.released) return false;
        if (event.getClassName() != null && event.getClassName().toString().contains("SuspendedAppActivity")) return true;
        // The other box also comes up for something else the parent locked: a switch in Settings, "Uninstall" on the home screen. So only when it
        // came from a notification, or from an ordinary app (a link in it).
        if (now0() - lastClickAt < 3000 && "com.android.systemui".equals(lastClickPkg)) return true;
        if (frontBefore == null || frontBefore.contains("settings") || frontBefore.contains("permissioncontroller") || frontBefore.contains("packageinstaller") || frontBefore.equals(getPackageName())) return false;
        android.content.pm.ResolveInfo home = getPackageManager().resolveActivity(new android.content.Intent(android.content.Intent.ACTION_MAIN).addCategory(android.content.Intent.CATEGORY_HOME), 0);
        if (home == null || home.activityInfo == null || !frontBefore.equals(home.activityInfo.packageName)) return true;
        // From the home screen, and nobody pressed anything: something tried to open a locked app by itself. Not "This setting is locked".
        if (now0() - lastClickAt >= 3000) return true;
        // From the home screen: a locked app's shortcut or widget, unless what was pressed there was "Uninstall" (that is locked too, but no app).
        return now0() - lastClickAt < 3000 && lastClickText != null && !lastClickText.toLowerCase(java.util.Locale.ROOT).matches("(?s).*\\b(uninstall|disable|remove|app info)\\b.*");
    }

    private long settingBoxAt;

    /** A page of Android's Settings, not the box over it. */
    private static boolean settingsPage(String cls) {
        return cls != null && cls.startsWith("com.android.settings") && !cls.contains("ActionDisabled") && !cls.endsWith("Dialog");
    }

    /**
     * Android's box about a closed setting: our page over it, which can say what Android can't (ClosedSettingActivity). Known by the words in it, which
     * are the ones LockGuard gave Android itself (ManagedPhone.words). False when it is something else.
     */
    private boolean settingBox(AccessibilityEvent event) {
        if (EmergencyUnlock.isActive(this) || SelfSetup.released) return false;
        StringBuilder sb = new StringBuilder();
        for (CharSequence cs : event.getText()) sb.append(cs).append(' ');
        String ours = ManagedPhone.words(this);
        if (sb.indexOf(ours) < 0) {
            try {
                AccessibilityNodeInfo root = getRootInActiveWindow();
                if (root != null) collectText(root, sb, 0);
            } catch (Exception ignored) {
            }
            if (sb.indexOf(ours) < 0) return false;
        }
        long now = now0();
        if (now - ClosedSettingActivity.leftAt < 1500 || now - settingBoxAt < 700) return true; // being put away, or our page is on its way
        settingBoxAt = now;
        // Which page: this window's own name, else the one Android says came up last. The box can be there before the page itself was noticed,
        // so what LockGuard noted last (maybe another page) counts only when neither of the two is a page.
        String cls = String.valueOf(event.getClassName()), screen = null, title = null;
        if (settingsPage(cls)) {
            screen = cls;
            title = event.getText().isEmpty() ? null : String.valueOf(event.getText().get(0));
        } else {
            String last = Protection.lastScreen(this, "com.android.settings");
            if (settingsPage(last)) screen = last;
        }
        if ((screen == null || screen.endsWith("SubSettings")) && title == null && "com.android.settings".equals(PartBlocker.currentScreenPkg)) {
            if (screen == null) screen = PartBlocker.currentScreen;
            title = PartBlocker.currentTitle;
        }
        com.familymdm.agent.sitepolicy.ClosedSettings.What w = com.familymdm.agent.sitepolicy.ClosedSettings.of(now - lastClickAt < 3000 ? lastClickText : null, screen, title);
        Agent.addEvent(this, "restriction", "Tried to open a closed setting: " + w.name);
        ClosedSettingActivity.show(this, w.key);
        return true;
    }

    /** The app that was in front before Android's box, and the one the last press was in. */
    private String frontBefore, lastClickPkg;

    private static void collectText(AccessibilityNodeInfo n, StringBuilder sb, int depth) {
        if (n == null || depth > 8) return;
        if (n.getText() != null) sb.append(n.getText()).append(' ');
        for (int i = 0; i < n.getChildCount(); i++) collectText(n.getChild(i), sb, depth + 1);
    }

    /** Google on the car's screen (Android Auto's voice) is not on the phone's: closing it would silence the car. On the phone itself it is still closed. */
    private boolean onCarScreen(String owner, String pkg) {
        return Protection.closedOnly(this, owner) && InCar.now(this) && !inFront(pkg) && !panelOpen();
    }

    String frontApp() {
        return frontPkg();
    }

    boolean inFront(String pkg) {
        return pkg.equals(frontPkg());
    }

    /** The app whose window is in front; "" while that is not known. */
    private String frontPkg() {
        try {
            AccessibilityNodeInfo root = getRootInActiveWindow();
            return root == null || root.getPackageName() == null ? "" : root.getPackageName().toString();
        } catch (Exception e) {
            return "";
        }
    }

    private final Runnable uncover = () -> {
        try {
            if (cover != null) ((android.view.WindowManager) getSystemService(WINDOW_SERVICE)).removeView(cover);
        } catch (Exception ignored) {
        }
        cover = null;
    };

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        CharSequence pkgCs = event.getPackageName();
        CharSequence clsCs = event.getClassName();
        if (pkgCs == null) return;
        // The agent switching on a permission in Settings by itself (PermissionGrant): only that, nothing is closed meanwhile.
        if (PermissionGrant.busy()) {
            PermissionGrant.onScreen(this, pkgCs.toString());
            return;
        }
        if (SiteApps.adding()) SiteApps.onScreen(this); // Android's "Add to home screen?"
        if (SelfRights.busy()) return; // LockGuard is working in Settings for itself: nothing is closed meanwhile
        // While the parent controls the phone from the dashboard, nothing is closed or covered: they may open anything (Settings too).
        if (RemoteControl.active()) return;
        String pkg = pkgCs.toString();
        if (BrowserSites.isBrowser(pkg)) {
            FamilyDns.warm(this, null);
            PageLook.glance(this, pkg);
        }
        if (com.familymdm.agent.sitepolicy.GboardBlock.isGboard(pkg) && gboardSearchOpen(event)) return;
        if (com.familymdm.agent.sitepolicy.StoreGuard.STORE.equals(pkg) && storeBlocked(event)) return;
        if (feedDragged(pkg)) return;
        if (HOME_APP.equals(pkg) && event.getEventType() == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && clsCs != null) watchMediaPage(clsCs.toString());
        // The icon just tapped (the home screen says which): Samsung's "Action not allowed" box may not name the app.
        // A protected page of Settings: closed on the tap that opens it, or on its title, before it can be read. Reading it took up to a second,
        // and quick taps got as far as its last button (A16, 2026-12-28).
        if ("com.android.settings".equals(pkg) && (event.getEventType() == AccessibilityEvent.TYPE_VIEW_CLICKED || event.getEventType() == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED)
                && PartBlocker.closesByTitle(this, event)) return;
        if (("com.android.settings".equals(pkg) || pkg.contains("settings.intelligence"))
                && (event.getEventType() == AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED || event.getEventType() == AccessibilityEvent.TYPE_VIEW_TEXT_CHANGED)
                && !EmergencyUnlock.isActive(this) && !SelfSetup.released && Agent.isOwner(this)) {
            checkSettingsSearch(pkg);
        }
        if (event.getEventType() == AccessibilityEvent.TYPE_VIEW_CLICKED) {
            StringBuilder cl = new StringBuilder();
            for (CharSequence cs : event.getText()) cl.append(cs).append(' ');
            if (event.getContentDescription() != null) cl.append(event.getContentDescription());
            lastClickText = cl.toString();
            java.util.regex.Matcher apk = lastClickText.toLowerCase(java.util.Locale.ROOT).contains(".apk") || lastClickText.toLowerCase(java.util.Locale.ROOT).contains(".xapk") ? APK.matcher(lastClickText) : null;
            if (apk != null && apk.find()) {
                file = apk.group(1).trim();
                fileAt = now0();
            }
            lastClickPkg = pkg;
            lastClickAt = System.currentTimeMillis();
            String locked = lockedIcon(event, pkg);
            lastLockedTap = locked;
            if (locked == null && saysGemini() && isHome(pkg) && GeminiPass.needed(this)) openGemini(true);
            if (locked != null) {
                coveredAt = lastClickAt;
                coverNow(pageColor(locked), locked);
                main.removeCallbacks(uncover);
                main.postDelayed(uncover, 900); // it was something else after all: the block page lifts it otherwise
            }
            return; // clicks are only noted, nothing else listens to them
        }
        if ("com.android.settings".equals(pkg) && (event.getEventType() == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED
                || event.getEventType() == AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED)) {
            guardOwnAccessibilityPage();
            if (event.getEventType() == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && SettingsPages.closes(this, event)) return;
        }
        // A frozen app was tapped. Android never started it and shows its own box instead: the stock one
        // ("App isn't available", android/SuspendedAppActivity) or Samsung's ("Action not allowed ... contact your IT
        // administrator", com.android.settings/ActionDisabledByAdminDialog). The parent's choice decides what stays:
        // "let them ask" swaps it for LockGuard's screen with Ask; otherwise Android's box stays and it can't be opened.
        if (event.getEventType() == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && clsCs != null
                && (("android".equals(pkg) && clsCs.toString().contains("SuspendedAppActivity"))
                    || ("com.android.settings".equals(pkg) && (clsCs.toString().contains("ActionDisabledByAdmin")
                        // Samsung's box can report itself as nothing but a dialog (started by another app, A16): then Android knows which screen it is on.
                        || clsCs.toString().endsWith("AlertDialog") && Protection.lastScreen(this, pkg).contains("ActionDisabledByAdmin"))))) {
            if (geminiBox()) return;
            String frozen = frozenAppIn(event);
            if (frozen != null) {
                long t = System.currentTimeMillis();
                if (now0() - lastFrozenEvent > 3000) Agent.addEvent(this, "restriction", "Tried to open " + frozen + " (frozen: it never started)" + pressed());
                lastFrozenEvent = now0();
                // Frozen, so it can never open; LockGuard's page takes the place of Android's box, every time.
                pageOverBox(frozen);
                return;
            }
            // Opened without a tap on its icon (a link, a notification), and the box does not say which app it is: LockGuard's page for "this app".
            if (!lockedByUs(event)) {
                settingBox(event);
                return;
            }
            boolean byItself = lastClickAt == 0 || now0() - lastClickAt > 3000;
            if (now0() - lastFrozenEvent > 3000) Agent.addEvent(this, "restriction", byItself
                    ? "Something tried to open a locked app by itself while " + frontBefore + " was open (the assistant is " + AssistKey.owner(this) + "): stopped, nothing shown"
                    : "Tried to open a locked app (frozen: it never started)" + pressed());
            lastFrozenEvent = now0();
            if (byItself) { // nobody opened anything: away with Android's box, and the person stays where they were
                quietLooks = quietBacks = 0;
                main.removeCallbacks(quietBox);
                main.postDelayed(quietBox, 100);
                return;
            }
            pageOverBox(null);
            return;
        }
        // The same box as part of a page of Settings (the VPN page): no screen of its own.
        if ("com.android.settings".equals(pkg) && event.getEventType() == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && settingBox(event)) return;
        if (event.getEventType() == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && !Protection.isOverlayPackage(pkg)) {
            frontBefore = pkg;
            boxInFront = false; // another screen came in its place
        }
        if (event.getEventType() == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
            PermissionGrant.kick(this); // waiting switches start once the phone is unlocked
            SiteApps.kick(this); // a website from the dashboard that still needs its icon
            FgLog.front(this, pkg); // screen time keeps counting even without usage access
            if (!Protection.isOverlayPackage(pkg)) AppOrigin.front(this, pkg);
        }
        long now = System.currentTimeMillis();
        // Tap to block: parts of apps (covered or closed), on every screen change and scroll.
        int type = event.getEventType();
        // "Looks broken" apps (and Settings, when kept closed): handled FIRST, before any other work, so as little of the
        // app as possible is seen. The screen is blacked out at once, the phone goes home behind the black, then the
        // "keeps stopping" box shows. Taps never reach the app, and the app is then closed for real (closeApp).
        // Every screen follows the rule of the app it really belongs to. Gemini's screens are windows of the Google app, but
        // blocking Google must not take Gemini with it (and blocking only Gemini must not take Google): each is blocked only when
        // it is blocked itself, and the blocked page names the right one.
        if (type == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && clsCs != null) {
            String eo = Protection.embeddedOwner(pkg, clsCs.toString());
            if (Protection.GOOGLE.equals(pkg)) {
                if (eo != null || Protection.googleScreen(this, clsCs.toString())) embeddedOwner = eo; // a pop-up changes nothing: it is on the same screen
                if (eo != null) geminiNamed = true;
            } else if (!Protection.isOverlayPackage(pkg)) { // keyboard, status bar: the same screen is still in front
                if (embeddedOwner != null && GeminiPass.on() && inFront(Protection.GOOGLE)) {
                    main.removeCallbacks(popUpGone);
                    main.postDelayed(popUpGone, 300);
                } else embeddedOwner = null;
            }
        }
        // The Gemini app hands over to a Google screen that draws nothing at first (a hand-over step): for a few seconds after the
        // Gemini app opens, Google's windows are Gemini's, even before the real Gemini screen reports its name.
        if (type == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && Protection.GEMINI.equals(pkg)) lastGeminiAppAt = now;
        if (Protection.GOOGLE.equals(pkg)) googleDiag = type + ":" + clsCs;
        // The Gemini icon was just tapped: the Google screens that open next are Gemini's, unless one says by its name that it is Google's own
        // (its search, opened from Gemini or from the recent apps in that moment, stayed open).
        final boolean unnamed = type != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED || clsCs == null || !Protection.GOOGLE.equals(pkg)
                || !Protection.googleScreen(this, clsCs.toString()) || clsCs.toString().toLowerCase().contains("assistant");
        final boolean geminiTapped = now - lastClickAt < 3000 && lastClickText != null && lastClickText.toLowerCase().contains("gemini");
        final String owner = Protection.GOOGLE.equals(pkg)
                ? (embeddedOwner != null ? embeddedOwner : unnamed && (now - lastGeminiAppAt < 4000 || geminiTapped || (GeminiPass.on() && now - geminiTapAt < 8000)) ? Protection.GEMINI : pkg)
                : pkg;
        // Off, unless switched on over a cable for a look: adb shell setprop log.tag.LGEVT DEBUG
        if (type == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && android.util.Log.isLoggable("LGEVT", android.util.Log.DEBUG)) {
            android.util.Log.d("LGEVT", pkg + " / " + clsCs + " | front " + frontPkg() + " | counts as " + owner + (GeminiPass.on() ? " | Google awake for Gemini" : ""));
        }
        if (type == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && GeminiPass.on() && !Protection.isOverlayPackage(pkg)) {
            // The first window that comes when Gemini was asked for may be its pop-up, which is not a screen with a name on every phone: Gemini's for as long as it is up.
            if (Protection.GOOGLE.equals(pkg) && embeddedOwner == null && Protection.GEMINI.equals(owner) && !geminiNamed && clsCs != null
                    && !Protection.googleScreen(this, clsCs.toString()) && inFront(Protection.GOOGLE)) embeddedOwner = Protection.GEMINI;
            geminiWindow(pkg, owner, clsCs);
        }
        if ((type == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED || type == AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED
                || (type == AccessibilityEvent.TYPE_VIEW_SCROLLED && Protection.GOOGLE.equals(pkg)))
                && !pkg.equals(getPackageName()) && Protection.crashes(this, owner) && !EmergencyUnlock.isActive(this)
                && (type == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED || inFront(pkg) || feedShowing(pkg, event)) && !onCarScreen(owner, pkg)) {
            // The first Google window of a Gemini launch calls itself just "FrameLayout" (no Gemini name): wait a moment for the
            // real screen name before deciding, when Gemini is allowed. Google's own screens name themselves at once and are
            // blocked straight away.
            if (Protection.GOOGLE.equals(pkg) && Protection.GOOGLE.equals(owner) && embeddedOwner == null
                    && !Protection.crashes(this, Protection.GEMINI) && clsCs != null && !Protection.googleScreen(this, clsCs.toString())) { // it could still be Gemini
                if (GeminiPass.on() && inFront(pkg) && Protection.googleScreenIsGemini(this)) { // it is, and Android already says so: no black sheet over it
                    embeddedOwner = Protection.GEMINI;
                    return;
                }
                if (!googleHold) {
                    googleHold = true;
                    coverNow(); // not even a first glimpse of the feed while we check which screen this is
                    holdGoogle(0);
                }
                return;
            }
            blockNow(pkg, owner, now);
            return;
        }
        // A browser that does not take the filter's certificate: our page instead of its puzzling error on every site.
        if (type == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && !EmergencyUnlock.isActive(this) && !Protection.paused(this) && BrowserCheck.useless(this, pkg)) {
            AppBlockedActivity.browser(this, pkg);
            return;
        }
        // Shabbos mode: only calls and the chosen apps; anything else goes straight back to the home screen.
        if (type == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && !pkg.equals(getPackageName()) && QuietMode.active(this) && !QuietMode.allowed(this, owner)) {
            if (now - lastHomeAt > 400) {
                lastHomeAt = now;
                performGlobalAction(GLOBAL_ACTION_HOME);
            }
            QuietMode.tell(this);
            return;
        }
        if (type == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED || type == AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED || type == AccessibilityEvent.TYPE_VIEW_SCROLLED) PartBlocker.onScreen(this, pkg);
        // Daily time per site in Chrome and other browsers (their address bar).
        if (!EmergencyUnlock.isActive(this) && (type == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED || type == AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED)) BrowserSites.look(this, pkg, type == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED);
        if (type == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) BatteryAllow.onWindow(this, pkg);

        if (event.getEventType() == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
            if (clsCs == null) return;
            String component = pkg + "/" + clsCs;
            AppBlocklist.recordSeen(this, component);
            String title = event.getText() != null && !event.getText().isEmpty() && event.getText().get(0) != null ? event.getText().get(0).toString() : "";
            PartBlocker.noteScreen(pkg, clsCs.toString(), title);
            ScreenFinder.note(this, pkg, title); // so the dashboard can find this screen by its name
            boolean off = EmergencyUnlock.isActive(this); // "all restrictions off": nothing is closed, searches are still noted
            boolean byTitle = !off && !title.isEmpty() && PartBlocker.blockedTitles(this).contains(pkg + "|" + title);
            if (!off && (byTitle || (AppBlocklist.list(this).contains(component) && !AppBlocklist.isPaused(this, component)))) {
                stepOut(pkg);
                Agent.addEvent(this, "restriction", "Blocked screen opened (" + (byTitle ? title : component) + ") -- backed out instantly");
                if (now - lastNoteAt > 3000) {
                    lastNoteAt = now;
                    new Handler(Looper.getMainLooper()).post(() ->
                            Say.it(getApplicationContext(), "This screen is not allowed on this phone.", false));
                }
                return;
            }
            if (!off && Protection.chatAi(this, pkg) && com.familymdm.agent.sitepolicy.ChatAi.screen(pkg, clsCs.toString())) {
                stepOut(pkg);
                PartBlocker.sayNoAi(this);
                Agent.addEvent(this, "restriction", "Closed the AI page of " + pkg);
                return;
            }
            if (!off && InAppRules.whatsAppBlocks(pkg, clsCs.toString(), Protection.waStatus(this), Protection.waChannels(this))) {
                stepOut(pkg);
                if (now - lastNoteAt > 60000) {
                    lastNoteAt = now;
                    Agent.addEvent(this, "restriction", "Closed WhatsApp " + (clsCs.toString().toLowerCase().contains("newsletter") ? "Channels" : "Status"));
                    new Handler(Looper.getMainLooper()).post(() ->
                            Say.it(getApplicationContext(), "This part of WhatsApp is turned off on this phone.", false));
                }
                return;
            }
            lastPkg = pkg;
            lastWindowAt = now;
            if (!off) checkInApp(pkg, clsCs.toString(), now);
            if (Monitor.on(this)) Monitor.scan(this, owner, getRootInActiveWindow());
            Monitor.trackSearch(this, pkg, getRootInActiveWindow(), true);
            Monitor.watchBadSearch(this, pkg, getRootInActiveWindow());
            Monitor.trackVideo(this, pkg, getRootInActiveWindow());
        } else if (event.getEventType() == AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED) {
            if (now - lastSearchLook > 1000) {
                lastSearchLook = now;
                Monitor.trackSearch(this, pkg, getRootInActiveWindow(), false);
                Monitor.watchBadSearch(this, pkg, getRootInActiveWindow());
                Monitor.trackVideo(this, pkg, getRootInActiveWindow());
            }
            if (Monitor.on(this)) {
                Monitor.scan(this, owner, getRootInActiveWindow());
                Monitor.scanSearch(this, pkg, getRootInActiveWindow());
            }
            // A web page often appears a moment after the screen opens: look again for a few
            // seconds after each new screen, at most every half second.
            if (pkg.equals(lastPkg) && now - lastWindowAt < 4000 && now - lastCheckAt > 500 && !EmergencyUnlock.isActive(this)) checkInApp(pkg, null, now);
        }
    }

    private boolean googleHold;

    /**
     * Google's first window of a Gemini launch has no useful name in the accessibility event, but Android's own record of which
     * screen came to the front (usage events) does. Look at it up to 4 times, 220 ms apart; only if Gemini's screen never shows up
     * is Google blocked.
     */
    private void holdGoogle(int attempt) {
        main.postDelayed(() -> {
            if (embeddedOwner != null || !inFront(Protection.GOOGLE) || !Protection.crashes(this, Protection.GOOGLE) || EmergencyUnlock.isActive(this)) {
                googleHold = false;
                if (System.currentTimeMillis() - coveredAt > 1500) main.post(uncover); // a block is under way: its page lifts the sheet
                return;
            }
            if (Protection.googleScreenIsGemini(this)) {
                embeddedOwner = Protection.GEMINI;
                googleHold = false;
                if (System.currentTimeMillis() - coveredAt > 1500) main.post(uncover); // a block is under way: its page lifts the sheet
                return;
            }
            if (attempt < 3) {
                holdGoogle(attempt + 1);
                return;
            }
            googleHold = false;
            blockNow(Protection.GOOGLE, Protection.GOOGLE, System.currentTimeMillis());
        }, 220);
    }

    private long lastStoreBack;

    /** The Play Store shows an install or purchase button that the parent blocked. */
    private boolean storeBlocked(AccessibilityEvent event) {
        String mode = Agent.prefs(this).getString("storeControl", "open");
        if ("open".equals(mode) || EmergencyUnlock.isActive(this)) return false;
        if (event.getEventType() != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && event.getEventType() != AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED) return false;
        long now = System.currentTimeMillis();
        if (now - lastStoreBack < 1500) return true;
        try {
            AccessibilityNodeInfo root = getRootInActiveWindow();
            if (root == null) return false;
            String hit = findStoreButton(root, 0, mode);
            if (hit != null) {
                lastStoreBack = now;
                performGlobalAction(GLOBAL_ACTION_BACK);
                Agent.addEvent(this, "restriction", "Blocked " + hit + " in the Play Store");
                new Handler(android.os.Looper.getMainLooper()).post(() ->
                        Say.it(getApplicationContext(), hit.contains("paid") ? "Paid apps are not allowed on this phone." : "Installing apps is not allowed on this phone.", false));
                return true;
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    private static String findStoreButton(AccessibilityNodeInfo n, int depth, String mode) {
        if (n == null || depth > 15) return null;
        if (n.isClickable() && n.getText() != null) {
            String v = com.familymdm.agent.sitepolicy.StoreGuard.verdict(n.getText().toString(), mode);
            if (v != null) return v;
        }
        for (int i = 0; i < n.getChildCount() && i < 30; i++) {
            String v = findStoreButton(n.getChild(i), depth + 1, mode);
            if (v != null) return v;
        }
        return null;
    }

    private long lastGboardBack;

    /** Gboard's search or GIF panel is open: press BACK to close it. */
    private boolean gboardSearchOpen(AccessibilityEvent event) {
        if (!Agent.prefs(this).getBoolean("blockGboardSearch", false) || EmergencyUnlock.isActive(this)) return false;
        if (event.getEventType() != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && event.getEventType() != AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED) return false;
        long now = System.currentTimeMillis();
        if (now - lastGboardBack < 1200) return true;
        try {
            if (event.getClassName() != null && com.familymdm.agent.sitepolicy.GboardBlock.isMediaPanel(event.getClassName().toString())) {
                lastGboardBack = now;
                performGlobalAction(GLOBAL_ACTION_BACK);
                return true;
            }
            AccessibilityNodeInfo root = getRootInActiveWindow();
            if (root != null && hasGboardSearchMarker(root, 0)) {
                lastGboardBack = now;
                performGlobalAction(GLOBAL_ACTION_BACK);
                return true;
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    private static boolean hasGboardSearchMarker(AccessibilityNodeInfo n, int depth) {
        if (n == null || depth > 20) return false;
        if (com.familymdm.agent.sitepolicy.GboardBlock.isSearchMarker(n.getViewIdResourceName())) return true;
        for (int i = 0; i < n.getChildCount() && i < 40; i++) if (hasGboardSearchMarker(n.getChild(i), depth + 1)) return true;
        return false;
    }

    private long lastSearchBlockAt;

    /** The Settings search bar has text that would open a dangerous page (accessibility, developer, factory reset...): go home. */
    private void checkSettingsSearch(String pkg) {
        long now = System.currentTimeMillis();
        if (now - lastSearchBlockAt < 2000) return;
        try {
            AccessibilityNodeInfo root = getRootInActiveWindow();
            if (root == null) return;
            String text = searchBarText(root, 0);
            if (text == null || text.length() < 3) return;
            boolean hotspot = com.familymdm.agent.sitepolicy.ClosedSettings.of("hotspot", null, null) != com.familymdm.agent.sitepolicy.ClosedSettings.OTHER;
            if (com.familymdm.agent.sitepolicy.SettingsKeywords.dangerous(text, hotspot)) {
                lastSearchBlockAt = now;
                outOf(pkg);
                Agent.addEvent(this, "restriction", "Searched Settings for a dangerous keyword");
            }
        } catch (Exception ignored) {
        }
    }

    private static String searchBarText(AccessibilityNodeInfo n, int depth) {
        if (n == null || depth > 12) return null;
        if (n.isEditable() && n.getText() != null && n.getText().length() > 0) return n.getText().toString();
        for (int i = 0; i < n.getChildCount(); i++) {
            String t = searchBarText(n.getChild(i), depth + 1);
            if (t != null) return t;
        }
        return null;
    }

    /**
     * Google Discover (the panel left of the home screen) is drawn by the Google app inside the home screen's own window. While
     * it is being dragged open the home screen is still the front window, so the usual "is this app in front" test says no. A
     * visible node of the Google app does say yes.
     */
    private boolean feedShowing(String pkg, AccessibilityEvent event) {
        if (!Protection.GOOGLE.equals(pkg)) return false;
        try {
            AccessibilityNodeInfo n = event.getSource();
            return n != null && n.isVisibleToUser();
        } catch (Exception e) {
            return false;
        }
    }

    private volatile long dragLookUntil;
    private long coveredAt; // when a block last put the black sheet up
    private volatile boolean dragSeen, dragLooking;
    private volatile long dragSeenAt;
    /** The part of the home screen that slides aside; kept, because finding it means searching the whole screen. */
    private volatile AccessibilityNodeInfo homePart;
    private Handler dragWatch; // its own thread: this service's main one is busy with every screen change
    /** The home screen reports a change at most every 0.1 s, too slow for a quick flick: after each report its place is looked at every frame for a moment. */
    private final Runnable dragLook = new Runnable() {
        @Override
        public void run() {
            if (System.currentTimeMillis() > dragLookUntil || lookForDrag()) {
                dragLooking = false;
                return;
            }
            dragWatch.postDelayed(this, 12);
        }
    };

    /**
     * Google Discover, the panel left of the home screen, caught while it is still being dragged in. Its window belongs to the home screen and
     * Android does not list it for accessibility, and the Google app reports nothing until the finger is lifted, so its pictures could be
     * looked at for as long as the finger stayed down. But the home screen itself slides aside by exactly as far as the panel has come in, and
     * it reports changes all the while: with Google blocked, a home screen pushed to the right means the panel is coming.
     * (Measured on Samsung's home screen. A Pixel's slides the same way, by its own code; not seen on one yet. On others the panel is still
     * caught when the finger is lifted.)
     */
    private static String homePartId(CharSequence pkg) {
        if (pkg == null) return null;
        return HOME_APP.contentEquals(pkg) ? HOME_APP + ":id/home_screen" : PIXEL_HOME.contentEquals(pkg) ? PIXEL_HOME + ":id/workspace" : null;
    }

    private boolean feedDragged(String pkg) {
        if (homePartId(pkg) == null) return false;
        if (!Protection.crashes(this, Protection.GOOGLE) || EmergencyUnlock.isActive(this)) return false;
        // Its switch on the home screen is off: there is no panel to swipe to, so no swipe may ever be taken for one. (Swiping up for the
        // apps with a slanting thumb blacked out the screen.) Switched on again some other way, Google's own report still sends them home.
        if (Agent.prefs(this).getBoolean("mediaPageOff", false)) return false;
        dragLookUntil = System.currentTimeMillis() + 600;
        if (dragWatch == null) {
            android.os.HandlerThread th = new android.os.HandlerThread("feed-watch", android.os.Process.THREAD_PRIORITY_DISPLAY);
            th.start();
            dragWatch = new Handler(th.getLooper());
        }
        if (!dragLooking) {
            dragLooking = true;
            dragWatch.post(dragLook);
        }
        return false;
    }

    private boolean lookForDrag() {
        boolean dragged = false;
        try {
            AccessibilityNodeInfo home = homePart;
            if (home == null || !home.refresh()) { // refresh: where it is now, not where it was at its last report
                homePart = home = null;
                AccessibilityNodeInfo root = getRootInActiveWindow();
                java.util.List<AccessibilityNodeInfo> found = root == null || homePartId(root.getPackageName()) == null ? null : root.findAccessibilityNodeInfosByViewId(homePartId(root.getPackageName()));
                if (found != null && !found.isEmpty()) homePart = home = found.get(0);
            }
            if (home != null) {
                android.graphics.Rect r = new android.graphics.Rect();
                home.getBoundsInScreen(r);
                android.graphics.Point all = new android.graphics.Point();
                ((android.view.WindowManager) getSystemService(WINDOW_SERVICE)).getDefaultDisplay().getRealSize(all);
                dragged = pushedAside(r.left, r.top, r.right, r.bottom, all.x, all.y, Ui.dp(this, 16));
            }
        } catch (Exception ignored) {
            homePart = null;
        }
        if (!dragged) {
            dragSeen = false;
            return false;
        }
        long seen = System.currentTimeMillis();
        if (!dragSeen || seen - dragSeenAt > 2500) { // once per swipe (a next swipe can start before a look found the home screen back in its place)
            dragSeen = true;
            dragSeenAt = seen;
            main.postAtFrontOfQueue(() -> {
                googleDiag = "dragged in from the home screen";
                blockNow(Protection.GOOGLE, Protection.GOOGLE, System.currentTimeMillis());
            });
        }
        return true;
    }

    /** The home screen moved to the right and still full height. (While it is being edited, or behind the app list, it is smaller on every side.) */
    static boolean pushedAside(int left, int top, int right, int bottom, int screenRight, int screenBottom, int slack) {
        return left > slack && top <= 0 && right >= screenRight && bottom >= screenBottom;
    }

    /** A closed app was opened: black cover, home, close it, then the block page / Android's box for the app the screen belongs to. */
    private void blockNow(String pkg, String owner, long now) {
        blockNow(pkg, owner, now, false);
    }

    /** fromIconTap: a frozen app's icon was tapped (it never started, nothing of it to hide): no black cover, our page as fast as Home allows. */
    private boolean bouncing;
    private long bounceNotedAt;

    /**
     * A swipe to Google Discover: straight back to the home screen, like LockGuard's own accessibility page in Settings. No page and no box: nobody
     * opened an app. The black sheet is up until the home screen is really back in its place. (Tapping the Google icon still shows the block page.)
     */
    private void bounceFeed(long now) {
        coveredAt = now;
        coverNow();
        if (bouncing) return;
        bouncing = true;
        if (now - bounceNotedAt > 10_000) {
            bounceNotedAt = now;
            Agent.addEvent(this, "restriction", "Swiped to Google Discover: sent back to the home screen");
        }
        main.post(new Runnable() {
            int tries, closed;

            @Override
            public void run() {
                long n = System.currentTimeMillis();
                closed = panelOpen() ? 0 : closed + 1;
                if (closed >= 2 || ++tries > 10) { // twice in a row: not just between two frames
                    bouncing = false;
                    main.removeCallbacks(uncover);
                    main.postDelayed(uncover, 120);
                    // It could be swiped to, so its switch is on: off with it (behind the same black sheet).
                    if (closed >= 2) {
                        Agent.prefs(BlockAccessibilityService.this).edit().remove("mediaPageOff").apply();
                        mediaPageOff(false);
                    }
                    return;
                }
                coveredAt = n;
                coverNow();
                if (closed == 0 && n - lastHomeAt > 800) { // two quick presses would open Samsung's recent apps
                    lastHomeAt = n;
                    performGlobalAction(GLOBAL_ACTION_HOME);
                }
                main.postDelayed(this, 120);
            }
        });
    }

    /** One of Google's own screens was just closed while it was awake for Gemini. What that screen still reports is not the Discover page: our page is on its way. */
    private long googleShutAt;

    private void blockNow(String pkg, String owner, long now, boolean fromIconTap) {
        if (!fromIconTap && Protection.GOOGLE.equals(pkg) && now - googleShutAt < 1500) return;
        // Google frozen, and not from its icon: only its feed panel can be what is on the screen. When it is only closed, its own screens open too.
        if (!fromIconTap && Protection.GOOGLE.equals(pkg) && Protection.GOOGLE.equals(owner)
                && (Agent.getSet(getApplicationContext(), "heldSuspend").contains(pkg) || Protection.closedOnly(this, pkg) && !inFront(pkg) && panelOpen())) {
            bounceFeed(now);
            return;
        }
        // Our page was just started for this (it takes a moment to come up), or is on the screen: more events from the same
        // screen (the Google feed sends several) must not cover it again or press Home again, which threw the page away and
        // left only a black blink.
        if (now - lastNoteAt <= 60_000 && (now - lastNoteAt < 1200 || inFront(getPackageName()))) {
            if (now - lastRateNoteAt > 10_000) {
                lastRateNoteAt = now;
                Agent.addEvent(this, "restriction", "Block screen for " + pkg + " is already showing, left as it is");
            }
            return;
        }
        // An app that keeps coming back by itself (Samsung's Software update while it downloads, for one) must not keep the
        // screen black: after a few returns in a row it is only sent home, quietly, when it is really on the screen.
        // Not the Google app: its feed (the panel left of the home screen) comes back every time it is swiped to, and that
        // must show our page every time, never just be sent home with nothing.
        if (!Protection.GOOGLE.equals(pkg) && reopensByItself(pkg, now)) {
            if (now - lastQuietNoteAt > 20_000) {
                lastQuietNoteAt = now;
                Agent.addEvent(this, "restriction", "Nothing shown for " + pkg + ": it came back several times in a row, so it is only sent home for a few minutes");
            }
            if (inFront(pkg) && now - lastHomeAt > 1500) {
                lastHomeAt = now;
                performGlobalAction(GLOBAL_ACTION_HOME);
            }
            return;
        }
        boolean musicBefore = musicPlaying();
        // A frozen app never started, so there is nothing of it to hide: no black screen, straight to our page. The Google app is
        // the exception, its feed panel really draws pictures.
        if (!fromIconTap && (Protection.GOOGLE.equals(pkg) || !Agent.getSet(getApplicationContext(), "heldSuspend").contains(pkg))) {
            coveredAt = now;
            coverNow(pageColor(owner));
        }
        boolean homed = false;
        // An icon tap on a frozen app: Android's box is in front and nothing of the app ever ran, so our page just goes straight over it
        // (no Home first: that put the plain home screen on show for half a second). OK/Back on the page go Home themselves.
        if (!fromIconTap && now - lastHomeAt > 400) {
            lastHomeAt = now;
            performGlobalAction(GLOBAL_ACTION_HOME);
            closeApp(pkg, musicBefore);
            homed = true;
        }
        if (homed) {
            // Home first, our page after it. Both are sent to Android at once and can arrive in either order; when Home came last it
            // sent the page away the instant it started and Android threw it out ("recent-task-trimmed", seen on the A16 in the log:
            // the page was destroyed 49 ms after it started), so only a blink was seen. The black cover hides this short wait.
            final String o = owner;
            main.postDelayed(() -> showStopped(o, System.currentTimeMillis()), fromIconTap ? 120 : 300);
        } else {
            showStopped(owner, now);
        }
    }

    /** Looks like Android's own "keeps stopping" box, then goes away by itself. */
    private int panelTries;

    /**
     * Is the Discover panel (still) in, wholly or partly? Partly: the home screen is pushed aside. Wholly: the home screen's app is in front but its
     * home part is not on the screen any more, so it can't be found.
     */
    private boolean panelOpen() {
        try {
            AccessibilityNodeInfo root = getRootInActiveWindow();
            if (root == null || root.getPackageName() == null) return false;
            if (Protection.GOOGLE.contentEquals(root.getPackageName())) return true;
            String part = homePartId(root.getPackageName());
            if (part == null) return false;
            java.util.List<AccessibilityNodeInfo> found = root.findAccessibilityNodeInfosByViewId(part);
            if (found == null || found.isEmpty()) return HOME_APP.contentEquals(root.getPackageName()) && byId(root, "apps_screen") == null; // the list of all apps hides the home screen too
            AccessibilityNodeInfo home = found.get(0);
            if (!home.refresh() || !home.isVisibleToUser()) return HOME_APP.contentEquals(root.getPackageName());
            android.graphics.Rect r = new android.graphics.Rect();
            home.getBoundsInScreen(r);
            return r.left > Ui.dp(this, 4);
        } catch (Exception e) {
            return false;
        }
    }

    private void showStopped(String pkg, long now) {
        // The page or box used to come up once in a while with the feed still standing behind it: pressing Home while the finger is down does not
        // always close the panel. The black sheet stays and Home is pressed again until the home screen is back in its place.
        if (Protection.GOOGLE.equals(pkg) && panelOpen() && panelTries < 14) {
            panelTries++;
            coveredAt = System.currentTimeMillis();
            coverNow();
            // Not twice in a row: Samsung takes two quick Home presses for the recent apps.
            if (coveredAt - lastHomeAt > 800) {
                lastHomeAt = coveredAt;
                performGlobalAction(GLOBAL_ACTION_HOME);
            }
            main.postDelayed(() -> showStopped(pkg, System.currentTimeMillis()), 220);
            return;
        }
        panelTries = 0;
        if (now - lastNoteAt <= 3000) {
            if (now - lastRateNoteAt > 10_000) {
                lastRateNoteAt = now;
                Agent.addEvent(this, "restriction", "Block screen for " + pkg + " not shown again: one was shown less than 3 seconds ago");
            }
            return;
        }
        lastNoteAt = now;
        // LockGuard's page; the "keeps stopping" box below only when Android would not open it.
        if (AppBlockedActivity.show(this, pkg)) {
            Agent.addEvent(this, "restriction", "Opened a closed app (" + pkg + ") -- sent home, blocked screen shown" + (Protection.GOOGLE.equals(pkg) ? " [screen: " + googleDiag + "]" : ""));
            return;
        }
        String label = pkg;
        try {
            label = String.valueOf(getPackageManager().getApplicationLabel(getPackageManager().getApplicationInfo(pkg, 0)));
        } catch (Exception ignored) {
        }
        final String text = label + " keeps stopping";
        Agent.addEvent(this, "restriction", "Opened a closed app (" + pkg + ") -- sent home with a \"keeps stopping\" box");
        new Handler(Looper.getMainLooper()).post(() -> {
            try {
                android.app.AlertDialog d = new android.app.AlertDialog.Builder(new android.view.ContextThemeWrapper(this, android.R.style.Theme_DeviceDefault_Dialog_Alert))
                        .setTitle(text).setPositiveButton("Close app", null).create();
                d.getWindow().setType(android.view.WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY);
                d.show();
                new Handler(Looper.getMainLooper()).postDelayed(() -> {
                    try {
                        d.dismiss();
                    } catch (Exception ignored) {
                    }
                }, 8000);
            } catch (Exception e) {
                Say.it(getApplicationContext(), text, true);
            }
        });
    }

    private void checkInApp(String pkg, String cls, long now) {
        String mode = Protection.inAppMode(this);
        if ("off".equals(mode)) return;
        lastCheckAt = now;
        boolean webView = false;
        if ("all".equals(mode) && !InAppRules.NEVER.contains(pkg) && !Protection.inAppExceptions(this).contains(pkg)) {
            webView = hasWebView(getRootInActiveWindow());
        }
        if (!InAppRules.blocks(mode, pkg, cls, webView, Protection.inAppExceptions(this))) return;
        performGlobalAction(GLOBAL_ACTION_BACK);
        lastWindowAt = 0; // handled; don't look again for this screen
        if (now - lastNoteAt > 60000) { // at most one log line and message a minute
            lastNoteAt = now;
            Agent.addEvent(this, "restriction", "Closed a web page inside an app (" + pkg + ")");
            new Handler(Looper.getMainLooper()).post(() ->
                    Say.it(getApplicationContext(), "Web pages inside apps are turned off on this phone.", false));
        }
    }

    /** Does this screen contain a web page? Looks at up to 400 parts of it, by kind only. */
    private static boolean hasWebView(AccessibilityNodeInfo root) {
        if (root == null) return false;
        ArrayDeque<AccessibilityNodeInfo> q = new ArrayDeque<>();
        q.add(root);
        int seen = 0;
        while (!q.isEmpty() && seen++ < 400) {
            AccessibilityNodeInfo n = q.poll();
            CharSequence c = n.getClassName();
            if (c != null && "android.webkit.WebView".contentEquals(c)) return true;
            for (int i = 0; i < n.getChildCount(); i++) {
                AccessibilityNodeInfo ch = n.getChild(i);
                if (ch != null) q.add(ch);
            }
        }
        return false;
    }

    @Override
    public void onInterrupt() {
    }
}
