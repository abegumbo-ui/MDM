package com.familymdm.agent.sitepolicy;

import org.junit.Test;
import static org.junit.Assert.*;

public class StoreGuardCheck {
    @Test public void prices() {
        assertTrue(StoreGuard.isPrice("$4.99"));
        assertTrue(StoreGuard.isPrice("\u20aa29.90"));
        assertTrue(StoreGuard.isPrice("9.99\u20ac"));
        assertTrue(StoreGuard.isPrice("\u00a33.49"));
        assertFalse(StoreGuard.isPrice("Free"));
        assertFalse(StoreGuard.isPrice("Install"));
        assertFalse(StoreGuard.isPrice(null));
    }

    @Test public void installButtons() {
        assertTrue(StoreGuard.isInstallButton("Install"));
        assertTrue(StoreGuard.isInstallButton("Update"));
        assertTrue(StoreGuard.isInstallButton("Free"));
        assertFalse(StoreGuard.isInstallButton("Open"));
        assertFalse(StoreGuard.isInstallButton("Uninstall"));
    }

    @Test public void dangerous() {
        assertTrue(StoreGuard.isDangerous("Buy $9.99"));
        assertTrue(StoreGuard.isDangerous("Subscribe for $4.99/mo"));
        assertTrue(StoreGuard.isDangerous("Sign in"));
        assertFalse(StoreGuard.isDangerous("Install"));
    }

    @Test public void verdictNoInstall() {
        assertEquals("install", StoreGuard.verdict("Install", "noInstall"));
        assertEquals("install", StoreGuard.verdict("Update", "noInstall"));
        assertEquals("paid", StoreGuard.verdict("$4.99", "noInstall"));
        assertNull(StoreGuard.verdict("Open", "noInstall"));
    }

    @Test public void verdictNoPaid() {
        assertNull(StoreGuard.verdict("Install", "noPaid"));
        assertEquals("paid", StoreGuard.verdict("$4.99", "noPaid"));
        assertEquals("paid", StoreGuard.verdict("Buy", "noPaid"));
    }

    @Test public void verdictOpen() {
        assertNull(StoreGuard.verdict("Install", "open"));
        assertNull(StoreGuard.verdict("$4.99", "open"));
    }
}
