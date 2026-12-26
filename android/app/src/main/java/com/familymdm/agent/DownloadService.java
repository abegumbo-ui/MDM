package com.familymdm.agent;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.ComponentName;
import android.content.Intent;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.widget.Toast;

import com.familymdm.agent.sitepolicy.SitePolicy;
import com.yausername.youtubedl_android.YoutubeDL;
import com.yausername.youtubedl_android.YoutubeDLRequest;

import org.json.JSONObject;

import java.io.File;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Downloads a YouTube video or song with yt-dlp (the open-source downloader, built into this app and updated by itself
 * from time to time, because YouTube changes). Runs as a foreground service with a progress notification that has a
 * Cancel button. Every download that is waiting, running or failed is listed in JOBS, which the Downloads screen shows
 * with its progress and a Cancel button. The file goes to the app's own private folder; finished ones are listed in
 * Downloads and played by DownloadPlayerActivity.
 */
public class DownloadService extends Service {
    private static final String CHANNEL = "downloads";
    private static final int NOTE = 71; // its own number: with the filter's (2) it took the place of the filter's message and stayed for good
    private static final ExecutorService POOL = Executors.newSingleThreadExecutor();
    private static boolean ready;

    /** The useful line of yt-dlp's complaint: its "ERROR:" line, not the warnings that come first. */
    static String reason(String raw) {
        if (raw == null || raw.trim().isEmpty()) return "it did not work";
        String best = null, last = null;
        for (String line : raw.split("\\r?\\n")) {
            String t = line.trim();
            if (t.isEmpty()) continue;
            if (t.startsWith("ERROR")) best = t;
            if (!t.startsWith("WARNING")) last = t;
        }
        String out = best != null ? best : last != null ? last : raw.trim();
        return out.length() > 400 ? out.substring(0, 400) : out;
    }

    /** One download that is not finished yet (or did not work). */
    static final class Job {
        final String id;
        final boolean music;
        final String quality;
        volatile String title = "", channel = "";
        volatile long seconds;
        volatile int percent = -1; // -1 = not started / unknown
        volatile String state = "waiting"; // waiting | downloading | error
        volatile String error = "";
        volatile boolean cancelled;

        Job(String id, boolean music, String quality) {
            this.id = id;
            this.music = music;
            this.quality = quality;
        }
    }

    private static final Map<String, Job> JOBS = new ConcurrentHashMap<>();

    /** The downloads in progress (waiting, running, failed) for the songs (music) or the videos. */
    static List<Job> jobs(boolean music) {
        List<Job> out = new ArrayList<>();
        for (Job j : JOBS.values()) if (j.music == music) out.add(j);
        return out;
    }

    static Job job(String id) {
        return id == null ? null : JOBS.get(id);
    }

    static boolean isActive(String id) {
        Job j = JOBS.get(id);
        return j != null && !"error".equals(j.state);
    }

    /** Stops a download (or removes a failed one from the list) and deletes its partial file. */
    static void cancel(android.content.Context c, String id) {
        Downloads.ended(c, id);
        Job j = JOBS.remove(id);
        if (j == null) return;
        j.cancelled = true;
        if ("downloading".equals(j.state)) {
            try {
                YoutubeDL.getInstance().destroyProcessById("dl-" + id);
            } catch (Throwable ignored) {
                // the file is removed below either way
            }
        }
        clear(c, id);
        if (Downloads.find(c, id) == null) Downloads.picture(c, id).delete();
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (JOBS.isEmpty()) nm.cancel(NOTE);
    }

    /** Everything of this download that is not a finished file. */
    static void clear(android.content.Context c, String id) {
        File[] parts = Downloads.dir(c).listFiles((d, name) -> name.startsWith(id + ".") && !isFinishedName(c, id, name));
        if (parts != null) for (File f : parts) f.delete();
    }

