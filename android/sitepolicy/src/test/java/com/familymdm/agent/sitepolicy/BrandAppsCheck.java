package com.familymdm.agent.sitepolicy;

import org.junit.Test;
import static org.junit.Assert.*;

public class BrandAppsCheck {
    @Test public void samsungCalculator() {
        assertEquals("calculator", BrandApps.category("com.sec.android.app.popupcalculator"));
        assertEquals("samsung", BrandApps.brandOf("com.sec.android.app.popupcalculator"));
    }

    @Test public void xiaomiCamera() {
        assertEquals("camera", BrandApps.category("com.miui.camera"));
        assertEquals("xiaomi", BrandApps.brandOf("com.miui.camera"));
    }

    @Test public void allCalculators() {
        assertTrue(BrandApps.allInCategory("calculator").contains("com.sec.android.app.popupcalculator"));
        assertTrue(BrandApps.allInCategory("calculator").contains("com.miui.calculator"));
        assertTrue(BrandApps.allInCategory("calculator").contains("com.google.android.calculator"));
        assertTrue(BrandApps.allInCategory("calculator").size() >= 6);
    }

    @Test public void unknown() {
        assertNull(BrandApps.category("com.example.foo"));
        assertNull(BrandApps.brandOf("com.example.foo"));
        assertTrue(BrandApps.allInCategory("nonexistent").isEmpty());
    }

    @Test public void categoriesExist() {
        assertTrue(BrandApps.categories().contains("calculator"));
        assertTrue(BrandApps.categories().contains("camera"));
        assertTrue(BrandApps.categories().contains("gallery"));
        assertTrue(BrandApps.categories().contains("browser"));
    }
}
