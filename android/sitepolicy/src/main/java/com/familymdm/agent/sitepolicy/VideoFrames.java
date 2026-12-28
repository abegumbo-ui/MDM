package com.familymdm.agent.sitepolicy;

/**
 * Which moments of a video are looked at by the photo check: one about every 10 seconds, at least 3 and at most 12, spread evenly
 * and never the very start (often black) or end. Pure Java, checked by VideoFramesCheck.
 */
public final class VideoFrames {
    private VideoFrames() {}

    public static long[] at(long ms) {
        if (ms <= 0) return new long[]{0};
        int n = ms < 1500 ? 1 : (int) Math.max(3, Math.min(12, ms / 10_000));
        long[] out = new long[n];
        for (int i = 0; i < n; i++) out[i] = ms * (2L * i + 1) / (2L * n);
        return out;
    }
}
