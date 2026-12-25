package com.familymdm.agent;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.familymdm.agent.sitepolicy.SitePolicy;

import org.json.JSONObject;

/**
 * The pop-up behind a Download button (our YouTube and the Browser): how sharp, then Download. For a video that is downloading or already
 * here it says so and offers what can be done with it. Our YouTube shows it on its own page (the video goes on behind it); the Browser, which
 * asks from outside, gets this see-through screen with the same pop-up on it.
 */
public class DownloadSheetActivity extends Activity {

    /** Shows it for this address; a song starts at once (there is nothing to choose). */
    static void open(Context c, String url, boolean music) {
        String why = Downloads.refusal(c, url);
        String id = url == null ? null : SitePolicy.youtubeVideoId(url);
        if (why != null || id == null || (music && Downloads.find(c, id) == null && !DownloadService.isActive(id))) {
            String said = why != null ? why : Downloads.request(c, url, music);
            Say.it(c, said == null ? "Downloading" : said, false);
            return;
        }
        if (c instanceof YoutubeAddonActivity) {
            show((Activity) c, url, id, music, null);
            return;
        }
        Intent i = new Intent(c, DownloadSheetActivity.class).putExtra("url", url).putExtra("music", music);
        if (!(c instanceof Activity)) i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        c.startActivity(i);
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        overridePendingTransition(0, 0);
        final String url = getIntent().getStringExtra("url");
        final boolean music = getIntent().getBooleanExtra("music", false);
        final String id = url == null ? null : SitePolicy.youtubeVideoId(url);
        if (id == null || Downloads.refusal(this, url) != null) {
            finish();
            return;
        }
        show(this, url, id, music, () -> {
            finish();
            overridePendingTransition(0, 0);
        });
    }

    private static void show(Activity a, String url, String id, boolean music, Runnable closed) {
        YtUi.Pop pop = new YtUi.Pop(a);
        JSONObject here = Downloads.find(a, id);
        DownloadService.Job job = DownloadService.job(id);
        if (here != null) {
            String more = here.optString("q");
            pop.title("Downloaded").say((more.isEmpty() ? "" : more + " · ") + YtUi.size(Downloads.bytes(a, here)) + ". It plays without internet.")
                    .line(R.drawable.ic_yt_play, "Play the download", null, () -> a.startActivity(new Intent(a, DownloadPlayerActivity.class).putExtra("id", id)))
                    .line(R.drawable.ic_yt_save, "All downloads", null, () -> a.startActivity(new Intent(a, DownloadsActivity.class).putExtra("music", music)))
                    .line(R.drawable.ic_yt_trash, "Delete from downloads", null, () -> {
                        Downloads.remove(a, id);
                        Say.it(a, "Deleted from downloads", false);
                    });
        } else if (job != null && !"error".equals(job.state)) {
            pop.title("Downloading").say(job.percent < 0 ? "Getting ready" : job.percent + "% done")
                    .line(R.drawable.ic_yt_save, "All downloads", null, () -> a.startActivity(new Intent(a, DownloadsActivity.class).putExtra("music", music)))
                    .line(R.drawable.ic_yt_stop, "Stop this download", null, () -> DownloadService.cancel(a, id));
        } else choose(a, pop, url);
        if (closed != null) pop.dialog.setOnDismissListener(d -> closed.run());
        pop.show();
    }

    private static void choose(Activity a, YtUi.Pop pop, String url) {
        pop.title("Download this video");
        final String[] picked = {Downloads.quality(a)};
        final ImageView[] dots = new ImageView[Downloads.QUALITIES.length];
        for (int k = 0; k < Downloads.QUALITIES.length; k++) {
            final int at = k;
            LinearLayout r = new LinearLayout(a);
            r.setGravity(Gravity.CENTER_VERTICAL);
            r.setMinimumHeight(YtUi.dp(a, 48));
            r.setPadding(YtUi.dp(a, 16), 0, YtUi.dp(a, 16), 0);
            YtUi.press(r, null, 0);
            ImageView dot = dots[k] = new ImageView(a);
            r.addView(dot, new LinearLayout.LayoutParams(YtUi.dp(a, 24), YtUi.dp(a, 24)));
            TextView t = YtUi.text(a, Downloads.QUALITIES[k][1], 16, YtUi.TEXT, false);
            t.setPadding(YtUi.dp(a, 14), 0, 0, 0);
            r.addView(t);
            r.setOnClickListener(v -> {
                picked[0] = Downloads.QUALITIES[at][0];
                mark(dots, picked[0]);
            });
            pop.box.addView(r);
        }
        mark(dots, picked[0]);
        pop.buttons("Cancel", null, "Download", () -> {
            Agent.prefs(a).edit().putString("downloadQuality", picked[0]).apply();
            String why = Downloads.request(a, url, false, picked[0]);
            Say.it(a, why == null ? "Downloading" : why, false);
        });
    }

    private static void mark(ImageView[] dots, String picked) {
        for (int k = 0; k < dots.length; k++) {
            boolean on = Downloads.QUALITIES[k][0].equals(picked);
            dots[k].setImageResource(on ? R.drawable.ic_yt_on : R.drawable.ic_yt_off);
            dots[k].setColorFilter(on ? YtUi.TEXT : YtUi.SOFT);
            ((View) dots[k].getParent()).setSelected(on);
        }
    }
}
