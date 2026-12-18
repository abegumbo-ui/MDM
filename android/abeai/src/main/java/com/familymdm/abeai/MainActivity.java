package com.familymdm.abeai;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.Context;
import android.database.Cursor;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.StatFs;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;

import java.io.File;
import java.util.Locale;

/** Pick a size, download it once, try it. LockGuard's Abe uses whichever model is here. */
public class MainActivity extends Activity {
    private static final int BG = 0xFF0F172A, CARD = 0xFF1E293B, TEXT = 0xFFF1F5F9, MUTED = 0xFF94A3B8, ACCENT = 0xFF7C3AED;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private LinearLayout root;
    private TextView status;
    private ProgressBar bar;
    private final Runnable tick = new Runnable() {
        @Override public void run() { refreshProgress(); ui.postDelayed(this, 1000); }
    };

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        build();
    }

    @Override
    protected void onResume() {
        super.onResume();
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

        status = text(active != null ? "✓ Ready: " + active.name + " model. Abe in LockGuard uses it when his rules aren't sure what you meant."
                : downloadingId >= 0 ? "Downloading…" : "Pick a size to download. You can change it any time.", 15, TEXT, false);
        status.setPadding(dp(14), dp(12), dp(14), dp(12));
        status.setBackground(round(active != null ? 0xFF14532D : CARD, 12));
        root.addView(status);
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

        if (active != null) tryBox();

        root.addView(space(18));
        root.addView(text("How it works: Abe answers right away when he understands you. Only when he isn't sure does he ask this model what you meant, then shows \"Did you mean …?\". Nothing changes until you tap Yes, and Abe's ground rules (the filter always stays on) still apply.", 13, MUTED, false));
        root.addView(space(8));
        root.addView(text("Models: Qwen3 by Alibaba (Apache-2.0 license), run with Google's LiteRT-LM.", 12, MUTED, false));
        setContentView(sv);
    }

    private View space(int h) {
        View v = new View(this);
        v.setLayoutParams(new LinearLayout.LayoutParams(1, dp(h)));
        return v;
    }

    private void tryBox() {
        root.addView(space(18));
        root.addView(text("Try it", 18, TEXT, true));
        EditText in = new EditText(this);
        in.setHint("e.g. no insta after 9 on school nights");
        in.setHintTextColor(MUTED);
        in.setTextColor(TEXT);
        in.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        in.setBackground(round(CARD, 12));
        in.setPadding(dp(14), dp(12), dp(14), dp(12));
        root.addView(in);
        TextView out = text("", 15, TEXT, false);
        out.setPadding(0, dp(10), 0, 0);
        Button go = button("Ask", true, null);
        go.setOnClickListener(v -> {
            String q = in.getText().toString().trim();
            if (q.isEmpty()) return;
            go.setEnabled(false);
            out.setText("Thinking…");
            new Thread(() -> {
                long t0 = System.currentTimeMillis();
                String r;
                try {
                    String a = Brain.rewrite(this, q, "TikTok, Instagram, Snapchat, WhatsApp, YouTube, Roblox, Chrome, Play Store");
                    r = a.isEmpty() ? "(not sure what you meant)" : a.equals("REFUSE") ? "(Abe would refuse this: it touches the ground rules)" : a;
                } catch (Throwable t) {
                    r = "Couldn't run the model: " + t.getMessage();
                }
                String shown = r + String.format(Locale.US, "\n\n%.1f seconds on the %s", (System.currentTimeMillis() - t0) / 1000.0, Brain.backend());
                ui.post(() -> { out.setText(shown); go.setEnabled(true); });
            }, "abe-try").start();
        });
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(8);
        root.addView(go, lp);
        root.addView(out);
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
}
