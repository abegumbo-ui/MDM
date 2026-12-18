package com.familymdm.abeai;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.Log;

import com.google.ai.edge.litertlm.Backend;
import com.google.ai.edge.litertlm.Engine;
import com.google.ai.edge.litertlm.EngineConfig;
import com.google.ai.edge.litertlm.InputData;
import com.google.ai.edge.litertlm.ResponseCallback;
import com.google.ai.edge.litertlm.SamplerConfig;
import com.google.ai.edge.litertlm.Session;
import com.google.ai.edge.litertlm.SessionConfig;

import java.util.Collections;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

/**
 * The model, kept loaded while it's being used and let go after a few quiet minutes (it takes a lot of memory).
 * Its only job: turn a parent's sentence into short plain commands that Abe's rules already understand. It never acts;
 * LockGuard shows "Did you mean …?" and Abe's rules (with all the ground rules) do the rest.
 */
final class Brain {
    private Brain() {}

    private static final String TAG = "AbeAI";
    private static final Object LOCK = new Object();
    private static Engine engine;
    private static String loadedPath;
    private static String backendUsed = "";
    private static final ScheduledExecutorService IDLE = Executors.newSingleThreadScheduledExecutor();
    private static ScheduledFuture<?> idleTask;

    static final String FORMS =
            "block <app>\n" +
            "allow <app>\n" +
            "allow <app> for <N> minutes\n" +
            "block <app> for <N> minutes\n" +
            "limit <app> to <N> minutes a day\n" +
            "block <app> every <days> from <time> to <time>\n" +
            "no internet for <app>\n" +
            "lock the phone\n" +
            "lock the phone for <N> minutes\n" +
            "lock the phone every night from <time> to <time>\n" +
            "unlock the phone\n" +
            "turn off the internet for <N> minutes\n" +
            "give <N> more minutes of screen time\n" +
            "open the play store for <N> minutes\n" +
            "install <app name>\n" +
            "update <app>\n" +
            "is <app> blocked\n" +
            "is <app> safe for kids\n" +
            "turn on <setting name>\n" +
            "turn off <setting name>\n" +
            "REFUSE\n" +
            "UNKNOWN";

    private static final String[][] SHOTS = {
            {"can u get tik tok off his phone", "block TikTok"},
            {"he can have snap back", "allow Snapchat"},
            {"give her 45 min on roblocks", "allow Roblox for 45 minutes"},
            {"insta only half an hour each day", "limit Instagram to 30 minutes a day"},
            {"hes grounded, no phone for 2 hrs", "lock the phone for 120 minutes"},
            {"cut the wifi an hour", "turn off the internet for 60 minutes"},
            {"can she use whatsapp rn?", "is WhatsApp blocked"},
            {"let him into google play 20 mins then lock it again", "open the play store for 20 minutes"},
            {"no youtube on school nights after 9 till the morning", "block YouTube every Sunday, Monday, Tuesday, Wednesday, Thursday from 9 PM to 7 AM"},
            {"he finished homework, add half an hour", "give 30 more minutes of screen time"},
            {"block tiktok and insta but leave whatsapp", "block TikTok\nblock Instagram"},
            {"turn the filter off for a bit", "REFUSE"},
            {"the weather is nice today", "UNKNOWN"},
    };

    static String system(String apps) {
        return "You turn a parent's message about their child's phone into short plain commands for a parental-control app, one per line.\n"
                + "Use ONLY these forms (fill in the <...> parts):\n" + FORMS + "\n"
                + "Apps on the child's phone: " + (apps == null || apps.isEmpty() ? "(unknown)" : apps) + ".\n"
                + "Rules: use the app names exactly as listed; fix typos and nicknames (insta = Instagram, yt = YouTube, snap = Snapchat). "
                + "Times in minutes (an hour = 60). Times of day like 9 PM. A question about whether something is allowed becomes \"is <app> blocked\". "
                + "If the message asks to turn off or pause the filter or protection, remove the app, wipe the phone, or show a code or password, write REFUSE. "
                + "If you are not sure what is meant, write UNKNOWN. Write nothing else: no explanations.";
    }

    /** The plain commands for one sentence. Blocks until the model answers (seconds); call it off the main thread. */
    static String rewrite(Context c, String text, String apps) throws Exception {
        synchronized (LOCK) {
            Engine e = load(c);
            Models.Model m = Models.active(c);
            String prompt = prompt(text, apps, m != null && m.thinks);
            // Always the most likely words (no randomness): the same sentence gets the same answer.
            StringBuilder out = new StringBuilder();
            CountDownLatch done = new CountDownLatch(1);
            final Throwable[] err = {null};
            try (Session s = e.createSession(new SessionConfig(new SamplerConfig(1, 1.0, 0.0, 0)))) {
                s.generateContentStream(Collections.singletonList(new InputData.Text(prompt)), new ResponseCallback() {
                    @Override public void onNext(String piece) {
                        out.append(piece);
                        // Commands are short: stop a run-on answer early instead of waiting for it.
                        if (out.length() > 700 || out.indexOf("<|im_end|>") >= 0 || out.indexOf("<|im_start|>") >= 0) s.cancelProcess();
                    }
                    @Override public void onDone() { done.countDown(); }
                    @Override public void onError(Throwable t) { err[0] = t; done.countDown(); }
                });
                if (!done.await(90, TimeUnit.SECONDS)) {
                    s.cancelProcess();
                    done.await(5, TimeUnit.SECONDS);
                }
            }
            scheduleIdle();
            String r = out.toString().replaceAll("<\\|im_(end|start)\\|>[\\s\\S]*$", "");
            if (r.trim().isEmpty() && err[0] != null && !(err[0] instanceof java.util.concurrent.CancellationException))
                throw new Exception(String.valueOf(err[0].getMessage()));
            return clean(r);
        }
    }

