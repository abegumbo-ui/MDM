package com.familymdm.agent.sitepolicy;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/**
 * Where an app came from, and whether it may use the internet because of that. An app from an app store is known. One put on from a file
 * can be anything: a browser somebody built at home, under any name, that ignores the filter, carries its own certificate and throws the
 * picture covers away. No list of browsers finds that one, so it goes the other way around: an app from a file has no internet until the
 * parent says it may.
 *
 * Plain functions so they are checked on a computer. See AppOriginRulesCheck.
 */
public final class AppOriginRules {
    private AppOriginRules() {}

    /** Came from an app store, or with the phone, or through LockGuard. */
    public static final int KNOWN = 0;
    /** From a file, but on the phone since before LockGuard looked at this: it keeps working. */
    public static final int EARLIER = 1;
    /** From a file, and the parent let it online. */
    public static final int LET = 2;
    /** From a file: no internet. */
    public static final int CLOSED = 3;

    /** Parts of a phone that put on whatever file they are given: that they did it says nothing about where the file came from. */
    private static final Set<String> HANDS = new HashSet<>(Arrays.asList(
            "com.android.packageinstaller", "com.google.android.packageinstaller", "com.samsung.android.packageinstaller", "com.miui.packageinstaller",
            "com.oplus.packageinstaller", "com.coloros.packageinstaller", "com.vivo.packageinstaller", "com.huawei.packageinstaller",
            "com.android.shell", // from a computer
            "com.sec.android.easyMover", "com.google.android.apps.restore", "com.samsung.android.smartswitchassistant", // copied from another phone
            "com.sec.android.app.myfiles", "com.google.android.apps.nbu.files", "com.android.documentsui", "com.google.android.documentsui",
            "com.android.bluetooth", "com.android.nfc", "com.android.chrome", "com.sec.android.app.sbrowser", "com.android.providers.downloads.ui"));

    /**
     * Did an app store (or another part of the phone that only brings its own apps) put it on?
     *
     * @param by        who really put it on, as Android noted it (not the name the installer gave itself, which can be made up); null if not known
     * @param bySystem  that one came with the phone
     * @param byUs      it was LockGuard: from the dashboard, from its own store, or an update it fetched from Google Play
     * @param heldFile  LockGuard put it on, but only because the parent said yes to a file somebody opened on the phone
     */
    public static boolean fromStore(String by, boolean bySystem, boolean byUs, boolean heldFile) {
        if (byUs) return !heldFile;
        if (by == null) return false;
        if ("com.android.vending".equals(by)) return true;
        return bySystem && !HANDS.contains(by); // the maker's own store, the carrier's
    }

    /**
     * @param store    fromStore above, or the phone's own part, or signed with LockGuard's own key
     * @param signer   who made it (its signature)
     * @param was      the signature written down for this name earlier, null if none
     * @param wasStore that note says it came from a store (false: it was here from a file before this began)
     * @param file     which file it is, exactly
     * @param letSigner the parent let every version from this maker online: the maker's signature; null if not
     * @param letFile   the parent let this one version online: its file; null if not
     */
    public static int state(boolean store, String signer, String was, boolean wasStore, String file, String letSigner, String letFile) {
        if (store) return KNOWN;
        // Signed by the same maker as the one from the store: the same app, updated from a file. Android only takes an update signed alike.
        if (signer != null && signer.equals(was)) return wasStore ? KNOWN : EARLIER;
        if (signer != null && signer.equals(letSigner)) return LET;
        if (file != null && file.equals(letFile)) return LET;
        return CLOSED;
    }
}
