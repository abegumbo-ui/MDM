package com.familymdm.agent;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.net.Uri;

/**
 * Runs every time LockGuard's process starts (Android creates content providers before anything else), including right after an
 * update or when Android restarts the app for any one part (the filter, accessibility...). It starts FilterGuard, which from then on
 * keeps the check-in service and the website filter running. Holds no data.
 */
public class StartGuard extends ContentProvider {
    @Override
    public boolean onCreate() {
        try {
            FilterGuard.start(getContext());
            SitePages.look(getContext());
        } catch (Throwable ignored) {
        }
        return true;
    }

    @Override
    public Cursor query(Uri uri, String[] p, String s, String[] a, String o) {
        return null;
    }

    @Override
    public String getType(Uri uri) {
        return null;
    }

    @Override
    public Uri insert(Uri uri, ContentValues v) {
        return null;
    }

    @Override
    public int delete(Uri uri, String s, String[] a) {
        return 0;
    }

    @Override
    public int update(Uri uri, ContentValues v, String s, String[] a) {
        return 0;
    }
}