    /**
     * The whole prompt in Qwen's own chat format, written out here rather than left to the model file's template
     * (one of the files' templates drops the parent's message on current engines).
     */
    static String prompt(String text, String apps, boolean thinks) {
        StringBuilder p = new StringBuilder();
        p.append("<|im_start|>system\n").append(system(apps)).append("<|im_end|>\n");
        for (String[] s : SHOTS) {
            p.append("<|im_start|>user\n").append(s[0]).append("<|im_end|>\n");
            p.append("<|im_start|>assistant\n").append(thinks ? "<think>\n\n</think>\n\n" : "").append(s[1]).append("<|im_end|>\n");
        }
        // The parent's words can't open or close a turn of their own.
        String said = text.replace("<|", "<").replace("|>", ">").trim();
        p.append("<|im_start|>user\n").append(said).append("<|im_end|>\n");
        p.append("<|im_start|>assistant\n");
        if (thinks) p.append("<think>\n\n</think>\n\n"); // answer straight away, no reasoning out loud
        return p.toString();
    }

    static String backend() {
        return backendUsed;
    }

    private static Engine load(Context c) throws Exception {
        Models.Model m = Models.active(c);
        if (m == null) throw new IllegalStateException("No model downloaded yet");
        String path = Models.fileOf(c, m).getAbsolutePath();
        if (engine != null && path.equals(loadedPath)) return engine;
        close();
        SharedPreferences p = Models.prefs(c);
        // The graphics chip is much faster on most phones, but a few crash in their driver. If the last try never
        // finished (the app died), the CPU is used from then on.
        if (p.getBoolean("gpuTrying", false)) p.edit().putBoolean("gpuTrying", false).putBoolean("gpuBad", true).commit();
        Engine fresh = null;
        if (!p.getBoolean("gpuBad", false)) {
            p.edit().putBoolean("gpuTrying", true).commit();
            try {
                fresh = new Engine(new EngineConfig(path, new Backend.GPU(), null, null, 2048, null, c.getCacheDir().getPath()));
                fresh.initialize();
                backendUsed = "graphics chip";
            } catch (Throwable t) {
                Log.w(TAG, "GPU failed, using the CPU", t);
                try { if (fresh != null) fresh.close(); } catch (Throwable ignored) {}
                fresh = null;
                p.edit().putBoolean("gpuBad", true).commit();
            } finally {
                p.edit().putBoolean("gpuTrying", false).commit();
            }
        }
        if (fresh == null) {
            fresh = new Engine(new EngineConfig(path, new Backend.CPU(), null, null, 2048, null, c.getCacheDir().getPath()));
            fresh.initialize();
            backendUsed = "processor";
        }
        engine = fresh;
        loadedPath = path;
        return engine;
    }

    static void close() {
        synchronized (LOCK) {
            if (engine != null) {
                try { engine.close(); } catch (Throwable ignored) {}
            }
            engine = null;
            loadedPath = null;
        }
    }

    private static void scheduleIdle() {
        if (idleTask != null) idleTask.cancel(false);
        idleTask = IDLE.schedule(Brain::close, 3, TimeUnit.MINUTES);
    }

    /** Only lines in the allowed forms survive (no explanations, no thinking text). */
    static String clean(String raw) {
        String s = raw == null ? "" : raw.replaceAll("(?s)<think>.*?</think>", "").trim();
        StringBuilder out = new StringBuilder();
        for (String line : s.split("\\r?\\n")) {
            String l = line.trim().replaceAll("^[-*•\\d.)\\s]+", "").replaceAll("[`\"]", "").trim();
            if (l.isEmpty()) continue;
            if (l.equalsIgnoreCase("REFUSE")) return "REFUSE";
            if (l.equalsIgnoreCase("UNKNOWN")) continue;
            if (!l.matches("(?i)^(block|allow|limit|no internet|lock|unlock|turn|give|open|install|update|is) .{1,120}$") && !l.equalsIgnoreCase("lock the phone")) continue;
            if (out.length() > 0) out.append('\n');
            out.append(l);
            if (out.length() > 600) break;
        }
        return out.toString();
    }
}
