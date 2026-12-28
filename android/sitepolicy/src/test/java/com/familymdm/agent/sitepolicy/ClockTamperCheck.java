package com.familymdm.agent.sitepolicy;

import org.junit.Test;
import static org.junit.Assert.*;

public class ClockTamperCheck {
    @Test public void normalClock() {
        ClockTamper.Anchor a = ClockTamper.anchor(5, 1_700_000_000_000L, 500_000L);
        assertFalse(ClockTamper.tampered(a, 5, 1_700_000_060_000L, 560_000L));
    }

    @Test public void movedForward() {
        ClockTamper.Anchor a = ClockTamper.anchor(5, 1_700_000_000_000L, 500_000L);
        assertTrue(ClockTamper.tampered(a, 5, 1_700_000_500_000L, 560_000L));
    }

    @Test public void movedBackward() {
        ClockTamper.Anchor a = ClockTamper.anchor(5, 1_700_000_000_000L, 500_000L);
        assertTrue(ClockTamper.tampered(a, 5, 1_699_999_500_000L, 560_000L));
    }

    @Test public void differentBoot() {
        ClockTamper.Anchor a = ClockTamper.anchor(5, 1_700_000_000_000L, 500_000L);
        assertFalse(ClockTamper.tampered(a, 6, 1_700_000_500_000L, 560_000L));
    }

    @Test public void withinTolerance() {
        ClockTamper.Anchor a = ClockTamper.anchor(5, 1_700_000_000_000L, 500_000L);
        assertFalse(ClockTamper.tampered(a, 5, 1_700_000_100_000L, 600_000L));
    }

    @Test public void serializeRoundTrip() {
        ClockTamper.Anchor a = new ClockTamper.Anchor(7, 1_699_999_500_000L);
        String s = ClockTamper.serialize(a);
        ClockTamper.Anchor b = ClockTamper.deserialize(s);
        assertNotNull(b);
        assertEquals(7, b.bootCount);
        assertEquals(1_699_999_500_000L, b.offsetMs);
    }

    @Test public void deserializeNull() {
        assertNull(ClockTamper.deserialize(null));
        assertNull(ClockTamper.deserialize(""));
        assertNull(ClockTamper.deserialize("bad"));
    }

    @Test public void nullAnchor() {
        assertFalse(ClockTamper.tampered(null, 5, 1_700_000_000_000L, 500_000L));
    }
}
