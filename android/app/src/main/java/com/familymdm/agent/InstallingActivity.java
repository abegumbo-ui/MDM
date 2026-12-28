package com.familymdm.agent;

import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.graphics.drawable.Drawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.widget.ImageView;
import android.widget.TextView;

import org.json.JSONObject;

/**
 * LockGuard installing an app somebody opened: the app's icon, how far it is, and at the end "Open". Only for files that may go in (the phone needs no
 * yes for them, the parent said yes, or a code was typed), so nothing outside LockGuard can start it (not exported). The work goes on when the page
 * is closed; then a short message says how it ended, as before.
 */
public class InstallingActivity extends Screen {
    private static final int COPYING = 0, INSTALLING = 1, DONE = 2, FAILED = 3;

    /** The one install this page is about. Kept outside the page: it goes on when the page is closed or drawn again. */
    private static final class Job {
        volatile int phase = COPYING, session = -1;
        volatile float part;
        volatile String label = "", pkg = "", problem = "";
        volatile boolean update;
        volatile Drawable icon;
    }

    private static volatile Job job;
    private static volatile boolean open;

    private final Handler main = new Handler(Looper.getMainLooper());
    private int drawn = -1;
    private boolean drawnNamed;
    private Ui.Bar bar;
    private TextView line;

    /** An app file somebody opened or picked. */
    static void file(Context c, Uri uri, String fromPkg) {
        Intent i = new Intent(c, InstallingActivity.class).putExtra("file", uri).putExtra("from", fromPkg).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NO_ANIMATION);
        if ("content".equals(uri.getScheme())) i.setClipData(ClipData.newRawUri("", uri)); // the right to read it goes along
        c.startActivity(i);
    }

    /** A file LockGuard was keeping, now allowed. */
    static void held(Context c, String id) {
        c.startActivity(new Intent(c, InstallingActivity.class).putExtra("held", id).addFlags(Intent.FLAG_ACTIVITY_NO_ANIMATION));
    }

    /** Android's answer. True: this page shows it, nobody else has to. */
    static boolean answered(int session, boolean ok, int status, String message) {
        Job j = job;
        if (j == null || session < 0 || j.session != session) return false;
        if (!ok) j.problem = why(status, message);
        j.phase = ok ? DONE : FAILED;
        return open;
    }

    private static String why(int status, String message) {
        String m = message == null ? "" : message;
        if (m.contains("DOWNGRADE")) return "A newer version is on the phone already.";
        if (status == android.content.pm.PackageInstaller.STATUS_FAILURE_CONFLICT || m.contains("UPDATE_INCOMPATIBLE")) return "Another version of this app, made by someone else, is on the phone already.";
        if (status == android.content.pm.PackageInstaller.STATUS_FAILURE_STORAGE) return "There isn’t enough space on the phone.";
        if (status == android.content.pm.PackageInstaller.STATUS_FAILURE_INCOMPATIBLE || m.contains("MISSING_SPLIT")) return "This file doesn’t fit this phone.";
        return "Android didn’t accept this app" + (m.isEmpty() ? "." : ": " + m);
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (b == null || job == null) begin(getIntent());
        draw();
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        begin(i);
        draw();
    }

    @Override
    protected void onStart() {
        super.onStart();
        open = true;
        main.post(tick);
    }

    @Override
    protected void onStop() {
        super.onStop();
        open = false;
        main.removeCallbacks(tick);
    }

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            draw();
            main.postDelayed(this, 100);
        }
    };

    private void begin(Intent i) {
        final Uri uri = i.getParcelableExtra("file");
        final String from = i.getStringExtra("from"), held = i.getStringExtra("held");
        final Context c = getApplicationContext();
        final Job j = job = new Job();
        drawn = -1;
        new Thread(() -> {
            try {
                // Copied into LockGuard's own storage first (the first half of the bar), then handed to Android (the second half).
                float start = uri == null ? 0f : 0.5f;
                JSONObject o = uri == null ? HeldInstalls.find(c, held) : HeldInstalls.hold(c, uri, from, (done, total) -> j.part = total > 0 ? 0.5f * done / total : 0f);
                if (o == null) throw new Exception("That app file is no longer on the phone.");
                j.icon = HeldInstalls.icon(c, o);
                j.update = o.optBoolean("update");
                j.pkg = o.optString("pkg");
                j.label = o.optString("label");
                HeldInstalls.install(c, o.optString("id"), id -> j.session = id, (done, total) -> {
                    j.part = total > 0 ? start + (1f - start) * done / total : start;
                    if (total > 0 && done >= total && j.phase == COPYING) j.phase = INSTALLING;
                });
                if (j.phase == COPYING) j.phase = INSTALLING;
            } catch (Exception e) {
                j.problem = e.getMessage() == null ? "The file could not be read." : e.getMessage();
                j.phase = FAILED;
            }
        }, "installing").start();
    }

    private void draw() {
        final Job j = job;
        if (j == null || isFinishing()) return;
        int phase = j.phase;
        boolean named = !j.label.isEmpty(), going = phase == COPYING || phase == INSTALLING;
        if (drawn >= 0 && named == drawnNamed && (drawn == phase || going && drawn < DONE)) { // the same page, only further along
            drawn = phase;
            if (going) further(j, phase);
            return;
        }
        drawn = phase;
        drawnNamed = named;
        Stage s = Stage.plain(this);
        if (j.icon != null) {
            ImageView icon = new ImageView(this);
            icon.setImageDrawable(j.icon);
            s.picture(icon, 88);
        } else s.icon(phase == FAILED ? R.drawable.ic_warn : R.drawable.ic_shield_line);
        String name = named ? j.label : "the app";
        if (going) {
            s.title((j.update ? "Updating " : "Installing ") + name);
            line = s.text("");
            bar = new Ui.Bar(this, 8, s.ink, s.soft(0.22f));
            s.middle(bar, 26);
            further(j, phase);
            s.quiet("Hide", v -> finish());
        } else if (phase == DONE) {
            s.title(name + (j.update ? " is updated" : " is installed"));
            final Intent start = getPackageManager().getLaunchIntentForPackage(j.pkg);
            if (start != null) {
                s.main("Open", v -> {
                    try {
                        startActivity(start);
                    } catch (Exception ignored) {
                    }
                    finish();
                });
                s.quiet("Done", v -> finish());
            } else s.main("Done", v -> finish());
        } else {
            s.title(named ? name + " wasn’t installed" : "That didn’t work");
            s.text(j.problem);
            s.main("OK", v -> finish());
        }
        s.show();
    }

    private void further(Job j, int phase) {
        String now = phase == INSTALLING ? "Almost done" : j.part <= 0 ? "Getting ready" : Math.round(j.part * 100) + "%";
        if (!now.contentEquals(line.getText())) line.setText(now);
        bar.set(phase == INSTALLING ? -1f : j.part, true);
    }
}