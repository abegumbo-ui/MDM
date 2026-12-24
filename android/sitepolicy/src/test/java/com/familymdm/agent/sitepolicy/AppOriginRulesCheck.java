package com.familymdm.agent.sitepolicy;

import static com.familymdm.agent.sitepolicy.AppOriginRules.CLOSED;
import static com.familymdm.agent.sitepolicy.AppOriginRules.EARLIER;
import static com.familymdm.agent.sitepolicy.AppOriginRules.KNOWN;
import static com.familymdm.agent.sitepolicy.AppOriginRules.LET;
import static com.familymdm.agent.sitepolicy.AppOriginRules.fromStore;
import static com.familymdm.agent.sitepolicy.AppOriginRules.state;

/** Plain checks for AppOriginRules. Run on a computer like ProxyRouteCheck. */
public class AppOriginRulesCheck {
    static int failures = 0;

    static void check(boolean ok, String what) {
        if (!ok) failures++;
        System.out.println((ok ? "ok:   " : "FAIL: ") + what);
    }

    public static void main(String[] args) {
        check(fromStore("com.android.vending", true, false, false), "from Google Play");
        check(fromStore("com.sec.android.app.samsungapps", true, false, false), "from the Galaxy Store, a part of the phone");
        check(fromStore("com.familymdm.agent", false, true, false), "sent from the dashboard");
        check(!fromStore("com.familymdm.agent", false, true, true), "a file somebody opened, that the parent said yes to, is still a file");
        check(!fromStore("com.google.android.packageinstaller", true, false, false), "a file opened on the phone");
        check(!fromStore("com.android.shell", true, false, false), "put on from a computer, whatever store it names");
        check(!fromStore("com.sec.android.easyMover", true, false, false), "copied from another phone");
        check(!fromStore("org.fdroid.fdroid", false, false, false), "an app that brings apps, itself from a file");
        check(!fromStore(null, false, false, false), "nobody knows");

        // A browser built at home and called "Calculator".
        check(state(false, "kid", null, false, "f1", null, null) == CLOSED, "home-made app: no internet");
        check(state(false, "kid", null, false, "f1", null, "f1") == LET, "the parent let this version online");
        check(state(false, "kid", null, false, "f2", null, "f1") == CLOSED, "he changes it and puts the new version on: closed again");
        check(state(false, "kid", null, false, "f2", "kid", null) == LET, "the parent let every version of it online");
        check(state(false, "kid2", null, false, "f3", "kid", null) == CLOSED, "another app under the same name: closed");
        check(state(false, "kid", "store", true, "f1", null, null) == CLOSED, "his own app under the name of one that came from Play: closed");

        check(state(true, "wa", null, false, "f", null, null) == KNOWN, "from a store");
        check(state(false, "wa", "wa", true, "f9", null, null) == KNOWN, "the store's app updated from a file by its own maker");
        check(state(false, "mod", "mod", false, "f5", null, null) == EARLIER, "a file that was on the phone before: keeps working, its updates too");
        check(state(false, null, null, false, null, null, null) == CLOSED, "nothing could be read: closed");
        System.out.println(failures == 0 ? "ALL OK" : failures + " FAILED");
        if (failures > 0) System.exit(1);
    }
}
