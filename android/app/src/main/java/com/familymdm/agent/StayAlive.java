package com.familymdm.agent;

import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.os.Build;
import android.os.PowerManager;
import android.view.accessibility.AccessibilityNodeInfo;

import com.familymdm.agent.sitepolicy.MakerPages;

import java.util.ArrayList;
import java.util.List;

/**
 * Xiaomi, Oppo, Vivo, OnePlus, Huawei and Asus have a list of their own of the apps that may start by themselves; an app that is not on it can be
 * stopped in the background, a filter too. LockGuard opens that list once and switches itself on. Nothing at all happens on other phones.
 */
final class StayAlive {
    private StayAlive() {}

    private static final String DONE = "makerListDone", TRIES = "makerListTries", AT = "makerListAt";
    private static volatile boolean running;

    /** This maker's page, when it is on this phone and may be opened by others; else null. */
    static Intent page(Context c) {
        for (String[] p : MakerPages.of(Build.MANUFACTURER)) {
            Intent i = new Intent().setClassName(p[0], p[1]);
            ActivityInfo a = i.resolveActivityInfo(c.getPackageManager(), 0);
            if (a != null && a.exported && a.isEnabled()) return i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        }
        return null;
    }

    /** Called with every policy apply: three tries at most, a day apart, and only from the home screen, never over an app in use. */
    static void run(Context c) {
        if (running || Agent.prefs(c).getBoolean(DONE, false) || Agent.prefs(c).getInt(TRIES, 0) >= 3) return;
        if (System.currentTimeMillis() - Agent.prefs(c).getLong(AT, 0) < 24 * 3600_000L) return;
        BlockAccessibilityService s = BlockAccessibilityService.instance;
        if (s == null || EmergencyUnlock.isActive(c) || RemoteControl.active() || PermissionGrant.busy()) return;
        final Intent page = page(c);
        if (page == null || !free(c) || !s.atHome()) return;
        running = true;
        Agent.prefs(c).edit().putLong(AT, System.currentTimeMillis()).putInt(TRIES, Agent.prefs(c).getInt(TRIES, 0) + 1).apply();
        final Context app = c.getApplicationContext();
        new Thread(() -> {
            boolean on = false;
            try {
                app.startActivity(page);
                on = press(app, page.getComponent().getPackageName());
            } catch (Exception ignored) {
                // this phone does not let it be opened
            } finally {
                BlockAccessibilityService now = BlockAccessibilityService.instance;
                if (now != null && now.inFront(page.getComponent().getPackageName())) now.performGlobalAction(android.accessibilityservice.AccessibilityService.GLOBAL_ACTION_HOME);
                running = false;
            }
            if (on) Agent.prefs(app).edit().putBoolean(DONE, true).apply();
            Agent.addEvent(app, "app", on ? "LockGuard is on this phone's list of apps that may start by themselves"
                    : "LockGuard could not put itself on this phone's autostart list. Open LockGuard > Settings with the parent code to do it by hand");
        }, "stay-alive").start();
    }

    private static boolean free(Context c) {
        try {
            return c.getSystemService(PowerManager.class).isInteractive() && !c.getSystemService(KeyguardManager.class).isKeyguardLocked();
        } catch (Exception e) {
            return false;
        }
    }

    /** Looks for LockGuard's own row, scrolling down, and switches it on. Only ever the one switch in that row. */
    private static boolean press(Context c, String pkg) throws InterruptedException {
        String name = String.valueOf(c.getApplicationInfo().loadLabel(c.getPackageManager()));
        long until = System.currentTimeMillis() + 20_000;
        Thread.sleep(1200);
        while (System.currentTimeMillis() < until) {
            BlockAccessibilityService s = BlockAccessibilityService.instance;
            AccessibilityNodeInfo root = s == null ? null : s.getRootInActiveWindow();
            if (root == null || root.getPackageName() == null || !pkg.contentEquals(root.getPackageName())) {
                Thread.sleep(500);
                continue;
            }
            AccessibilityNodeInfo sw = ownSwitch(root, name);
            if (sw != null) {
                if (sw.isChecked()) return true;
                AccessibilityNodeInfo t = sw;
                while (t != null && !t.isClickable()) t = t.getParent();
                if (t == null || !t.performAction(AccessibilityNodeInfo.ACTION_CLICK)) return false;
                Thread.sleep(900);
                sw.refresh();
                return sw.isChecked(); // a question that came up over it is the parent's to answer
            }
            AccessibilityNodeInfo list = scrollable(root, 0);
            if (list == null || !list.performAction(AccessibilityNodeInfo.ACTION_SCROLL_FORWARD)) return false;
            Thread.sleep(500);
        }
        return false;
    }

    private static AccessibilityNodeInfo ownSwitch(AccessibilityNodeInfo root, String name) {
        List<AccessibilityNodeInfo> found = root.findAccessibilityNodeInfosByText(name);
        if (found == null) return null;
        for (AccessibilityNodeInfo n : found) {
            if (n.getText() == null || !name.contentEquals(n.getText())) continue;
            AccessibilityNodeInfo row = n.getParent();
            for (int up = 0; row != null && up < 5; up++, row = row.getParent()) {
                List<AccessibilityNodeInfo> sw = new ArrayList<>();
                switches(row, sw, 0);
                if (sw.size() == 1) return sw.get(0);
                if (sw.size() > 1) break; // more than its own row: another app's switch must never be pressed
            }
        }
        return null;
    }

    private static void switches(AccessibilityNodeInfo n, List<AccessibilityNodeInfo> out, int depth) {
        if (n == null || depth > 12) return;
        if (n.isCheckable()) out.add(n);
        for (int i = 0; i < n.getChildCount(); i++) switches(n.getChild(i), out, depth + 1);
    }

    private static AccessibilityNodeInfo scrollable(AccessibilityNodeInfo n, int depth) {
        if (n == null || depth > 25) return null;
        if (n.isScrollable()) return n;
        for (int i = 0; i < n.getChildCount(); i++) {
            AccessibilityNodeInfo s = scrollable(n.getChild(i), depth + 1);
            if (s != null) return s;
        }
        return null;
    }
}