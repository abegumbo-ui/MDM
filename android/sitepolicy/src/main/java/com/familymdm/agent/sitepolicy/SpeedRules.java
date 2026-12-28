package com.familymdm.agent.sitepolicy;

/**
 * When is a phone riding in something, and when is it going faster than the parent's limit? Fed with positions, no Android in
 * here. One wrong GPS reading must never make an alert: the speed has to stay over the limit for several readings in a row.
 */
public final class SpeedRules {
    /** Faster than anyone runs or cycles for long, in metres per second (about 15 mph). */
    public static final double RIDING = 6.7;
    private static final double MPH = 0.44704;
    private static final double TOO_FAST_FOR_A_CAR = 67; // 150 mph: a plane, or a wrong reading
    private static final int READINGS = 3;
    private static final long FOR_MS = 8_000, GAP_MS = 30_000, AGAIN_MS = 15 * 60_000L;

    private int inRow, told;
    private long since, last, toldAt;

    /** Two rough positions: did the phone ride from one to the other? What the positions may be off by is taken off first. */
    public static boolean riding(double meters, double accuracyA, double accuracyB, long ms) {
        if (ms < 15_000 || ms > 15 * 60_000L) return false;
        double sure = meters - accuracyA - accuracyB;
        return sure >= 200 && sure / (ms / 1000.0) >= RIDING;
    }

    /** The speed between two exact positions, or -1 when they are too close in time, or too far apart, to say. */
    public static double between(double meters, long ms) {
        return ms < 1_000 || ms > GAP_MS ? -1 : meters / (ms / 1000.0);
    }

    public static int mph(double metresPerSecond) {
        return (int) Math.round(metresPerSecond / MPH);
    }

    /**
     * One exact reading. Returns the speed in mph when the parent should be told now, else 0: once when it starts, and again in
     * the same drive only when it is 10 mph worse or a quarter of an hour later.
     */
    public int add(double metresPerSecond, double accuracy, long at, int limit) {
        if (limit <= 0 || metresPerSecond < 0 || metresPerSecond > TOO_FAST_FOR_A_CAR || accuracy > 60) return 0;
        int mph = mph(metresPerSecond);
        if (mph <= limit) {
            inRow = 0;
            last = at;
            return 0;
        }
        if (inRow == 0 || at - last > GAP_MS || at < last) {
            inRow = 0;
            since = at;
        }
        inRow++;
        last = at;
        if (inRow < READINGS || at - since < FOR_MS) return 0;
        if (told > 0 && at >= toldAt && at - toldAt < AGAIN_MS && mph < told + 10) return 0;
        told = mph;
        toldAt = at;
        return mph;
    }
}
