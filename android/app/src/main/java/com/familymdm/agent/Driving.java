package com.familymdm.agent;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;

import com.familymdm.agent.sitepolicy.SpeedRules;

import org.json.JSONObject;

/**
 * "Tell me when the phone goes faster than ...": off unless a speed is chosen in the dashboard. A rough position once a minute
 * (Wi-Fi and cell towers, cheap) says whether the phone is riding in something; only then is GPS on, until it has stood still for a
 * few minutes. Who is driving, the phone cannot know. No position is kept, except the one in the alert itself.
 */
final class Driving {
    private Driving() {}

    private static final long STILL_MS = 4 * 60_000L;
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    // All of these are only touched on the main thread.
    private static LocationListener rough, exact;
    private static Location lastRough, lastExact;
    private static long rodeAt;
    private static SpeedRules rules;

    static void apply(Context c, JSONObject policy) {
        Agent.prefs(c).edit().putInt("speedAlert", Math.max(0, policy.optInt("speedAlert", 0))).apply();
        check(c);
    }

    /** Called twice a minute (from ScreenTime's tick): starts or stops watching. */
    static void check(Context context) {
        final Context c = context.getApplicationContext();
        MAIN.post(() -> {
            try {
                if (limit(c) <= 0) stop(c);
                else if (rough == null) startRough(c);
                else if (exact != null && System.currentTimeMillis() - rodeAt > STILL_MS) stopExact(c);
            } catch (Exception e) {
                android.util.Log.w("MdmDriving", "check: " + e);
            }
        });
    }

    private static int limit(Context c) {
        return Agent.prefs(c).getInt("speedAlert", 0);
    }

    private static void startRough(Context c) {
        LocationManager lm = c.getSystemService(LocationManager.class);
        if (lm == null || !lm.isLocationEnabled()
                || c.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) return;
        String from = lm.getAllProviders().contains(LocationManager.NETWORK_PROVIDER) ? LocationManager.NETWORK_PROVIDER : LocationManager.PASSIVE_PROVIDER;
        LocationListener l = new Listener() {
            @Override
            public void onLocationChanged(Location now) {
                Location before = lastRough;
                lastRough = now;
                boolean rides = now.hasSpeed() && now.getSpeed() >= SpeedRules.RIDING
                        || before != null && SpeedRules.riding(before.distanceTo(now), before.getAccuracy(), now.getAccuracy(), ms(before, now));
                if (!rides) return;
                rodeAt = System.currentTimeMillis();
                if (exact == null) startExact(c);
            }
        };
        lm.requestLocationUpdates(from, 60_000, 0, l, Looper.getMainLooper());
        rough = l;
    }

    private static void startExact(Context c) {
        LocationManager lm = c.getSystemService(LocationManager.class);
        if (lm == null || !lm.getAllProviders().contains(LocationManager.GPS_PROVIDER)) return;
        rules = rules == null ? new SpeedRules() : rules;
        lastExact = null;
        LocationListener l = new Listener() {
            @Override
            public void onLocationChanged(Location now) {
                Location before = lastExact;
                lastExact = now;
                double speed = now.hasSpeed() ? now.getSpeed() : before == null ? -1 : SpeedRules.between(before.distanceTo(now), ms(before, now));
                if (speed >= SpeedRules.RIDING) rodeAt = System.currentTimeMillis();
                int limit = limit(c), tell = rules.add(speed, now.getAccuracy(), now.getElapsedRealtimeNanos() / 1_000_000L, limit);
                if (tell > 0) {
                    Agent.addEvent(c, "speed", "Going " + tell + " mph (your limit is " + limit + "): https://maps.google.com/?q="
                            + now.getLatitude() + "," + now.getLongitude());
                    AgentService.requestSync();
                }
            }
        };
        lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, 4_000, 0, l, Looper.getMainLooper());
        exact = l;
    }

    private static long ms(Location a, Location b) {
        return (b.getElapsedRealtimeNanos() - a.getElapsedRealtimeNanos()) / 1_000_000L;
    }

    private static void stopExact(Context c) {
        LocationManager lm = c.getSystemService(LocationManager.class);
        if (lm != null && exact != null) lm.removeUpdates(exact);
        exact = null;
        lastExact = null;
    }

    private static void stop(Context c) {
        if (rough == null && exact == null) return;
        stopExact(c);
        LocationManager lm = c.getSystemService(LocationManager.class);
        if (lm != null && rough != null) lm.removeUpdates(rough);
        rough = null;
        lastRough = null;
        rules = null;
    }

    /** Before Android 11 these three have no body of their own, and Android crashes an app that leaves them out. */
    private abstract static class Listener implements LocationListener {
        @Override
        public void onStatusChanged(String provider, int status, Bundle extras) {}

        @Override
        public void onProviderEnabled(String provider) {}

        @Override
        public void onProviderDisabled(String provider) {}
    }
}
