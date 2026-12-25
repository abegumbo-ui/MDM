package com.familymdm.agent;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONObject;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * "Downloads", laid out like the YouTube app's: what is downloading first (its progress on the picture), then what is here, newest first.
 * Tapping a line plays it; the three dots have Delete. The YouTube icon lists videos, the YouTube Music icon lists songs ("music" extra).
 */
public class DownloadsActivity extends Activity {
    private boolean music;
    private LinearLayout list;
    private TextView space;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private String shown;
    private final Map<String, ProgressBar> bars = new HashMap<>();
    private final Map<String, TextView> labels = new HashMap<>();

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            refresh();
            handler.postDelayed(this, 500);
        }
    };

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        music = getIntent().getBooleanExtra("music", false);
        YtUi.bars(this);
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setBackgroundColor(YtUi.BG);

        LinearLayout top = new LinearLayout(this);
        top.setGravity(Gravity.CENTER_VERTICAL);
        top.addView(YtUi.button(this, R.drawable.ic_yt_back, "Back", v -> onBackPressed()));
        TextView t = YtUi.text(this, music ? "Downloaded songs" : "Downloads", 20, YtUi.TEXT, true);
        t.setPadding(YtUi.dp(this, 8), 0, 0, 0);
        top.addView(t);
        page.addView(top, new LinearLayout.LayoutParams(-1, YtUi.dp(this, 48)));

        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);
        list.setPadding(0, YtUi.dp(this, 6), 0, YtUi.dp(this, 16));
        scroll.addView(list);
        page.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));

        space = YtUi.text(this, "", 12, YtUi.SOFT, false);
        space.setGravity(Gravity.CENTER);
        space.setPadding(0, YtUi.dp(this, 12), 0, YtUi.dp(this, 12));
        page.addView(space, new LinearLayout.LayoutParams(-1, -2));
        setContentView(page);
        setTitle(music ? "Downloaded songs" : "Downloads");
    }

    @Override
    protected void onResume() {
        super.onResume();
        shown = null; // drawn at least once, also when there is nothing
        tick.run();
    }

    @Override
    protected void onPause() {
        super.onPause();
        handler.removeCallbacks(tick);
    }

    /** Built again when something started, finished or was removed; otherwise only the progress moves. */
    private void refresh() {
        List<DownloadService.Job> jobs = DownloadService.jobs(music);
        List<JSONObject> done = Downloads.all(this, music);
        StringBuilder sig = new StringBuilder();
        for (DownloadService.Job j : jobs) sig.append(j.id).append(j.state).append(j.title.isEmpty()).append(Downloads.picture(this, j.id).exists()).append(';');
        for (JSONObject o : done) sig.append(o.optString("id")).append(o.optLong("pos", 0)).append(';');
        if (!sig.toString().equals(shown)) {
            shown = sig.toString();
            rebuild(jobs, done);
        }
        for (DownloadService.Job j : jobs) {
            ProgressBar bar = bars.get(j.id);
            TextView label = labels.get(j.id);
            if (bar != null) {
                bar.setIndeterminate(j.percent < 0);
                if (j.percent >= 0) bar.setProgress(j.percent);
            }
            if (label != null) label.setText(status(j));
        }
    }

    private static String status(DownloadService.Job j) {
        if ("error".equals(j.state)) return "It did not work. Tap to try again.";
        if ("waiting".equals(j.state)) return "Waiting";
        return j.percent < 0 ? "Getting ready" : "Downloading · " + j.percent + "%";
    }

    private void rebuild(List<DownloadService.Job> jobs, List<JSONObject> done) {
        list.removeAllViews();
        bars.clear();
        labels.clear();
        for (DownloadService.Job j : jobs) list.addView(jobRow(j));
        long all = 0;
        for (JSONObject o : done) {
            all += Downloads.bytes(this, o);
            list.addView(row(this, o, this::refresh));
        }
        space.setText(done.isEmpty() ? "" : YtUi.size(all) + " used · " + YtUi.size(getFilesDir().getUsableSpace()) + " free");
        if (jobs.isEmpty() && done.isEmpty()) empty();
    }

    /** One downloaded video or song (also under the player). */
    static View row(Activity a, JSONObject o, Runnable changed) {
        final String id = o.optString("id");
        boolean song = "music".equals(o.optString("k"));
        String q = o.optString("q"), size = YtUi.size(Downloads.bytes(a, o)), who = o.optString("c");
        String about = (q.isEmpty() || "Sound".equals(q) && song ? "" : q + " · ") + size;
        Runnable del = () -> {
            Downloads.remove(a, id);
            Say.it(a, "Deleted from downloads", false);
            changed.run();
        };
        Runnable play = () -> a.startActivity(new Intent(a, DownloadPlayerActivity.class).putExtra("id", id));
        return YtUi.row(a, o, who.isEmpty() ? about : who, who.isEmpty() ? YtUi.ago(o.optLong("at")) : about + " · " + YtUi.ago(o.optLong("at")), v -> play.run(),
                v -> new YtUi.Pop(a).line(R.drawable.ic_yt_play, song ? "Play song" : "Play", null, play)
                        .line(R.drawable.ic_yt_trash, "Delete from downloads", size, del).show());
    }

    private View jobRow(DownloadService.Job j) {
        final String id = j.id;
        boolean failed = "error".equals(j.state);
        JSONObject o = new JSONObject();
        try {
            o.put("id", id).put("t", j.title).put("k", music ? "music" : "video").put("d", j.seconds);
        } catch (Exception ignored) {
        }
        Runnable stop = () -> {
            DownloadService.cancel(this, id);
            refresh();
        };
        Runnable again = () -> {
            String url = "https://www.youtube.com/watch?v=" + id;
            DownloadService.cancel(this, id);
            Downloads.request(this, url, music, j.quality);
            refresh();
        };
        LinearLayout r = YtUi.row(this, o, status(j), "", v -> {
            if (failed) again.run();
        }, v -> {
            YtUi.Pop p = new YtUi.Pop(this);
            if (failed) p.line(R.drawable.ic_yt_replay, "Try again", null, again);
            p.line(failed ? R.drawable.ic_yt_trash : R.drawable.ic_yt_stop, failed ? "Remove from the list" : "Stop this download", null, stop).show();
        });
        TextView label = r.findViewWithTag("second");
        label.setTextColor(failed ? 0xFFFF7A7A : YtUi.BLUE);
        label.setMaxLines(2);
        labels.put(id, label);
        if (!failed) {
            ProgressBar bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
            bar.setMax(100);
            bar.setProgressTintList(android.content.res.ColorStateList.valueOf(YtUi.BLUE));
            bar.setIndeterminateTintList(android.content.res.ColorStateList.valueOf(YtUi.BLUE));
            bar.setProgressBackgroundTintList(android.content.res.ColorStateList.valueOf(0x99FFFFFF));
            FrameLayout pic = (FrameLayout) r.getChildAt(0);
            pic.getChildAt(0).setAlpha(0.55f);
            FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(-1, YtUi.dp(this, 14), Gravity.BOTTOM);
            lp.bottomMargin = -YtUi.dp(this, 5);
            pic.addView(bar, lp);
            bars.put(id, bar);
        }
        return r;
    }

    private void empty() {
        LinearLayout e = new LinearLayout(this);
        e.setOrientation(LinearLayout.VERTICAL);
        e.setGravity(Gravity.CENTER_HORIZONTAL);
        e.setPadding(YtUi.dp(this, 40), YtUi.dp(this, 96), YtUi.dp(this, 40), 0);
        ImageView i = new ImageView(this);
        i.setImageResource(music ? R.drawable.ic_yt_note : R.drawable.ic_yt_save);
        i.setColorFilter(0xFF717171);
        e.addView(i, new LinearLayout.LayoutParams(YtUi.dp(this, 88), YtUi.dp(this, 88)));
        TextView t = YtUi.text(this, music ? "No songs yet" : "No downloads yet", 20, YtUi.TEXT, true);
        t.setPadding(0, YtUi.dp(this, 24), 0, YtUi.dp(this, 8));
        t.setGravity(Gravity.CENTER);
        e.addView(t);
        TextView s = YtUi.lines(YtUi.text(this, Downloads.allowed(this) ? (music ? "Songs you download play here without internet." : "Videos you download play here without internet.") : "Downloads are turned off on this phone.", 15, YtUi.SOFT, false), 4, 21);
        s.setGravity(Gravity.CENTER);
        e.addView(s);
        if (Downloads.allowed(this)) {
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-2, -2);
            lp.topMargin = YtUi.dp(this, 24);
            e.addView(YtUi.pill(this, music ? "Find songs" : "Find videos", YtUi.BLUE, YtUi.BG, v -> onBackPressed()), lp);
        }
        list.addView(e);
    }
}
