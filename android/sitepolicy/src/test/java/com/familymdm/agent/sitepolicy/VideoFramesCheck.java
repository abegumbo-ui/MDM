package com.familymdm.agent.sitepolicy;

public final class VideoFramesCheck {
    public static void main(String[] a) {
        ok(VideoFrames.at(0).length == 1 && VideoFrames.at(-5)[0] == 0, "a length that is not known: the start");
        ok(VideoFrames.at(1000).length == 1 && VideoFrames.at(1000)[0] == 500, "a second: its middle");
        ok(VideoFrames.at(9000).length == 3 && VideoFrames.at(9000)[0] == 1500, "short: three, not the first moment");
        ok(VideoFrames.at(60_000).length == 6, "a minute: six");
        ok(VideoFrames.at(7_200_000).length == 12, "a film: no more than twelve");
        for (long ms : new long[]{1, 1500, 45_000, 7_200_000}) {
            long before = -1;
            for (long t : VideoFrames.at(ms)) {
                ok(t > before && t < ms || ms == 1, "in order and inside the video");
                before = t;
            }
        }
        System.out.println("VideoFramesCheck: all good");
    }

    private static void ok(boolean b, String what) {
        if (!b) throw new AssertionError(what);
    }
}
