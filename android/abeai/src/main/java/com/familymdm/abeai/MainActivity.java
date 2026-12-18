package com.familymdm.abeai;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.provider.OpenableColumns;
import android.database.Cursor;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.StatFs;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.Locale;

/** Pick a size, download it once, try it. LockGuard's Abe uses whichever model is here. */
public class MainActivity extends Activity {
    private static final int BG = 0xFF0F172A, CARD = 0xFF1E293B, TEXT = 0xFFF1F5F9, MUTED = 0xFF94A3B8, ACCENT = 0xFF7C3AED;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private LinearLayout root;
    private TextView status;
    private ProgressBar bar;
    private static final int EXPORT = 1, IMPORT = 2;
    private Models.Model exporting;
    private volatile boolean copying;
    private final Runnable tick = new Runnable() {
        @Override public void run() { refreshProgress(); ui.postDelayed(this, 1000); }
    };

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        // Once a model is here this app is Abe: straight into the dashboard (the "AI model" button comes back here).
        if (Models.active(this) != null && !getIntent().getBooleanExtra("manage", false)) {
            startActivity(new Intent(this, DashActivity.class));
            finish();
            return;
        }
        build();
    }

    @Override
    protected void onResume() {
        super.onResume();
        SelfUpdate.check(this, s -> ui.post(() -> { if (status != null) status.setText(s); }));
        String err = DownloadDoneReceiver.finish(this);
        build();
        if (err != null) status.setText("The last download didn't finish: " + err + ". Tap the size again to retry.");
        ui.post(tick);
    }

    @Override
    protected void onPause() {
        super.onPause();
        ui.removeCallbacks(tick);
    }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private TextView text(String s, int sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setLineSpacing(0, 1.15f);
        return t;
    }

    private GradientDrawable round(int color, int radius) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(dp(radius));
        return g;
    }

    private Button button(String label, boolean primary, View.OnClickListener l) {
        Button x = new Button(this);
        x.setText(label);
        x.setAllCaps(false);
        x.setTextColor(primary ? Color.WHITE : TEXT);
        x.setBackground(round(primary ? ACCENT : 0xFF334155, 12));
        x.setOnClickListener(l);
        return x;
    }

    private void build() {
        ScrollView sv = new ScrollView(this);
        sv.setBackgroundColor(BG);
        sv.setFillViewport(true);
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(20), dp(28), dp(20), dp(28));
        sv.addView(root);

        root.addView(text("Abe AI", 28, TEXT, true));
        TextView sub = text("Makes Abe, LockGuard's assistant, understand anything you type. It runs on this phone only: no account, no API key, nothing you type is sent anywhere.", 15, MUTED, false);
        sub.setPadding(0, dp(6), 0, dp(14));
        root.addView(sub);

        Models.Model active = Models.active(this), rec = Models.recommended(this);
        double ram = Models.ramGb(this);
        long free = new StatFs(Models.dir(this).getPath()).getAvailableBytes();
        long downloadingId = Models.prefs(this).getLong("downloadId", -1);
        String downloading = downloadingId >= 0 ? Models.prefs(this).getString("downloading", "") : "";

        status = text(active != null ? "✓ Ready: " + active.name + " model. Abe uses it when his rules aren't sure what you meant."
                : downloadingId >= 0 ? "Downloading…" : "Pick a size to download. You can change it any time.", 15, TEXT, false);
        status.setPadding(dp(14), dp(12), dp(14), dp(12));
        status.setBackground(round(active != null ? 0xFF14532D : CARD, 12));
        root.addView(status);
        LinearLayout top = new LinearLayout(this);
        top.setGravity(Gravity.END);
        top.setPadding(0, dp(10), 0, 0);
        top.addView(button("Import a model file", false, v -> pickImport()));
        if (active != null) {
            top.addView(space(1), new LinearLayout.LayoutParams(dp(10), 1));
            top.addView(button("Open Abe", true, v -> { startActivity(new Intent(this, DashActivity.class)); finish(); }));
        }
        root.addView(top);
        bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        bar.setMax(1000);
        bar.setVisibility(downloadingId >= 0 ? View.VISIBLE : View.GONE);
        root.addView(bar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(18)));

        root.addView(space(10));
        root.addView(text(String.format(Locale.US, "This phone: %.1f GB memory, %.1f GB free space", ram, free / 1e9), 13, MUTED, false));

        for (Models.Model m : Models.ALL) {
            LinearLayout card = new LinearLayout(this);
            card.setOrientation(LinearLayout.VERTICAL);
            card.setPadding(dp(16), dp(14), dp(16), dp(14));
            boolean isActive = active == m, have = Models.have(this, m);
            card.setBackground(round(isActive ? 0xFF2E1065 : CARD, 16));
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            lp.topMargin = dp(12);
            root.addView(card, lp);

            String tag = isActive ? "  · in use" : (m == rec ? "  · recommended for this phone" : "");
            card.addView(text(m.name + " (" + m.sizeLabel + ")" + tag, 18, TEXT, true));
            TextView d = text(m.blurb, 14, MUTED, false);
            d.setPadding(0, dp(4), 0, dp(8));
            card.addView(d);

            boolean tooBig = ram < m.minRamGb;
            boolean noRoom = !have && free < m.bytes + 200_000_000L;
            if (tooBig) card.addView(text("This phone doesn't have enough memory for it.", 13, 0xFFFCA5A5, false));
            else if (noRoom) card.addView(text("Not enough free space: needs " + m.sizeLabel + ".", 13, 0xFFFCA5A5, false));
            else if (ram < m.goodRamGb) card.addView(text("Will work here, but answers may be slow.", 13, 0xFFFCD34D, false));

            LinearLayout row = new LinearLayout(this);
            row.setGravity(Gravity.END);
            row.setPadding(0, dp(8), 0, 0);
            card.addView(row);
            if (have) {
                if (!isActive) row.addView(button("Use this one", true, v -> {
                    Models.prefs(this).edit().putString("picked", m.id).apply();
                    Brain.close();
                    build();
                }));
                row.addView(button("Export", false, v -> pickExport(m)));
                row.addView(space(1), new LinearLayout.LayoutParams(dp(8), 1));
                row.addView(button("Delete", false, v -> {
                    if (Models.active(this) == m) Brain.close();
                    //noinspection ResultOfMethodCallIgnored
                    Models.fileOf(this, m).delete();
                    build();
                }));
            } else if (m.id.equals(downloading)) {
                row.addView(button("Stop download", false, v -> {
                    ((DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE)).remove(downloadingId);
                    Models.prefs(this).edit().putLong("downloadId", -1).apply();
                    build();
                }));
            } else if (!tooBig && !noRoom && downloadingId < 0) {
                row.addView(button("Download " + m.sizeLabel, true, v -> download(m)));
            }
        }

        root.addView(space(18));
        root.addView(text("How it works: Abe answers right away when he understands you. Only when he isn't sure does he ask this model what you meant, then shows \"Did you mean …?\". Nothing changes until you tap Yes, and Abe's ground rules (the filter always stays on) still apply.", 13, MUTED, false));
        root.addView(space(8));
        root.addView(text("Export saves the model file (to a USB stick, Files, Drive…) so another phone can use \"Import a model file\" instead of downloading it again.\n\nModels: Qwen3 by Alibaba (Apache-2.0 license), run with Google's LiteRT-LM.", 12, MUTED, false));
        setContentView(sv);
    }

    private View space(int h) {
        View v = new View(this);
        v.setLayoutParams(new LinearLayout.LayoutParams(1, dp(h)));
        return v;
    }

    private void download(Models.Model m) {
        File part = new File(Models.dir(this), m.file + ".part");
        //noinspection ResultOfMethodCallIgnored
        part.delete();
        DownloadManager.Request r = new DownloadManager.Request(Uri.parse(m.url))
                .setTitle("Abe AI: " + m.name + " model")
                .setDescription(m.sizeLabel)
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
                .setAllowedOverMetered(true)
                .setDestinationUri(Uri.fromFile(part));
        long id = ((DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE)).enqueue(r);
        Models.prefs(this).edit().putLong("downloadId", id).putString("downloading", m.id).apply();
        build();
    }

    private void refreshProgress() {
        long id = Models.prefs(this).getLong("downloadId", -1);
        if (id < 0 || bar == null) return;
        DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
        try (Cursor q = dm.query(new DownloadManager.Query().setFilterById(id))) {
            if (q == null || !q.moveToFirst()) return;
            int st = q.getInt(q.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
            long got = q.getLong(q.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
            long total = q.getLong(q.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
            if (st == DownloadManager.STATUS_SUCCESSFUL || st == DownloadManager.STATUS_FAILED) {
                String err = DownloadDoneReceiver.finish(this);
                if (err == null && Models.active(this) != null) { startActivity(new Intent(this, DashActivity.class)); finish(); return; }
                build();
                if (err != null) status.setText("The download didn't finish: " + err + ". Tap the size again to retry.");
                return;
            }
            bar.setVisibility(View.VISIBLE);
            if (total > 0) bar.setProgress((int) (got * 1000 / total));
            status.setText(String.format(Locale.US, "Downloading… %.0f of %.0f MB%s. You can leave this screen; it keeps going.",
                    got / 1e6, total > 0 ? total / 1e6 : 0.0, st == DownloadManager.STATUS_PAUSED ? " (waiting for internet)" : ""));
        }
    }

    // ---- Export / import: copy a downloaded model to another phone instead of downloading it there again ----

    private void pickExport(Models.Model m) {
        if (copying) return;
        exporting = m;
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE, m.file);
        startActivityForResult(i, EXPORT);
    }

    private void pickImport() {
        if (copying) return;
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        startActivityForResult(i, IMPORT);
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (res != RESULT_OK || data == null || data.getData() == null) return;
        Uri uri = data.getData();
        if (req == EXPORT && exporting != null) {
            Models.Model m = exporting;
            copy("Exporting " + m.name, () -> {
                try (InputStream in = new FileInputStream(Models.fileOf(this, m));
                     OutputStream out = getContentResolver().openOutputStream(uri)) {
                    if (out == null) throw new Exception("couldn't write there");
                    pump(in, out, m.bytes, "Exporting " + m.name);
                }
                return "✓ Exported the " + m.name + " model. On the other phone: Abe AI → Import a model file.";
            });
        } else if (req == IMPORT) {
            long size = -1;
            try (Cursor c = getContentResolver().query(uri, new String[]{OpenableColumns.SIZE}, null, null, null)) {
                if (c != null && c.moveToFirst() && !c.isNull(0)) size = c.getLong(0);
            } catch (Exception ignored) { }
            Models.Model m = null;
            for (Models.Model x : Models.ALL) if (x.bytes == size) m = x;
            if (m == null) {
                status.setText("That file isn't one of Abe AI's models. Pick the file another phone exported (it ends in .litertlm).");
                return;
            }
            if (new StatFs(Models.dir(this).getPath()).getAvailableBytes() < m.bytes + 200_000_000L) {
                status.setText("Not enough free space for the " + m.name + " model: needs " + m.sizeLabel + ".");
                return;
            }
            Models.Model mm = m;
            copy("Importing " + m.name, () -> {
                File part = new File(Models.dir(this), mm.file + ".part");
                try (InputStream in = getContentResolver().openInputStream(uri); OutputStream out = new FileOutputStream(part)) {
                    if (in == null) throw new Exception("couldn't read the file");
                    pump(in, out, mm.bytes, "Importing " + mm.name);
                }
                if (part.length() != mm.bytes) { //noinspection ResultOfMethodCallIgnored
                    part.delete(); throw new Exception("the copy came out the wrong size"); }
                File dest = Models.fileOf(this, mm);
                //noinspection ResultOfMethodCallIgnored
                dest.delete();
                if (!part.renameTo(dest)) throw new Exception("couldn't put it in place");
                Models.prefs(this).edit().putString("picked", mm.id).apply();
                Brain.close();
                return null;
            });
        }
    }

    private interface Job { String run() throws Exception; }

    /** Big files (up to 2.5 GB): copied off the screen's thread, with the progress in the status line. */
    private void copy(String what, Job job) {
        copying = true;
        status.setText(what + "…");
        new Thread(() -> {
            String msg;
            try {
                msg = job.run();
            } catch (Throwable t) {
                msg = what + " didn't finish: " + t.getMessage();
            }
            String shown = msg;
            ui.post(() -> {
                copying = false;
                if (shown == null) { startActivity(new Intent(this, DashActivity.class)); finish(); return; }
                build();
                status.setText(shown);
            });
        }, "abe-copy").start();
    }

    private void pump(InputStream in, OutputStream out, long total, String what) throws Exception {
        byte[] buf = new byte[1 << 20];
        long done = 0, shown = 0;
        int n;
        while ((n = in.read(buf)) > 0) {
            out.write(buf, 0, n);
            done += n;
            if (done - shown > 25_000_000L) {
                shown = done;
                long d = done;
                ui.post(() -> status.setText(String.format(Locale.US, "%s… %.0f of %.0f MB", what, d / 1e6, total / 1e6)));
            }
        }
        out.flush();
    }
}