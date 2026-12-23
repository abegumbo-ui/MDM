package com.familymdm.agent;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.MediaController;
import android.widget.Toast;
import android.widget.VideoView;

import org.json.JSONObject;

import java.io.File;

/** Plays a downloaded video (no internet needed): "id" is the video's id from Downloads. */
public class DownloadPlayerActivity extends Activity {
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        JSONObject o = Downloads.find(this, getIntent().getStringExtra("id"));
        if (o == null) {
            Say.it(this, "That video is no longer downloaded.", false);
            finish();
            return;
        }
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        VideoView v = new VideoView(this);
        MediaController mc = new MediaController(this);
        mc.setAnchorView(v);
        v.setMediaController(mc);
        v.setVideoPath(new File(Downloads.dir(this), o.optString("file")).getAbsolutePath());
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT, Gravity.CENTER);
        root.addView(v, lp);
        android.widget.TextView name = new android.widget.TextView(this);
        name.setText(o.optString("t"));
        name.setTextColor(Color.WHITE);
        name.setTextSize(16);
        name.setPadding(32, 48, 32, 16);
        root.addView(name, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP));
        setContentView(root);
        setTitle(o.optString("t"));
        v.setOnPreparedListener(p -> v.start());
    }

    private final android.os.Handler clock = new android.os.Handler(android.os.Looper.getMainLooper());

    /** Downloads are our YouTube and Music too: a mode that closes both closes them. */
    private final Runnable modeCheck = new Runnable() {
        @Override
        public void run() {
            if (QuietMode.closeOurs(DownloadPlayerActivity.this, "youtube", "music")) finish();
            else clock.postDelayed(this, 5000);
        }
    };

    @Override
    protected void onResume() {
        super.onResume();
        clock.removeCallbacks(modeCheck);
        modeCheck.run();
    }

    @Override
    protected void onPause() {
        super.onPause();
        clock.removeCallbacks(modeCheck);
    }
}
