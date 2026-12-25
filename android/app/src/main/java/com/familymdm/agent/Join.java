package com.familymdm.agent;

import android.media.MediaCodec;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.media.MediaMuxer;

import java.io.File;
import java.nio.ByteBuffer;

/** Puts a picture file and a sound file together as one mp4, with Android's own tools (nothing is converted, so it takes a second or two). */
final class Join {
    private Join() {}

    static void join(File video, File audio, File out) throws Exception {
        MediaExtractor v = new MediaExtractor(), a = new MediaExtractor();
        MediaMuxer m = null;
        File part = new File(out.getPath() + ".part");
        boolean ok = false;
        try {
            v.setDataSource(video.getAbsolutePath());
            a.setDataSource(audio.getAbsolutePath());
            m = new MediaMuxer(part.getAbsolutePath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
            MediaFormat vf = track(v, "video/"), af = track(a, "audio/");
            int vt = m.addTrack(vf), at = m.addTrack(af);
            if (vf.containsKey(MediaFormat.KEY_ROTATION)) m.setOrientationHint(vf.getInteger(MediaFormat.KEY_ROTATION));
            m.start();
            int room = Math.max(2 * 1024 * 1024, Math.max(max(vf), max(af)));
            ByteBuffer b = ByteBuffer.allocateDirect(room);
            MediaCodec.BufferInfo i = new MediaCodec.BufferInfo();
            // Whatever comes first goes first: the two stay side by side in the file, so it plays and jumps smoothly.
            while (true) {
                long tv = v.getSampleTime(), ta = a.getSampleTime();
                if (tv < 0 && ta < 0) break;
                boolean pic = ta < 0 || (tv >= 0 && tv <= ta);
                MediaExtractor x = pic ? v : a;
                b.clear();
                i.offset = 0;
                i.size = x.readSampleData(b, 0);
                if (i.size < 0) break;
                i.presentationTimeUs = Math.max(0, x.getSampleTime());
                i.flags = (x.getSampleFlags() & MediaExtractor.SAMPLE_FLAG_SYNC) != 0 ? MediaCodec.BUFFER_FLAG_KEY_FRAME : 0;
                m.writeSampleData(pic ? vt : at, b, i);
                x.advance();
            }
            m.stop();
            ok = true;
        } finally {
            v.release();
            a.release();
            if (m != null) try {
                m.release();
            } catch (Exception ignored) {
                // it never started
            }
            if (!ok) part.delete();
        }
        if (!part.renameTo(out)) throw new Exception("the joined file was not saved");
    }

    private static MediaFormat track(MediaExtractor x, String kind) throws Exception {
        for (int i = 0; i < x.getTrackCount(); i++) {
            MediaFormat f = x.getTrackFormat(i);
            String t = f.getString(MediaFormat.KEY_MIME);
            if (t != null && t.startsWith(kind)) {
                x.selectTrack(i);
                return f;
            }
        }
        throw new Exception("no " + kind + " in the file");
    }

    private static int max(MediaFormat f) {
        return f.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE) ? f.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE) : 0;
    }
}