    private static boolean isFinishedName(android.content.Context c, String id, String name) {
        org.json.JSONObject done = Downloads.find(c, id);
        return done != null && name.equals(done.optString("file"));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        startForeground(NOTE, note("Getting ready…", -1, null));
        final String url = intent == null ? null : intent.getStringExtra("url");
        final boolean music = intent != null && intent.getBooleanExtra("music", false);
        final String wanted = intent == null ? null : intent.getStringExtra("quality");
        final String vid = url == null ? null : SitePolicy.youtubeVideoId(url);
        if (vid == null || isActive(vid)) { // a failed one can be tried again
            restIfDone();
            return START_NOT_STICKY;
        }
        final Job job = new Job(vid, music, wanted == null ? Downloads.quality(this) : wanted);
        JOBS.put(vid, job);
        Downloads.begun(this, vid, music, job.quality);
        POOL.execute(() -> {
            try {
                if (!job.cancelled) download(url, job);
            } finally {
                restIfDone();
            }
        });
        return START_NOT_STICKY;
    }

    private static boolean running() {
        for (Job j : JOBS.values()) if (!"error".equals(j.state)) return true;
        return false;
    }

    /** Nothing is being downloaded any more (one that did not work stays in the list): the service ends, and its message goes with it. */
    private void restIfDone() {
        final Handler main = new Handler(Looper.getMainLooper());
        final NotificationManager nm = getSystemService(NotificationManager.class);
        // A message that is still on its way when the service ends stays there for good, and only Android could take it away.
        main.postDelayed(() -> {
            if (running()) return;
            stopForeground(true);
            nm.cancel(NOTE);
            stopSelf();
        }, Math.max(0, told + 900 - System.currentTimeMillis()));
    }

    private volatile long told;

    /** The message with the progress, once a second at most (Android drops them when there are more). */
    private void tell(Job job, int percent) {
        long now = System.currentTimeMillis();
        if (job.cancelled || percent > 0 && now - told < 1000) return;
        told = now;
        getSystemService(NotificationManager.class).notify(NOTE, note(job.title, percent, job.id));
    }

    private void toast(final String s) {
        new Handler(Looper.getMainLooper()).post(() -> Say.it(getApplicationContext(), s, true));
    }

