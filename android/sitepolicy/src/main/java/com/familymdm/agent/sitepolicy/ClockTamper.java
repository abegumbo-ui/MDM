package com.familymdm.agent.sitepolicy;

/**
 * Detect when someone changes the phone's clock to get around time limits. Saves a reference point
 * (wall clock minus uptime) on each boot; if it drifts by more than 2 minutes, the clock was moved.
 * Pure Java, checked on a computer (ClockTamperCheck).
 */
public final class ClockTamper {
    private ClockTamper() {}

    public static final long MAX_DRIFT_MS = 120_000;

    public static final class Anchor {
        public final int bootCount;
        public final long offsetMs;

        public Anchor(int bootCount, long offsetMs) {
            this.bootCount = bootCount;
            this.offsetMs = offsetMs;
        }
    }

    public static Anchor anchor(int bootCount, long wallTimeMs, long elapsedRealtimeMs) {
        return new Anchor(bootCount, wallTimeMs - elapsedRealtimeMs);
    }

    public static boolean tampered(Anchor saved, int currentBootCount, long currentWallMs, long currentElapsedMs) {
        if (saved == null) return false;
        if (saved.bootCount >= 0 && currentBootCount >= 0 && saved.bootCount != currentBootCount) return false;
        long currentOffset = currentWallMs - currentElapsedMs;
        return Math.abs(currentOffset - saved.offsetMs) > MAX_DRIFT_MS;
    }

    public static String serialize(Anchor a) {
        if (a == null) return "";
        return "1|" + a.bootCount + "|" + a.offsetMs;
    }

    public static Anchor deserialize(String s) {
        if (s == null || s.isEmpty()) return null;
        String[] parts = s.split("\\|");
        if (parts.length != 3 || !"1".equals(parts[0])) return null;
        try {
            return new Anchor(Integer.parseInt(parts[1]), Long.parseLong(parts[2]));
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
