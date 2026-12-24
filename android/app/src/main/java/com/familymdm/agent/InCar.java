package com.familymdm.agent;

import android.content.Context;
import android.database.Cursor;
import android.net.Uri;

/** Is the phone running Android Auto on a car's screen right now? Android Auto itself says so to every app that asks. */
final class InCar {
    private InCar() {}

    private static final Uri ASK = new Uri.Builder().scheme("content").authority("androidx.car.app.connection").build();
    private static final int ON_THE_CARS_SCREEN = 2;
    private static volatile long at;
    private static volatile boolean in;

    static boolean now(Context c) {
        long t = android.os.SystemClock.elapsedRealtime();
        if (at != 0 && t - at < 10_000) return in;
        boolean yes = false;
        try (Cursor q = c.getContentResolver().query(ASK, new String[]{"CarConnectionState"}, null, null, null)) {
            int i = q == null ? -1 : q.getColumnIndex("CarConnectionState");
            yes = i >= 0 && q.moveToFirst() && q.getInt(i) == ON_THE_CARS_SCREEN;
        } catch (Exception ignored) {
        }
        in = yes;
        at = t;
        return yes;
    }
}
