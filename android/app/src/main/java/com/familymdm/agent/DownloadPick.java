package com.familymdm.agent;

import org.json.JSONArray;
import org.json.JSONObject;

/** Which of YouTube's files to take: the sharpest picture up to the chosen number of lines that every phone plays (H.264), and its sound. */
final class DownloadPick {
    JSONObject video, audio;
    int lines;

    private DownloadPick() {}

    /** upTo 0 = only the sound. */
    static DownloadPick of(JSONObject info, int upTo) {
        DownloadPick p = new DownloadPick();
        JSONArray all = info.optJSONArray("formats");
        double best = -1, bestSound = -1e9;
        JSONObject whole = null; // picture and sound in one file
        int wholeLines = 0;
        for (int i = 0; all != null && i < all.length(); i++) {
            JSONObject f = all.optJSONObject(i);
            if (f == null || !f.optString("protocol", "https").startsWith("http")) continue;
            String v = f.optString("vcodec", "none"), a = f.optString("acodec", "none"), ext = f.optString("ext");
            double rate = f.optDouble("tbr", 0);
            if (Double.isNaN(rate)) rate = 0;
            boolean fast = f.optDouble("fps", 30) > 31; // 60 pictures a second is nearly twice the size: only when there is nothing else
            int w = f.optInt("width", 0), h = f.optInt("height", 0), side = w > 0 && h > 0 ? Math.min(w, h) : h; // a Short stands upright: 720p is its width
            boolean pic = v.startsWith("avc1"), snd = a.startsWith("mp4a");
            if (pic && snd && "mp4".equals(ext) && side <= Math.max(upTo, 360) && side > wholeLines) {
                whole = f;
                wholeLines = side;
            } else if (pic && "none".equals(a) && "mp4".equals(ext) && side <= upTo && side * 100000.0 + (fast ? 0 : 50000) + rate > best) {
                best = side * 100000.0 + (fast ? 0 : 50000) + rate;
                p.video = f;
                p.lines = side;
            } else if (snd && "none".equals(v) && "m4a".equals(ext)) {
                // The language the video was made in, not a translated voice; two channels, not a cinema's six; then the best sound.
                double worth = f.optInt("language_preference", 0) * 100000.0 + (f.optInt("audio_channels", 2) > 2 ? -50000 : 0) + (f.optString("format_id").contains("drc") ? -1000 : 0) + rate;
                if (worth > bestSound) {
                    bestSound = worth;
                    p.audio = f;
                }
            }
        }
        if (upTo > 0 && whole != null && (p.video == null || p.audio == null || wholeLines >= p.lines)) { // no joining needed
            p.video = whole;
            p.audio = null;
            p.lines = wholeLines;
        } else if (upTo > 0 && (p.video == null || p.audio == null)) {
            p.video = null;
            p.audio = null;
            p.lines = 0;
        }
        return p;
    }
}
