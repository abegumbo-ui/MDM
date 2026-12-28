package com.familymdm.agent.sitepolicy;

import org.junit.Test;
import static org.junit.Assert.*;

public class ChromeSafeCheck {
    @Test public void alreadySafe() {
        assertNull(ChromeSafe.enforceSafe("https://www.google.com/search?q=test&safe=active"));
        assertNull(ChromeSafe.enforceSafe("https://www.google.co.il/search?safe=active&q=test"));
    }

    @Test public void needsSafe() {
        assertEquals("https://www.google.com/search?q=test&safe=active",
                ChromeSafe.enforceSafe("https://www.google.com/search?q=test"));
    }

    @Test public void replaceExisting() {
        assertEquals("https://www.google.com/search?q=test&safe=active&hl=en",
                ChromeSafe.enforceSafe("https://www.google.com/search?q=test&safe=off&hl=en"));
    }

    @Test public void countryDomains() {
        assertTrue(ChromeSafe.isGoogleSearch("https://www.google.co.il/search?q=hello"));
        assertTrue(ChromeSafe.isGoogleSearch("https://www.google.co.uk/search?q=test"));
        assertTrue(ChromeSafe.isGoogleSearch("https://google.de/search?q=test"));
    }

    @Test public void notGoogle() {
        assertFalse(ChromeSafe.isGoogleSearch("https://www.bing.com/search?q=test"));
        assertFalse(ChromeSafe.isGoogleSearch("https://www.google.com/maps"));
        assertNull(ChromeSafe.enforceSafe("https://www.bing.com/search?q=test"));
        assertNull(ChromeSafe.enforceSafe(null));
    }
}
