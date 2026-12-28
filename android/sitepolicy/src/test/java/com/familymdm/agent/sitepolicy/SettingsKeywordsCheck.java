package com.familymdm.agent.sitepolicy;

import org.junit.Test;
import static org.junit.Assert.*;

public class SettingsKeywordsCheck {
    @Test public void english() {
        assertTrue(SettingsKeywords.dangerous("accessibility", false));
        assertTrue(SettingsKeywords.dangerous("Factory Reset", false));
        assertTrue(SettingsKeywords.dangerous("open developer options", false));
        assertTrue(SettingsKeywords.dangerous("usb debugging", false));
    }

    @Test public void hebrew() {
        assertTrue(SettingsKeywords.dangerous("\u05e0\u05d2\u05d9\u05e9\u05d5\u05ea", false));
        assertTrue(SettingsKeywords.dangerous("\u05d0\u05d9\u05e4\u05d5\u05e1 \u05d4\u05de\u05db\u05e9\u05d9\u05e8", false));
    }

    @Test public void safe() {
        assertFalse(SettingsKeywords.dangerous("display", false));
        assertFalse(SettingsKeywords.dangerous("wifi", false));
        assertFalse(SettingsKeywords.dangerous("", false));
        assertFalse(SettingsKeywords.dangerous(null, false));
    }

    @Test public void hotspot() {
        assertFalse(SettingsKeywords.dangerous("hotspot", false));
        assertTrue(SettingsKeywords.dangerous("hotspot", true));
        assertTrue(SettingsKeywords.dangerous("tethering settings", true));
    }
}