    private Notification note(String text, int percent, String jobId) {
        NotificationManager nm = getSystemService(NotificationManager.class);
        NoBadge.install(nm, CHANNEL, "Downloads", NotificationManager.IMPORTANCE_LOW);
        Notification.Builder b = new Notification.Builder(this, CHANNEL)
                .setContentTitle("Downloading")
                .setContentText(text)
                .setSmallIcon(android.R.drawable.stat_sys_download)
                .setOnlyAlertOnce(true);
        if (percent >= 0) b.setProgress(100, percent, false);
        if (jobId != null) {
            Intent cancel = new Intent(this, DownloadReceiver.class).setAction("cancel").putExtra("id", jobId);
            cancel.setComponent(new ComponentName(this, DownloadReceiver.class));
            PendingIntent pi = PendingIntent.getBroadcast(this, jobId.hashCode(), cancel, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            b.addAction(new Notification.Action.Builder(null, "Cancel", pi).build());
        }
        return b.build();
    }

    private static synchronized void prepare(android.content.Context c) throws Exception {
        if (ready) return;
        YoutubeDL.getInstance().init(c);
        ready = true;
    }

    /**
     * Gets the newest downloader (YouTube changes often; an old one stops working). Only after a download that did not work: looking for a
     * new one before every first download of the day cost the child half a minute.
     */
    private boolean renewDownloader() {
        long last = Agent.prefs(this).getLong("ytdlpUpdatedAt", 0);
        if (System.currentTimeMillis() - last < 6L * 3600 * 1000) return false;
        try {
            YoutubeDL.getInstance().updateYoutubeDL(getApplicationContext(), YoutubeDL.UpdateChannel._STABLE);
            Agent.prefs(this).edit().putLong("ytdlpUpdatedAt", System.currentTimeMillis()).apply();
            return true;
        } catch (Exception e) {
            return false; // no internet: the one that is here stays
        }
    }

    private void download(String url, Job job) {
        try {
            job.state = "downloading";
            prepare(getApplicationContext());
            try {
                fetch(url, job);
            } catch (Exception first) {
                if (job.cancelled) return;
                clear(this, job.id);
                job.percent = -1;
                if (!renewDownloader()) throw first;
                fetch(url, job);
            }
            if (job.cancelled) return;
            JOBS.remove(job.id);
            Downloads.ended(this, job.id);
            Agent.addEvent(this, "app", (job.music ? "Downloaded a YouTube Music song: " : "Downloaded a YouTube video: ") + job.title);
            toast("Downloaded: " + job.title);
        } catch (Exception e) {
            if (job.cancelled) return; // cancelled on purpose: nothing went wrong
            clear(this, job.id);
            Downloads.ended(this, job.id);
            job.state = "error";
            job.error = reason(e.getMessage());
            Agent.addEvent(this, "error", "A download did not work: " + job.error);
            toast("The download did not work. Try again in a little while.");
        }
    }

    /**
     * YouTube is asked once: the answer (title, channel, length and every file there is) goes into a small file, and the files are
     * taken from that. Sharp videos come as two files, picture and sound, which are joined on the phone (Join).
     */
    private void fetch(String url, Job job) throws Exception {
        final String vid = job.id;
        final File dir = Downloads.dir(this);
        YoutubeDLRequest ask = new YoutubeDLRequest(url);
        ask.addOption("--no-playlist");
        ask.addOption("--dump-single-json");
        String said = YoutubeDL.getInstance().execute(ask, "dl-" + vid, false, null).getOut();
        if (job.cancelled) return;
        int from = said.indexOf('{');
        if (from < 0) throw new Exception("nothing was said about this video");
        said = said.substring(from);
        JSONObject info = new JSONObject(said);
        if (info.optBoolean("is_live", false)) throw new Exception("ERROR: a live video cannot be downloaded");
        job.title = info.optString("title", job.music ? "Song" : "Video");
        job.channel = info.optString("channel", info.optString("uploader", "")).replaceFirst(" - Topic$", "");
        job.seconds = Math.round(info.optDouble("duration", 0));
        tell(job, 0);
        String pic = savePicture(vid, info.optString("thumbnail", ""));

        File notes = new File(dir, vid + ".info");
        try (java.io.FileOutputStream out = new java.io.FileOutputStream(notes)) {
            out.write(said.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        }
        boolean sound = job.music || "sound".equals(job.quality);
        DownloadPick pick = DownloadPick.of(info, sound ? 0 : Integer.parseInt(job.quality));
        File done;
        if (pick.video != null && pick.audio != null) {
            double vb = Pull.size(pick.video), ab = Pull.size(pick.audio), share = vb > 0 && ab > 0 ? vb / (vb + ab) : 0.9;
            File v = part(notes, job, pick.video, "v", 0, share * 0.98), a = part(notes, job, pick.audio, "a", share * 0.98, (1 - share) * 0.98);
            if (job.cancelled) return;
            done = new File(dir, vid + ".mp4");
            Join.join(v, a, done);
            v.delete();
            a.delete();
        } else {
            JSONObject one = pick.video != null ? pick.video : pick.audio;
            File f = one != null ? part(notes, job, one, sound ? "s" : "o", 0, 1)
                    : slowly(notes, job, sound ? "bestaudio[ext=m4a]/bestaudio/best" : "18/best[ext=mp4][height<=720]/best", sound ? "s" : "o", 0, 1);
            if (job.cancelled) return;
            String n = f.getName();
            done = new File(dir, vid + n.substring(n.lastIndexOf('.')));
            if (!f.renameTo(done)) done = f;
        }
        notes.delete();
        if (job.cancelled) return;
        Downloads.add(this, vid, job.title, done.getName(), pic, job.music, job.channel, job.seconds, sound ? "Sound" : pick.lines > 0 ? pick.lines + "p" : "");
    }

    private void progress(Job job, double whole) {
        int p = Math.max(0, Math.min(100, (int) Math.round(100 * whole)));
        if (p == job.percent) return;
        job.percent = p;
        tell(job, p);
    }

    /** One file, in pieces side by side; its part of the whole goes from "at" to "at + share". The slow way when YouTube refuses that. */
    private File part(File notes, final Job job, JSONObject format, String as, final double at, final double share) throws Exception {
        File f = new File(Downloads.dir(this), job.id + "." + as + "." + format.optString("ext", "mp4"));
        try {
            return Pull.get(format, f, (done, all) -> {
                progress(job, at + share * done / all);
                return !job.cancelled;
            }) ? f : null;
        } catch (Exception e) {
            f.delete();
            if (job.cancelled) return null;
            return slowly(notes, job, format.optString("format_id"), as, at, share);
        }
    }

    private File slowly(File notes, final Job job, String format, String as, final double at, final double share) throws Exception {
        final File dir = Downloads.dir(this);
        YoutubeDLRequest req = new YoutubeDLRequest(java.util.Collections.emptyList());
        req.addOption("--load-info-json", notes.getAbsolutePath());
        req.addOption("--no-mtime");
        req.addOption("-f", format);
        req.addOption("-o", dir.getAbsolutePath() + "/" + job.id + "." + as + ".%(ext)s");
        YoutubeDL.getInstance().execute(req, "dl-" + job.id, false, (progress, eta, line) -> {
            if (progress < 0) return kotlin.Unit.INSTANCE;
            progress(job, at + share * Math.min(100, progress) / 100);
            return kotlin.Unit.INSTANCE;
        });
        if (job.cancelled) return null;
        File[] files = dir.listFiles((d, name) -> name.startsWith(job.id + "." + as + ".") && !name.endsWith(".part") && !name.endsWith(".ytdl"));
        if (files == null || files.length == 0) throw new Exception("no file was made");
        return files[0];
    }

    /** The video's picture, kept on the phone. With "Cover skin" or "No nudity" on, the kept copy is the covered one. */
    private String savePicture(String vid, String theirs) {
        for (String u : new String[] {"https://i.ytimg.com/vi/" + vid + "/hq720.jpg", "https://i.ytimg.com/vi/" + vid + "/mqdefault.jpg"}) {
            try {
                java.net.HttpURLConnection con = (java.net.HttpURLConnection) new java.net.URL(u).openConnection();
                con.setConnectTimeout(8000);
                con.setReadTimeout(12000);
                if (con.getResponseCode() != 200) continue;
                java.io.ByteArrayOutputStream all = new java.io.ByteArrayOutputStream();
                try (java.io.InputStream in = con.getInputStream()) {
                    byte[] b = new byte[16384];
                    for (int n; (n = in.read(b)) > 0 && all.size() < 4 * 1024 * 1024; ) all.write(b, 0, n);
                }
                byte[] raw = all.toByteArray();
                JSONObject p = new JSONObject(Agent.prefs(this).getString("policy", "{}"));
                String guard = p.optString("pictureGuard", "off");
                if ("skin".equals(guard) || "nudity".equals(guard)) {
                    byte[] covered = new ProxyPictureFilter(getApplicationContext(), guard, p.optString("skinWho", "all"), p.optString("pictureRemove", "nudity")).filter(raw);
                    if (covered != null) raw = covered;
                }
                android.graphics.BitmapFactory.Options o = new android.graphics.BitmapFactory.Options();
                o.inSampleSize = u.endsWith("hq720.jpg") ? 2 : 1;
                android.graphics.Bitmap b = android.graphics.BitmapFactory.decodeByteArray(raw, 0, raw.length, o);
                if (b == null) continue;
                try (java.io.FileOutputStream out = new java.io.FileOutputStream(Downloads.picture(this, vid))) {
                    b.compress(android.graphics.Bitmap.CompressFormat.JPEG, 86, out);
                }
                YtUi.forget(vid);
                return "https://i.ytimg.com/vi/" + vid + "/mqdefault.jpg";
            } catch (Exception ignored) {
                // the next one, or no picture
            }
        }
        return theirs;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
