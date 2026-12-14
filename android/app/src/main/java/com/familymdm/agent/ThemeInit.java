package com.familymdm.agent;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.net.Uri;

/** Runs as the app starts (before any screen opens) to switch on the chosen look for every LockGuard screen (Theme.install).
 * A provider because the app's Application class belongs to the bundled browser library. Holds no data. */
public final class ThemeInit extends ContentProvider {
    @Override
    public boolean onCreate() {
        try {
            Theme.install(getContext());
        } catch (Throwable ignored) {
            // A look that can't be applied must never stop the app from starting.
        }
        return true;
    }

    @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) { return null; }
    @Override public String getType(Uri u) { return null; }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
