package com.familymdm.agent;

import android.app.Activity;
import android.content.Context;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.graphics.drawable.Drawable;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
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

    /** One row: the app's icon, its name, a line under it and (when known) a progress bar. */
    static LinearLayout appRow(Context c, Drawable icon, String title, String sub, float progress, View.OnClickListener l) {
        LinearLayout row = new LinearLayout(c);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        int pad = Ui.dp(c, 14);
        row.setPadding(pad, pad, Ui.dp(c, 16), pad);
        android.graphics.drawable.GradientDrawable bg = new android.graphics.drawable.GradientDrawable();
        bg.setColor(Ui.th(c).surface);
        bg.setCornerRadius(Ui.dp(c, Ui.th(c).radius));
        if (Ui.th(c).light) bg.setStroke(1, Ui.th(c).outline);
        row.setBackground(bg);
        ImageView iv = new ImageView(c);
        if (icon != null) iv.setImageDrawable(icon);
        else {
            iv.setImageResource(R.drawable.ic_apps_tile);
            iv.setColorFilter(Ui.color(c, R.color.m3_on_surface_variant));
        }
        row.addView(iv, new LinearLayout.LayoutParams(Ui.dp(c, 44), Ui.dp(c, 44)));
        LinearLayout words = new LinearLayout(c);
        words.setOrientation(LinearLayout.VERTICAL);
        TextView t = Ui.body(c, title, false);
        t.setTextSize(16);
        t.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        words.addView(t);
        if (sub != null) {
            TextView s = Ui.body(c, sub, true);
            s.setTextSize(13);
            words.addView(s);
        }
        if (progress >= 0f) {
            ProgressBar bar = new ProgressBar(c, null, android.R.attr.progressBarStyleHorizontal);
            bar.setMax(100);
            bar.setIndeterminate(progress == 0f);
            bar.setProgress((int) (progress * 100));
            bar.setProgressTintList(android.content.res.ColorStateList.valueOf(Ui.color(c, R.color.m3_primary)));
            LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, Ui.dp(c, 6));
            blp.topMargin = Ui.dp(c, 8);
            words.addView(bar, blp);
        }
        LinearLayout.LayoutParams wl = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        wl.leftMargin = Ui.dp(c, 14);
        row.addView(words, wl);
        if (l != null) {
            row.setClickable(true);
            row.setOnClickListener(l);
        }
        return row;
    }

    /**
     * Fills box with "Updating now" rows (hidden when nothing is installing). While the Play Store is open for a while and has 5
     * minutes or less left, each row offers "Ask for more time to finish <app>" (a Play Store request for just that app).
     */
    static void fill(Activity a, LinearLayout box) {
        box.removeAllViews();
        List<Running> now = running(a);
        // Home also lists LockGuard's own updates; the Apps screen already shows them in its update list.
        if (!(a instanceof UserActivity)) {
            for (UpdateQueue.Item q : UpdateQueue.active()) {
                float f = q.fraction();
                now.add(new Running(q.pkg, q.label, UpdateRows.icon(a, q.pkg), f < 0 ? 0f : f, a.getPackageName()));
            }
        }
        if (now.isEmpty()) {
            box.setVisibility(View.GONE);
            return;
        }
        box.setVisibility(View.VISIBLE);
        Ui.add(box, Ui.sectionLabel(a, "Updating now"), 0);
        boolean online = !Agent.standalone(a) && Agent.prefs(a).getString("token", null) != null;
        int left = StoreAccess.open(a) ? StoreAccess.minutesLeft(a) : -1;
        for (Running r : now) {
            int pct = Math.round(r.progress * 100);
            String sub = pct > 0 ? pct + "%" : "Starting…";
            if (StoreAccess.PKG.equals(r.installer) && left >= 0) sub += " · Play Store open " + left + " more min";
            Ui.add(box, appRow(a, r.icon, r.label, sub, r.progress, null), 8);
            if (online && StoreAccess.PKG.equals(r.installer) && left >= 0 && left <= 5) {
                final Running run = r;
                Ui.add(box, Ui.button(a, "Ask for more time to finish " + r.label, Ui.TONAL, v -> {
                    Agent.addAppRequest(a, "store", run.pkg, run.label, 15);
                    AgentService.requestSync();
                    Say.it(a, "Asked for 15 more minutes for " + run.label + ".", true);
                }), 8);
            }
        }
    }
}
