package com.familymdm.agent;

import android.content.Context;

/**
 * What LockGuard knows about a site beyond the lists, for our own Browser (which is a part of LockGuard but does not go through its filter): the site's
 * name, the family servers, and the words on the page. Found by name from Guard.java, so the names here must stay.
 */
public final class BrowserHelp {
    private BrowserHelp() {}

    /** Is this an adult (or harmful) site that no list has? ask: also ask the family servers, which takes a blink (never on the screen's own thread). */
    public static boolean closed(Context c, String host, boolean ask) {
        if (host == null || !FamilyDns.judges(c, null, host)) return false;
        return com.familymdm.agent.sitepolicy.AdultName.says(host) || FamilyDns.known(host) || PageLook.known(c, host) || ask && FamilyDns.closes(c, host);
    }

    /** The words of the page that is shown now: true when they say it is an adult one (the site is closed from then on). */
    public static boolean words(Context c, String host, String title, String text) {
        return host != null && FamilyDns.judges(c, null, host) && new PageLook(c).words(host, title, text);
    }
}
