package com.familymdm.agent;

import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ActivityInfo;
import android.content.res.Configuration;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.SurfaceTexture;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.view.GestureDetector;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.OrientationEventListener;
import android.view.Surface;
import android.view.TextureView;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONObject;

import java.io.File;
import java.util.List;

/**
 * Plays a download without internet ("id" from Downloads), laid out like the YouTube app's video page: the picture at the top with the controls on
 * it (a tap shows them, a double tap at a side jumps 10 seconds, the red line is dragged), under it the title, what can be done, and the other downloads.
 * It goes on where it was left. A song shows its picture large and goes on to the next one.
 */
public class DownloadPlayerActivity extends Activity {
    private static final float[] SPEEDS = {0.5f, 0.75f, 1f, 1.25f, 1.5f, 1.75f, 2f};

    private JSONObject item;
    private String id = "";
    private boolean music, full, ready, ended, wantPlay = true, showing = true, front;
    private float speed = 1f;
    private int videoW, videoH;

    private MediaPlayer player;
    private Surface surface;

    private FrameLayout root, stage, controls;
    private ScrollView below;
    private LinearLayout info, speedPill;
    private TextureView screen;
    private VideoCover cover; // "Cover skin" or "No nudity"; null when videos are shown as they are
    private ImageView art, playButton, fullButton, leaveButton;
    private TextView clockText, topTitle, jumpLeft, jumpRight, speedText;
    private Line line;

    private final Handler main = new Handler(Looper.getMainLooper());

