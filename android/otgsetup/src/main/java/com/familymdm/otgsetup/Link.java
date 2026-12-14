package com.familymdm.otgsetup;

import java.io.File;

/**
 * A connection to the phone being set up, whichever way it was made: the USB cable (UsbLink) or wireless debugging
 * over Wi-Fi (WifiLink). The setup steps in OtgSetup only ever use these four things, so they are the same either way.
 */
interface Link {
    /** Runs a shell command on that phone and returns what it printed. */
    String shell(String cmd) throws Exception;

    /** Installs an app on that phone by streaming the file to "cmd package install" and returns what it answered. */
    String install(File apk) throws Exception;

    /** A name for that phone that stays the same between runs, to remember what was switched off on it. */
    String key() throws Exception;

    /** "the cable" or "Wi-Fi": for the messages. */
    String how();

    void close();

    /** Makes the connection (asking the person to allow it where needed). */
    interface Opener {
        Link open(OtgSetup.Log log) throws Exception;
    }
}
