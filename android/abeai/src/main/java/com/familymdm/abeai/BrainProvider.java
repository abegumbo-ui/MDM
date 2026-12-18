package com.familymdm.abeai;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;

/**
 * How LockGuard asks Abe AI: ContentResolver.call("content://com.familymdm.abeai.brain", method, text, extras).
 *  - "state"   → { state: ready | no-model | downloading, model, backend }
 *  - "rewrite" → { text: plain commands, one per line (or REFUSE / empty), ms }
 * Only apps signed with the same key as this one (LockGuard) get an answer; every call is checked.
 */
public class BrainProvider extends ContentProvider {
    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public Bundle call(String method, String arg, Bundle extras) {
        Context c = getContext();
        if (c == null) return null;
        String caller = getCallingPackage();
        if (caller == null || (!caller.equals(c.getPackageName())
                && c.getPackageManager().checkSignatures(caller, c.getPackageName()) != PackageManager.SIGNATURE_MATCH))
            throw new SecurityException("Abe AI only answers LockGuard");
        Bundle out = new Bundle();
        Models.Model m = Models.active(c);
        if ("state".equals(method)) {
            boolean downloading = Models.prefs(c).getLong("downloadId", -1) >= 0;
            out.putString("state", m != null ? "ready" : downloading ? "downloading" : "no-model");
            out.putString("model", m == null ? "" : m.name);
            out.putString("backend", Brain.backend());
            return out;
        }
        if ("rewrite".equals(method)) {
            if (m == null) { out.putString("error", "no-model"); return out; }
            String text = arg == null ? "" : arg;
            if (text.length() > 800) text = text.substring(0, 800);
            String apps = extras == null ? "" : extras.getString("apps", "");
            long t0 = System.currentTimeMillis();
            try {
                out.putString("text", Brain.rewrite(c, text, apps));
                out.putString("model", m.name);
            } catch (Throwable t) {
                out.putString("error", String.valueOf(t.getMessage()));
            }
            out.putLong("ms", System.currentTimeMillis() - t0);
            return out;
        }
        return null;
    }

    @Override public Cursor query(Uri uri, String[] p, String s, String[] a, String o) { return null; }
    @Override public String getType(Uri uri) { return null; }
    @Override public Uri insert(Uri uri, ContentValues v) { return null; }
    @Override public int delete(Uri uri, String s, String[] a) { return 0; }
    @Override public int update(Uri uri, ContentValues v, String s, String[] a) { return 0; }
}