    // ---------- the page ----------

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        YtUi.bars(this);
        root = new FrameLayout(this);
        root.setBackgroundColor(YtUi.BG);
        below = new ScrollView(this);
        info = new LinearLayout(this);
        info.setOrientation(LinearLayout.VERTICAL);
        info.setPadding(0, 0, 0, YtUi.dp(this, 24));
        below.addView(info);
        root.addView(below, new FrameLayout.LayoutParams(-1, -1));
        stage = new FrameLayout(this);
        stage.setBackgroundColor(Color.BLACK);
        buildStage();
        root.addView(stage);
        setContentView(root);
        turn = new OrientationEventListener(this) {
            @Override
            public void onOrientationChanged(int deg) { // after the full screen button: once the phone is really held that way, turning works by itself again
                if (deg < 0 || getRequestedOrientation() == ActivityInfo.SCREEN_ORIENTATION_USER) return;
                boolean side = deg > 60 && deg < 120 || deg > 240 && deg < 300, up = deg < 30 || deg > 330;
                boolean wantSide = getRequestedOrientation() == ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE;
                if (wantSide && side || !wantSide && up) setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_USER);
            }
        };
        if (!load(getIntent().getStringExtra("id"))) {
            Say.it(this, "That video is no longer downloaded.", false);
            finish();
        }
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        String next = i.getStringExtra("id");
        if (next != null && !next.equals(id)) {
            keepPlace();
            load(next);
        }
    }

    private void buildStage() {
        screen = new TextureView(this);
        stage.addView(screen, new FrameLayout.LayoutParams(-1, -1, Gravity.CENTER));
        screen.setSurfaceTextureListener(new TextureView.SurfaceTextureListener() {
            @Override
            public void onSurfaceTextureAvailable(SurfaceTexture t, int w, int h) {
                surface = new Surface(t);
                if (player != null) player.setSurface(surface);
                fit();
            }

            @Override
            public void onSurfaceTextureSizeChanged(SurfaceTexture t, int w, int h) {
            }

            @Override
            public boolean onSurfaceTextureDestroyed(SurfaceTexture t) {
                if (player != null) player.setSurface(null);
                surface = null;
                return true;
            }

            @Override
            public void onSurfaceTextureUpdated(SurfaceTexture t) {
            }
        });
        cover = VideoCover.of(this, screen);
        if (cover != null) stage.addView(cover, new FrameLayout.LayoutParams(-1, -1, Gravity.CENTER));
        art = new ImageView(this);
        art.setScaleType(ImageView.ScaleType.FIT_CENTER);
        stage.addView(art, new FrameLayout.LayoutParams(-1, -1));

        jumpLeft = jump("10 seconds", Gravity.START | Gravity.CENTER_VERTICAL);
        jumpRight = jump("10 seconds", Gravity.END | Gravity.CENTER_VERTICAL);

        controls = new FrameLayout(this);
        controls.setBackgroundColor(0x66000000);
        LinearLayout mid = new LinearLayout(this);
        mid.setGravity(Gravity.CENTER);
        mid.addView(round(R.drawable.ic_yt_prev, "Previous", 48, v -> step(-1)));
        playButton = round(R.drawable.ic_yt_pause, "Pause", 60, v -> toggle());
        LinearLayout.LayoutParams pl = new LinearLayout.LayoutParams(YtUi.dp(this, 60), YtUi.dp(this, 60));
        pl.setMargins(YtUi.dp(this, 36), 0, YtUi.dp(this, 36), 0);
        mid.addView(playButton, pl);
        mid.addView(round(R.drawable.ic_yt_next, "Next", 48, v -> step(1)));
        controls.addView(mid, new FrameLayout.LayoutParams(-2, -2, Gravity.CENTER));

        LinearLayout top = new LinearLayout(this);
        top.setGravity(Gravity.CENTER_VERTICAL);
        leaveButton = YtUi.button(this, R.drawable.ic_yt_leave, "Back", v -> onBackPressed());
        top.addView(leaveButton);
        topTitle = YtUi.lines(YtUi.text(this, "", 16, Color.WHITE, true), 1, 0);
        top.addView(topTitle, new LinearLayout.LayoutParams(0, -2, 1));
        top.addView(YtUi.button(this, R.drawable.ic_yt_gear, "Speed", v -> speeds()));
        controls.addView(top, new FrameLayout.LayoutParams(-1, -2, Gravity.TOP));

        clockText = YtUi.text(this, "0:00", 13, Color.WHITE, true);
        clockText.setPadding(YtUi.dp(this, 10), YtUi.dp(this, 7), YtUi.dp(this, 10), YtUi.dp(this, 7));
        clockText.setBackground(YtUi.shape(0x73000000, YtUi.dp(this, 15)));
        FrameLayout.LayoutParams cl = new FrameLayout.LayoutParams(-2, -2, Gravity.BOTTOM | Gravity.START);
        cl.setMargins(YtUi.dp(this, 8), 0, 0, YtUi.dp(this, 32));
        controls.addView(clockText, cl);
        fullButton = round(R.drawable.ic_yt_full, "Full screen", 36, v -> full(!full));
        int p = YtUi.dp(this, 8);
        fullButton.setPadding(p, p, p, p);
        FrameLayout.LayoutParams fl = new FrameLayout.LayoutParams(YtUi.dp(this, 36), YtUi.dp(this, 36), Gravity.BOTTOM | Gravity.END);
        fl.setMargins(0, 0, YtUi.dp(this, 8), YtUi.dp(this, 29)); // clear of the red line, which is dragged
        controls.addView(fullButton, fl);
        stage.addView(controls, new FrameLayout.LayoutParams(-1, -1));

        line = new Line(this);
        stage.addView(line, new FrameLayout.LayoutParams(-1, YtUi.dp(this, 28), Gravity.BOTTOM));

        final GestureDetector taps = new GestureDetector(this, new GestureDetector.SimpleOnGestureListener() {
            @Override
            public boolean onDown(MotionEvent e) {
                return true;
            }

            @Override
            public boolean onSingleTapConfirmed(MotionEvent e) {
                controls(!showing);
                return true;
            }

            @Override
            public boolean onDoubleTap(MotionEvent e) {
                float x = e.getX() / Math.max(1, stage.getWidth());
                if (x < 0.4f) skip(-10);
                else if (x > 0.6f) skip(10);
                else toggle();
                return true;
            }

            @Override
            public boolean onFling(MotionEvent from, MotionEvent to, float vx, float vy) {
                if (Math.abs(vy) < Math.abs(vx) * 1.5f || Math.abs(vy) < 1200) return false;
                if (vy > 0) onBackPressed();
                else if (!full && !music) full(true);
                return true;
            }
        });
        stage.setOnTouchListener((v, e) -> taps.onTouchEvent(e));
    }

    /** The dark round buttons on the picture. */
    private ImageView round(int icon, String says, int size, View.OnClickListener l) {
        ImageView v = YtUi.button(this, icon, says, l);
        v.setColorFilter(Color.WHITE);
        YtUi.press(v, YtUi.shape(0x73000000, YtUi.dp(this, size / 2f)), YtUi.dp(this, size / 2f));
        v.setLayoutParams(new LinearLayout.LayoutParams(YtUi.dp(this, size), YtUi.dp(this, size)));
        return v;
    }

    private TextView jump(String s, int where) {
        TextView t = YtUi.text(this, s, 13, Color.WHITE, true);
        t.setGravity(Gravity.CENTER);
        t.setAlpha(0f);
        t.setBackground(YtUi.shape(0x40FFFFFF, YtUi.dp(this, 90)));
        stage.addView(t, new FrameLayout.LayoutParams(YtUi.dp(this, 130), YtUi.dp(this, 130), where));
        return t;
    }

    /** Where everything goes: upright the picture is at the top, sideways (or full screen) it is everything. */
    private void lay() {
        boolean side = getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE;
        boolean all = full || (side && !music);
        int w = getResources().getDisplayMetrics().widthPixels, h = getResources().getDisplayMetrics().heightPixels;
        int tall = all ? -1 : music ? Math.min(w, h * 45 / 100) : videoW > 0 && videoH > videoW ? Math.min(w * videoH / videoW, h * 55 / 100) : w * 9 / 16;
        stage.setLayoutParams(new FrameLayout.LayoutParams(-1, tall, Gravity.TOP));
        ((FrameLayout.LayoutParams) below.getLayoutParams()).topMargin = all ? 0 : tall;
        below.setVisibility(all ? View.GONE : View.VISIBLE);
        below.requestLayout();
        fullButton.setImageResource(all ? R.drawable.ic_yt_small : R.drawable.ic_yt_full);
        fullButton.setContentDescription(all ? "Leave full screen" : "Full screen");
        fullButton.setVisibility(music ? View.GONE : View.VISIBLE);
        topTitle.setText(all ? item.optString("t") : "");
        FrameLayout.LayoutParams ll = (FrameLayout.LayoutParams) line.getLayoutParams();
        ll.leftMargin = ll.rightMargin = all ? YtUi.dp(this, 16) : 0;
        ll.bottomMargin = all ? YtUi.dp(this, 8) : 0;
        line.edge = !all;
        line.requestLayout();
        View d = getWindow().getDecorView();
        if (all) {
            d.setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        } else {
            d.setSystemUiVisibility(0);
            YtUi.bars(this);
        }
        stage.post(this::fit);
    }

    /** The picture keeps its shape inside the black stage. */
    private void fit() {
        if (videoW <= 0 || videoH <= 0 || stage.getWidth() == 0) return;
        int w = stage.getWidth(), h = stage.getHeight();
        float k = Math.min(w / (float) videoW, h / (float) videoH);
        FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) screen.getLayoutParams();
        int nw = Math.round(videoW * k), nh = Math.round(videoH * k);
        if (lp.width == nw && lp.height == nh) return;
        lp.width = nw;
        lp.height = nh;
        lp.gravity = Gravity.CENTER;
        screen.setLayoutParams(lp);
        if (cover != null) cover.setLayoutParams(new FrameLayout.LayoutParams(nw, nh, Gravity.CENTER));
    }

    private OrientationEventListener turn;

    private void full(boolean on) {
        full = on;
        boolean upright = videoH > videoW;
        if (!upright) {
            setRequestedOrientation(on ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
            if (turn.canDetectOrientation()) turn.enable();
        }
        lay();
        soon();
    }

    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        boolean side = c.orientation == Configuration.ORIENTATION_LANDSCAPE;
        if (!side && videoH <= videoW) full = false; // turned upright again
        lay();
    }

    @Override
    public void onBackPressed() {
        boolean side = getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE;
        if (full || (side && !music && getRequestedOrientation() == ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE)) full(false);
        else super.onBackPressed();
    }

    // ---------- what is under the picture ----------

    private void below() {
        info.removeAllViews();
        TextView t = YtUi.lines(YtUi.text(this, item.optString("t"), 18, YtUi.TEXT, true), 3, 25);
        t.setPadding(YtUi.dp(this, 16), YtUi.dp(this, 14), YtUi.dp(this, 16), 0);
        info.addView(t);
        StringBuilder s = new StringBuilder(item.optString("c"));
        String q = item.optString("q");
        for (String x : new String[] {music ? "" : q, YtUi.size(Downloads.bytes(this, item)), YtUi.ago(item.optLong("at"))}) if (!x.isEmpty()) s.append(s.length() > 0 ? "  ·  " : "").append(x);
        TextView m = YtUi.lines(YtUi.text(this, s, 13, YtUi.SOFT, false), 2, 18);
        m.setPadding(YtUi.dp(this, 16), YtUi.dp(this, 6), YtUi.dp(this, 16), YtUi.dp(this, 14));
        info.addView(m);
        LinearLayout r = new LinearLayout(this);
        r.setPadding(YtUi.dp(this, 16), 0, YtUi.dp(this, 16), YtUi.dp(this, 8));
        speedPill = chip(R.drawable.ic_yt_speed, speedWords(), v -> speeds());
        speedText = (TextView) speedPill.getChildAt(1);
        r.addView(speedPill);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-2, YtUi.dp(this, 36));
        lp.leftMargin = YtUi.dp(this, 8);
        r.addView(chip(R.drawable.ic_yt_trash, "Delete", v -> new YtUi.Pop(this).title("Delete from downloads?").say(item.optString("t"))
                .buttons("Keep", null, "Delete", () -> {
                    release();
                    Downloads.remove(this, id);
                    finish();
                }).show()), lp);
        info.addView(r);

        List<JSONObject> all = Downloads.all(this, music);
        if (all.size() > 1) {
            TextView h = YtUi.text(this, music ? "More songs" : "More downloads", 18, YtUi.TEXT, true);
            h.setPadding(YtUi.dp(this, 16), YtUi.dp(this, 16), 0, YtUi.dp(this, 8));
            info.addView(h);
            for (JSONObject o : all) if (!id.equals(o.optString("id"))) info.addView(DownloadsActivity.row(this, o, this::below));
        }
    }

    private LinearLayout chip(int icon, String label, View.OnClickListener l) {
        LinearLayout c = new LinearLayout(this);
        c.setGravity(Gravity.CENTER_VERTICAL);
        c.setPadding(YtUi.dp(this, 12), 0, YtUi.dp(this, 14), 0);
        YtUi.press(c, YtUi.shape(YtUi.CHIP, YtUi.dp(this, 18)), YtUi.dp(this, 18));
        ImageView i = new ImageView(this);
        i.setImageResource(icon);
        i.setColorFilter(YtUi.TEXT);
        c.addView(i, new LinearLayout.LayoutParams(YtUi.dp(this, 20), YtUi.dp(this, 20)));
        TextView t = YtUi.text(this, label, 14, YtUi.TEXT, true);
        t.setPadding(YtUi.dp(this, 6), 0, 0, 0);
        c.addView(t);
        c.setOnClickListener(l);
        c.setLayoutParams(new LinearLayout.LayoutParams(-2, YtUi.dp(this, 36)));
        return c;
    }

    private String speedWords() {
        return speed == 1f ? "Speed" : speedName(speed);
    }

    private static String speedName(float s) {
        return s == 1f ? "Normal" : (s == Math.rint(s) ? String.valueOf((int) s) : String.valueOf(s)) + "x";
    }

    private void speeds() {
        YtUi.Pop p = new YtUi.Pop(this).title("Playback speed");
        for (final float s : SPEEDS) p.line(s == speed ? R.drawable.ic_yt_on : R.drawable.ic_yt_off, speedName(s), null, () -> {
            speed = s;
            if (speedText != null) speedText.setText(speedWords());
            if (player != null && ready && player.isPlaying()) pace();
        });
        p.show();
    }

    // ---------- playing ----------

    private boolean load(String wanted) {
        JSONObject o = Downloads.find(this, wanted);
        if (o == null) return false;
        release();
        item = o;
        id = o.optString("id");
        music = "music".equals(o.optString("k"));
        boolean pictureless = music || "Sound".equals(o.optString("q"));
        ended = false;
        wantPlay = true;
        videoW = videoH = 0;
        setTitle(o.optString("t"));
        screen.setVisibility(pictureless ? View.INVISIBLE : View.VISIBLE);
        if (cover != null) {
            cover.setVisibility(pictureless ? View.GONE : View.VISIBLE);
            cover.fresh();
        }
        art.setVisibility(View.VISIBLE); // until the first picture of the video is there
        YtUi.picture(art, id);
        line.set(0, 1);
        lay();
        below();
        below.scrollTo(0, 0);
        try {
            player = new MediaPlayer();
            player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(music ? AudioAttributes.CONTENT_TYPE_MUSIC : AudioAttributes.CONTENT_TYPE_MOVIE).build());
            player.setDataSource(new File(Downloads.dir(this), o.optString("file")).getAbsolutePath());
            if (surface != null) player.setSurface(surface);
            player.setOnVideoSizeChangedListener((p, w, h) -> {
                videoW = w;
                videoH = h;
                if (w > 0) lay();
            });
            player.setOnInfoListener((p, what, extra) -> {
                if (what == MediaPlayer.MEDIA_INFO_VIDEO_RENDERING_START && !pictureless) art.setVisibility(View.GONE);
                return false;
            });
            player.setOnPreparedListener(p -> {
                ready = true;
                long pos = item.optLong("pos", 0);
                if (!music && pos > 3000 && pos < p.getDuration() - 5000) p.seekTo(pos, MediaPlayer.SEEK_PREVIOUS_SYNC);
                if (wantPlay && front) play();
            });
            player.setOnCompletionListener(p -> {
                Downloads.position(this, id, 0);
                item.remove("pos");
                if (music && step(1)) return;
                ended = true;
                wantPlay = false;
                look();
                controls(true);
            });
            player.setOnErrorListener((p, a, b) -> {
                ready = false;
                Say.it(this, "This download can't be played. Delete it and download it again.", true);
                return true;
            });
            player.prepareAsync();
        } catch (Exception e) {
            Say.it(this, "This download can't be played. Delete it and download it again.", true);
        }
        controls(true);
        return true;
    }

    private void pace() {
        try {
            player.setPlaybackParams(player.getPlaybackParams().setSpeed(speed));
        } catch (Exception ignored) {
            // this phone cannot change the speed of this file
        }
    }

    private void play() {
        if (player == null || !ready) return;
        if (!focus()) return;
        if (ended) {
            player.seekTo(0);
            ended = false;
        }
        player.start();
        if (speed != 1f) pace();
        wantPlay = true;
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        look();
        soon();
        main.removeCallbacks(tick);
        main.post(tick);
    }

    private void pause() {
        wantPlay = false;
        if (player != null && ready && player.isPlaying()) player.pause();
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        look();
    }

    private void toggle() {
        if (player == null || !ready) return;
        if (player.isPlaying()) {
            pause();
            controls(true);
        } else play();
    }

    private void look() {
        boolean on = player != null && ready && player.isPlaying();
        playButton.setImageResource(ended ? R.drawable.ic_yt_replay : on ? R.drawable.ic_yt_pause : R.drawable.ic_yt_play);
        playButton.setContentDescription(ended ? "Play again" : on ? "Pause" : "Play");
    }

    /** The next (1) or the one before (-1) in the list. False when there is no other. */
    private boolean step(int by) {
        List<JSONObject> all = Downloads.all(this, music);
        if (by < 0 && player != null && ready && player.getCurrentPosition() > 5000) { // like every player: first back to the start
            player.seekTo(0);
            return true;
        }
        if (all.size() < 2) return false;
        int at = 0;
        for (int i = 0; i < all.size(); i++) if (id.equals(all.get(i).optString("id"))) at = i;
        keepPlace();
        return load(all.get((at + by + all.size()) % all.size()).optString("id"));
    }

    private void skip(int seconds) {
        if (player == null || !ready) return;
        int to = Math.max(0, Math.min(player.getDuration() - 200, player.getCurrentPosition() + seconds * 1000));
        player.seekTo(to, MediaPlayer.SEEK_CLOSEST);
        ended = false;
        TextView t = seconds < 0 ? jumpLeft : jumpRight;
        t.animate().cancel();
        t.setAlpha(1f);
        t.animate().alpha(0f).setStartDelay(350).setDuration(250).start();
        time(to);
    }

    private void time(int pos) {
        int all = player != null && ready ? player.getDuration() : 0;
        clockText.setText(YtUi.length(pos / 1000) + " / " + YtUi.length(all / 1000));
        line.set(pos, Math.max(1, all));
    }

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            if (player == null || !ready) return;
            if (!line.held) time(player.getCurrentPosition());
            if (player.isPlaying()) main.postDelayed(this, 250);
        }
    };

    private final Runnable hide = () -> {
        if (player != null && ready && player.isPlaying() && !line.held && !music) controls(false);
        else if (!music) soon();
    };

    private void soon() {
        main.removeCallbacks(hide);
        main.postDelayed(hide, 3000);
    }

    private void controls(boolean on) {
        showing = on;
        controls.animate().cancel();
        if (on) {
            controls.setVisibility(View.VISIBLE);
            controls.animate().alpha(1f).setDuration(120).withEndAction(null).start();
            soon();
        } else controls.animate().alpha(0f).setDuration(180).withEndAction(() -> controls.setVisibility(View.GONE)).start();
        line.bright = on;
        line.invalidate();
    }

    private void keepPlace() {
        if (player == null || !ready || ended || music) return;
        long at = player.getCurrentPosition();
        Downloads.position(this, id, at < 3000 || at > player.getDuration() - 5000 ? 0 : at);
    }

    private void release() {
        main.removeCallbacks(tick);
        ready = false;
        if (player != null) {
            try {
                player.release();
            } catch (Exception ignored) {
            }
            player = null;
        }
    }

    // ---------- sound: one player at a time, and quiet when the headphones are pulled out ----------

    private AudioFocusRequest asked;

    private boolean focus() {
        AudioManager am = getSystemService(AudioManager.class);
        if (asked == null) asked = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).build())
                .setOnAudioFocusChangeListener(c -> {
                    if (c == AudioManager.AUDIOFOCUS_LOSS || c == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) pause();
                }, main).build();
        return am.requestAudioFocus(asked) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
    }

    private final BroadcastReceiver unplugged = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) {
            pause();
        }
    };

    /** Downloads are our YouTube and Music too: a mode that closes both closes them. */
    private final Runnable modeCheck = new Runnable() {
        @Override
        public void run() {
            if (QuietMode.closeOurs(DownloadPlayerActivity.this, "youtube", "music")) finish();
            else main.postDelayed(this, 5000);
        }
    };

    /** The same while a song plays with the screen off, where nothing can be shown. */
    private final Runnable quietCheck = new Runnable() {
        @Override
        public void run() {
            if (QuietMode.oursClosed(DownloadPlayerActivity.this, "music") || Actions.timedLockActive(DownloadPlayerActivity.this)) pause();
            else main.postDelayed(this, 5000);
        }
    };

    @Override
    protected void onResume() {
        super.onResume();
        front = true;
        if (cover != null) cover.start();
        registerReceiver(unplugged, new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY));
        main.removeCallbacks(quietCheck);
        main.removeCallbacks(modeCheck);
        modeCheck.run();
        if (!isFinishing() && item != null && Downloads.find(this, id) == null) finish(); // deleted meanwhile
        if (wantPlay && ready && player != null && !player.isPlaying()) play();
    }

    @Override
    protected void onPause() {
        super.onPause();
        front = false;
        if (cover != null) cover.stop();
        main.removeCallbacks(modeCheck);
        keepPlace();
        boolean dark = !getSystemService(PowerManager.class).isInteractive();
        if (music && dark && player != null && ready && player.isPlaying()) main.postDelayed(quietCheck, 5000); // a song goes on with the screen off
        else {
            boolean was = wantPlay;
            pause();
            wantPlay = was; // coming back goes on
        }
        try {
            unregisterReceiver(unplugged);
        } catch (Exception ignored) {
        }
    }

    @Override
    protected void onDestroy() {
        main.removeCallbacksAndMessages(null);
        if (turn != null) turn.disable();
        if (asked != null) getSystemService(AudioManager.class).abandonAudioFocusRequest(asked);
        release();
        super.onDestroy();
    }

    /** The red line: thin while only watching, with its round handle while the controls show; dragged with a finger. */
    private final class Line extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        private int pos, all = 1;
        boolean held, bright = true, edge = true;

        Line(Context c) {
            super(c);
        }

        void set(int pos, int all) {
            this.pos = pos;
            this.all = all;
            invalidate();
        }

        @Override
        protected void onDraw(Canvas c) {
            float d = getResources().getDisplayMetrics().density, thick = (held ? 5 : bright ? 3 : 2) * d;
            float y = edge ? getHeight() - thick / 2 - (bright ? 1.5f * d : 0) : getHeight() / 2f, w = getWidth(), x = w * Math.min(1f, pos / (float) all);
            p.setColor(0x59FFFFFF);
            c.drawRect(0, y - thick / 2, w, y + thick / 2, p);
            p.setColor(YtUi.RED);
            c.drawRect(0, y - thick / 2, x, y + thick / 2, p);
            if (bright) {
                float r = (held ? 8 : 6) * d;
                c.drawCircle(Math.max(r, Math.min(w - r, x)), y - (edge ? r - thick / 2 - 1.5f * d : 0), r, p);
            }
        }

        @Override
        public boolean onTouchEvent(MotionEvent e) {
            if (!bright || player == null || !ready) return false;
            int to = (int) (Math.max(0f, Math.min(1f, e.getX() / Math.max(1, getWidth()))) * player.getDuration());
            switch (e.getActionMasked()) {
                case MotionEvent.ACTION_DOWN:
                    held = true;
                    getParent().requestDisallowInterceptTouchEvent(true);
                    // fall through
                case MotionEvent.ACTION_MOVE:
                    time(to);
                    return true;
                case MotionEvent.ACTION_UP:
                    held = false;
                    player.seekTo(Math.min(to, player.getDuration() - 200), MediaPlayer.SEEK_CLOSEST);
                    if (ended) {
                        ended = false;
                        play();
                    }
                    time(to);
                    soon();
                    return true;
                default:
                    held = false;
                    return true;
            }
        }
    }
}
