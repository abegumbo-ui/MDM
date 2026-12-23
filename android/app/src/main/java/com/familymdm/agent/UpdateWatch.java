package com.familymdm.agent;

import android.app.Activity;
import android.content.Context;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.graphics.drawable.Drawable;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;

/**
 * Which app is being installed or updated right now (by the Play Store, by LockGuard's own updater, by anyone), from Android's
 * install sessions: its name, its real icon and how far along it is. Shown on Home and on the Apps screen, with "Ask for more time
 * to finish <app>" when the Play Store is about to close. Also keeps a timed Play Store open a little longer so an update that is
 * running when the time runs out can finish (StoreAccess.expireIfDue).
 */
final class UpdateWatch {
    private UpdateWatch() {}

    static final class Running {
        final String pkg;
        final String label;
        final Drawable icon;
        final float progress;
        final String installer;

        Running(String pkg, String label, Drawable icon, float progress, String installer) {
            this.pkg = pkg;
            this.label = label;
            this.icon = icon;
            this.progress = progress;
            this.installer = installer;
        }
    }

    /** Install sessions that are running now (not abandoned, not yet finished). */
    static List<Running> running(Context c) {
        List<Running> out = new ArrayList<>();
        try {
            PackageManager pm = c.getPackageManager();
            for (PackageInstaller.SessionInfo s : pm.getPackageInstaller().getAllSessions()) {
                String pkg = s.getAppPackageName();
                if (pkg == null || pkg.equals(c.getPackageName())) continue;
                if (!s.isActive() && s.getProgress() <= 0f) continue;
                // Android's own system updates (the "mainline" modules) are staged: they sit at part-way until the phone restarts,
                // sometimes for days. That is not an app updating, so it is not shown. Any other session that has not moved
                // for 30 minutes is stuck or finished, and is not shown either.
                if (android.os.Build.VERSION.SDK_INT >= 29 && s.isStaged()) continue;
                if (android.os.Build.VERSION.SDK_INT >= 33 && s.getUpdatedMillis() > 0 && System.currentTimeMillis() - s.getUpdatedMillis() > 30 * 60_000L) continue;
                // LockGuard's own updates are shown from UpdateQueue (with download progress), not here.
                if (c.getPackageName().equals(s.getInstallerPackageName())) continue;
                String label = s.getAppLabel() != null ? s.getAppLabel().toString() : null;
                Drawable icon = null;
                try {
                    icon = pm.getApplicationIcon(pkg);
                    if (label == null) label = pm.getApplicationLabel(pm.getApplicationInfo(pkg, PackageManager.MATCH_UNINSTALLED_PACKAGES)).toString();
                } catch (Exception ignored) {
                }
                if (icon == null && s.getAppIcon() != null) icon = new android.graphics.drawable.BitmapDrawable(c.getResources(), s.getAppIcon());
                out.add(new Running(pkg, label == null ? pkg : label, icon, Math.max(0f, Math.min(1f, s.getProgress())), s.getInstallerPackageName()));
            }
        } catch (Exception ignored) {
        }
        return out;
    }

    /** Is the Play Store installing or updating something right now? */
    static Running playStoreBusy(Context c) {
        for (Running r : running(c)) if (StoreAccess.PKG.equals(r.installer)) return r;
        return null;
    }

    /** The app's real icon, or null. */
    static Drawable iconOf(Context c, String pkg) {
        try {
            return c.getPackageManager().getApplicationIcon(pkg);
        } catch (Exception e) {
            return null;
        }
    }

    /**
     * Fills box with "Installing now" (nothing when nothing is). Called every 2 seconds while a page is open: the rows are only drawn again when
     * another app starts or one is done, otherwise the bars just move on. While the Play Store is open for a while and has 5 minutes or less
     * left, each row offers "Ask for more time to finish <app>" (a Play Store request for just that app).
     */
    static void fill(Activity a, LinearLayout box) {
        if (box == null) return;
        List<Running> now = running(a);
        // The Updates page shows LockGuard's own updates in its list; the other pages show them here.
        if (!(a instanceof UpdatesActivity)) {
            for (UpdateQueue.Item q : UpdateQueue.active()) now.add(new Running(q.pkg, q.label, UpdateRows.icon(a, q.pkg), Math.max(0f, q.fraction()), a.getPackageName()));
        }
        boolean online = !Agent.standalone(a) && Agent.prefs(a).getString("token", null) != null;
        int left = StoreAccess.open(a) ? StoreAccess.minutesLeft(a) : -1;
        StringBuilder key = new StringBuilder();
        for (Running r : now) key.append(r.pkg).append(online && StoreAccess.PKG.equals(r.installer) && left >= 0 && left <= 5 ? "+" : " ");
        if (!key.toString().equals(box.getTag())) {
            box.setTag(key.toString());
            box.removeAllViews();
            if (!now.isEmpty()) Ui.put(box, Ui.section(a, "Installing now"), 14);
            for (Running r : now) {
                Ui.Row row = Ui.item(a, Ui.appIcon(a, r.icon, false), r.label, " ", null, null);
                Ui.Bar bar = new Ui.Bar(a, 5, Ui.th(a).data, Ui.th(a).surfaceHigh);
                LinearLayout words = (LinearLayout) row.getChildAt(1);
                LinearLayout.LayoutParams bl = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                bl.topMargin = Ui.dp(a, 8);
                words.addView(bar, bl);
                row.setTag(r.pkg);
                Ui.put(box, row, 0);
                if (online && StoreAccess.PKG.equals(r.installer) && left >= 0 && left <= 5) {
                    final Running run = r;
                    Ui.put(box, Ui.button(a, "Ask for more time to finish " + r.label, Ui.TONAL, v -> {
                        Agent.addAppRequest(a, "store", run.pkg, run.label, 15);
                        AgentService.requestSync();
                        Say.it(a, "Asked for 15 more minutes for " + run.label + ".", true);
                    }), 6);
                }
            }
        }
        for (Running r : now) {
            View row = box.findViewWithTag(r.pkg);
            if (row == null) continue;
            LinearLayout words = (LinearLayout) ((LinearLayout) row).getChildAt(1);
            int pct = Math.round(r.progress * 100);
            ((TextView) words.getChildAt(1)).setText((pct > 0 ? pct + "%" : "Starting…")
                    + (StoreAccess.PKG.equals(r.installer) && left >= 0 ? ", the Play Store closes in " + Ui.span(left) : ""));
            ((Ui.Bar) words.getChildAt(2)).set(r.progress > 0f ? r.progress : -1f, true);
        }
    }
}
