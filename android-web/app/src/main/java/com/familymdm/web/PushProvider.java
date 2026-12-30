package com.familymdm.web;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/** LockGuard hands over a website's notification here (only something signed with the same key can). Also when this app is closed. */
public class PushProvider extends ContentProvider {
    private static final Object ONE = new Object();

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public Bundle call(String method, String id, Bundle in) {
        Bundle out = new Bundle();
        if (!"push".equals(method) || id == null || in == null) return out;
        Context c = getContext();
        Push.Message m = Push.open(c, id, in.getByteArray("data"));
        out.putBoolean("taken", true);
        if (m == null) return out;
        synchronized (ONE) {
            CountDownLatch shown = new CountDownLatch(1);
            Engine.onShown = shown::countDown;
            new Handler(Looper.getMainLooper()).post(() -> Engine.get(c).getWebPushController().onPushEvent(m.scope, m.words));
            try {
                out.putBoolean("shown", shown.await(20, TimeUnit.SECONDS)); // while LockGuard waits here, Android keeps this app awake
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            Engine.onShown = null;
        }
        return out;
    }

    @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) { return null; }
    @Override public String getType(Uri u) { return null; }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
