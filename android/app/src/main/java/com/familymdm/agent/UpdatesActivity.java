package com.familymdm.agent;

import android.animation.ObjectAnimator;
import android.animation.ValueAnimator;
import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Updates: LockGuard itself, and under it, on its own, the apps that have a newer version (AppUpdates). The list is there at once and stays while
 * it is being looked at again; every app is updated in its own row, in the background, also after leaving the page.
 */
public class UpdatesActivity extends Screen implements Ui.SubPage {
    private Ui.Col installing, apps;
    private Ui.Head head;
    private TextView note;
    private Ui.Spin spin;
    private ImageView again;
    private ObjectAnimator turning;
    /** The rows on the page by app, so a change moves or adds a row and never draws the others again. */
    private final Map<String, View> rows = new HashMap<>();
    private final Runnable draw = this::draw;
    private final android.os.Handler tick = new android.os.Handler(android.os.Looper.getMainLooper());
    private final Runnable watch = new Runnable() {
        @Override
        public void run() {
            UpdateWatch.fill(UpdatesActivity.this, installing);
            paintNote(); // "a minute ago" goes on counting
            tick.postDelayed(this, 2000);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (savedInstanceState == null) AppUpdates.opened();
        Page page = new Page(this).back().title("Updates");
        again = page.action(R.drawable.ic_refresh, "Look again", v -> look(true));
        page.put(SelfUpdate.row(this), 0);
        installing = new Ui.Col(this);
        page.put(installing, 0);
        head = Ui.section(this, "App updates", "Update all", v -> {
            if (UpdateQueue.busy()) UpdateQueue.cancelAll();
            else updateAll();
        });
        apps = new Ui.Col(this);
        if (UserActivity.menuOn(this, "updates")) {
            page.put(head, 18);
            LinearLayout line = new LinearLayout(this);
            line.setGravity(android.view.Gravity.CENTER_VERTICAL);
            spin = new Ui.Spin(this, Ui.th(this).muted);
            LinearLayout.LayoutParams sl = new LinearLayout.LayoutParams(Ui.dp(this, 15), Ui.dp(this, 15));
            sl.rightMargin = Ui.dp(this, 8);
            line.addView(spin, sl);
            note = Ui.note(this, "");
            line.addView(note, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            page.put(line, 0);
            page.put(apps, 8);
        }
        page.nav(Ui.NAV_APPS).show();
        draw();
    }

    @Override
    protected void onResume() {
        super.onResume();
        AppUpdates.show(draw);
        UpdateQueue.listen(draw);
        SelfUpdate.showing(this, UpdatesActivity.class);
        tick.post(watch);
        draw();
        look(false);
    }

    @Override
    protected void onPause() {
        super.onPause();
        SelfUpdate.showing(this, null);
        AppUpdates.hide(draw);
        UpdateQueue.unlisten(draw);
        tick.removeCallbacks(watch);
    }

    @Override
    public void finish() {
        super.finish();
        Page.closing(this);
    }

    private void look(boolean now) {
        SelfUpdate.check(this, now);
        if (UserActivity.menuOn(this, "updates") && !takenCareOf()) AppUpdates.check(this, now);
    }

    /** The parent updates the apps, and does not want them shown here. */
    private boolean takenCareOf() {
        return "off".equals(AppUpdatePolicy.userMode(this)) && !AppUpdatePolicy.showOthers(this);
    }

    /** Puts the list and the lines above it as they are now, without touching a row that is right already. */
    private void draw() {
        if (note == null) return;
        List<AppUpdates.App> list = takenCareOf() ? new java.util.ArrayList<>() : AppUpdates.list(this);
        int waiting = 0;
        for (int i = 0; i < list.size(); i++) {
            AppUpdates.App a = list.get(i);
            if (a.mine && !AppUpdates.finished(a.pkg)) waiting++;
            View row = rows.get(a.pkg);
            boolean fresh = row == null;
            if (fresh) {
                row = UpdateRows.row(this, a, actions);
                rows.put(a.pkg, row);
            } else UpdateRows.refresh(row);
            if (apps.indexOfChild(row) != i) {
                if (row.getParent() != null) apps.removeView(row);
                apps.addView(row, i, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
                if (fresh && apps.isLaidOut()) {
                    row.setAlpha(0f);
                    row.animate().alpha(1f).setDuration(220).start();
                }
            }
        }
        while (apps.getChildCount() > list.size()) {
            View gone = apps.getChildAt(apps.getChildCount() - 1);
            rows.values().remove(gone);
            apps.removeView(gone);
        }
        boolean busy = UpdateQueue.busy();
        head.title.setText(waiting == 0 ? "App updates" : waiting == 1 ? "1 app update" : waiting + " app updates");
        head.action.setText(busy ? "Stop all" : "Update all");
        head.action.setVisibility(busy || waiting > 1 ? View.VISIBLE : View.GONE);
        paintNote();
        turn(AppUpdates.checking());
    }

    private void paintNote() {
        if (note == null) return;
        boolean checking = AppUpdates.checking(), none = apps.getChildCount() == 0;
        long at = AppUpdates.checkedAt(this);
        String checked = at == 0 ? "" : "Checked " + AskLog.when(at) + ".";
        spin.setVisibility(checking ? View.VISIBLE : View.GONE);
        note.setTextColor(!checking && AppUpdates.problem() != null ? Ui.th(this).warn : Ui.th(this).muted);
        note.setText(takenCareOf() ? "Your parent takes care of app updates on this phone."
                : checking ? (none ? "Looking for updates…" : "Looking for more…")
                : AppUpdates.problem() != null ? "Google Play could not be reached. " + (none ? "Try again in a moment." : "This is the list from " + AskLog.when(at) + ".")
                : none && at > 0 ? "Every app is up to date. " + checked : checked);
    }

    /** The arrow at the top goes round while Google Play is being asked. */
    private void turn(boolean on) {
        if (on == (turning != null)) return;
        if (on) {
            turning = ObjectAnimator.ofFloat(again, "rotation", again.getRotation() % 360, again.getRotation() % 360 + 360);
            turning.setDuration(900);
            turning.setRepeatCount(ValueAnimator.INFINITE);
            turning.setInterpolator(new android.view.animation.LinearInterpolator());
            turning.start();
        } else {
            turning.cancel();
            turning = null;
            again.animate().rotation(360).setDuration(200).withEndAction(() -> again.setRotation(0)).start();
        }
    }

    private final UpdateRows.Actions actions = new UpdateRows.Actions() {
        @Override
        public void update(String pkg, String label) {
            UpdateQueue.add(UpdatesActivity.this, pkg, label);
        }

        @Override
        public void cancel(String pkg) {
            UpdateQueue.cancel(pkg);
        }

        @Override
        public void ask(String pkg, String label) {
            askFor(pkg, label);
        }
    };

    /** Every app in the list that is theirs to update; the queue runs them two at a time. */
    private void updateAll() {
        for (AppUpdates.App a : AppUpdates.list(this)) {
            UpdateQueue.Item it = UpdateQueue.get(a.pkg);
            if (a.mine && !AppUpdates.finished(a.pkg) && (it == null || it.state == UpdateQueue.State.FAILED)) UpdateQueue.add(this, a.pkg, a.label);
        }
    }

    /** An app they may not update themselves: Abe updates it if that's safe and allowed, otherwise the parent gets a request. */
    private void askFor(String pkg, String label) {
        if (AppUpdatePolicy.abeMayApprove(this, pkg)) {
            Agent.addEvent(this, "updates", "Abe approved updating " + label + " (the same app, a newer version)");
            UpdateQueue.add(this, pkg, label);
            Say.it(this, "Abe approved it: the same app, just newer. Updating now.", true);
            return;
        }
        Ui.alertDialog(this).setTitle("Ask to update " + label + "?")
                .setMessage("Your parent decides on updates for this app. They see your request on their dashboard, and you get a notification with the answer.")
                .setPositiveButton("Ask", (d, w) -> {
                    Agent.addUpdateRequest(this, pkg, label);
                    Agent.prefs(this).edit().putLong("askedUpdate." + pkg, System.currentTimeMillis()).apply();
                    AgentService.requestSync();
                    Say.it(this, "Sent. You get a notification with the answer.", true);
                    draw();
                })
                .setNegativeButton("Not now", null)
                .show();
    }
}
