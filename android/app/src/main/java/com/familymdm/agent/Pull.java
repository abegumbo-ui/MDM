package com.familymdm.agent;

import org.json.JSONObject;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Iterator;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Fetches one of YouTube's files in pieces, several at the same time. YouTube holds every single connection back to about the speed the video
 * plays at, so one connection took minutes for what the line does in seconds.
 */
final class Pull {
    private Pull() {}

    interface Watch {
        /** done and all in bytes; false = stop. */
        boolean at(long done, long all);
    }

    private static final int PIECE = 1536 * 1024, SIDE_BY_SIDE = 6;

    /** How big the file is, as its address says itself (0 = it does not). */
    static long size(JSONObject format) {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("[?&]clen=(\\d+)").matcher(format.optString("url"));
        return m.find() ? Long.parseLong(m.group(1)) : format.optLong("filesize", 0);
    }

    /** True when it is all there, false when it was stopped. */
    static boolean get(final JSONObject format, final File out, final Watch watch) throws Exception {
        final long all = size(format);
        final String url = format.optString("url");
        if (all <= 0 || !url.startsWith("https://")) throw new IOException("size not known");
        final AtomicLong next = new AtomicLong(), done = new AtomicLong();
        final AtomicReference<Exception> wrong = new AtomicReference<>();
        final boolean[] stop = {false};
        try (RandomAccessFile f = new RandomAccessFile(out, "rw")) {
            f.setLength(all);
        }
        Thread[] hands = new Thread[(int) Math.min(SIDE_BY_SIDE, (all + PIECE - 1) / PIECE)];
        for (int i = 0; i < hands.length; i++) {
            hands[i] = new Thread(() -> {
                try (RandomAccessFile f = new RandomAccessFile(out, "rw")) {
                    long from;
                    while (!stop[0] && wrong.get() == null && (from = next.getAndAdd(PIECE)) < all)
                        piece(format, url, f, from, Math.min(all, from + PIECE) - 1, done, stop);
                } catch (Exception e) {
                    wrong.compareAndSet(null, e);
                }
            }, "pull-" + i);
            hands[i].start();
        }
        boolean alive = true;
        while (alive) {
            alive = false;
            for (Thread t : hands) {
                t.join(alive ? 1 : 200);
                alive |= t.isAlive();
            }
            if (!watch.at(done.get(), all)) stop[0] = true;
        }
        if (stop[0]) return false;
        if (wrong.get() != null) throw wrong.get();
        if (done.get() < all) throw new IOException("only " + done.get() + " of " + all);
        return true;
    }

    private static void piece(JSONObject format, String url, RandomAccessFile f, long from, long to, AtomicLong done, boolean[] stop) throws Exception {
        long at = from;
        for (int go = 0; ; go++) {
            HttpURLConnection con = null;
            try {
                con = (HttpURLConnection) new URL(url + "&range=" + at + "-" + to).openConnection();
                con.setConnectTimeout(10000);
                con.setReadTimeout(20000);
                JSONObject h = format.optJSONObject("http_headers");
                for (Iterator<String> k = h == null ? java.util.Collections.<String>emptyIterator() : h.keys(); k.hasNext(); ) {
                    String n = k.next();
                    if (!"accept-encoding".equalsIgnoreCase(n)) con.setRequestProperty(n, h.optString(n));
                }
                int code = con.getResponseCode();
                if (code != 200 && code != 206) throw new IOException("YouTube answered " + code);
                f.seek(at);
                byte[] b = new byte[65536];
                try (InputStream in = con.getInputStream()) {
                    for (int n; at <= to && (n = in.read(b, 0, (int) Math.min(b.length, to - at + 1))) > 0; ) {
                        if (stop[0]) return;
                        f.write(b, 0, n);
                        at += n;
                        done.addAndGet(n);
                    }
                }
                if (at > to) return;
                throw new IOException("cut off");
            } catch (IOException e) {
                if (go >= 9 || stop[0] || (e.getMessage() != null && e.getMessage().startsWith("YouTube answered") && go >= 2)) throw e; // a weak line drops a piece now and then
                Thread.sleep(Math.min(6000, 400L << go));
            } finally {
                if (con != null) con.disconnect();
            }
        }
    }
}
