package com.familymdm.agent.sitepolicy;

import java.util.Locale;

/**
 * "No pictures in Google Maps" and "in Waze": the photos of places, people and ads come from servers of their own, so only
 * those are closed, and only for that app. The map, the search, the way there and the voice come from other servers and keep
 * working (seen on the A16: a place opens with its name, stars, hours and directions, and grey boxes where its photos were).
 *
 * Maps' servers were read off its own connections; Waze's are the ones its app names for place photos, people's photos and ads.
 * Plain function so it is checked on a computer. See AppPictureHostsCheck.
 */
public final class AppPictureHosts {
    private AppPictureHosts() {}

    public static final String MAPS = "com.google.android.apps.maps", WAZE = "com.waze";

    private static final String[] MAPS_HOSTS = {
            "googleusercontent.com", // photos of places and people
            "ggpht.com", // the same, older addresses
            "googlevideo.com", // videos of places
            "streetviewpixels-pa.googleapis.com", "cbk0.google.com"}; // Street View and its small previews
    private static final String[] WAZE_HOSTS = {
            "venue-image.waze.com", "photos.waze.com", // places, people
            "adsassets.waze.com", "ads-resources.waze.com", // ads
            "googleusercontent.com", "ggpht.com"}; // places Waze takes from Google

    /** Can this app's pictures be closed this way? */
    public static boolean knows(String pkg) {
        return MAPS.equals(pkg) || WAZE.equals(pkg);
    }

    /** Does this server only bring pictures to this app? */
    public static boolean picture(String pkg, String host) {
        if (host == null || !knows(pkg)) return false;
        String h = host.toLowerCase(Locale.ROOT);
        if (h.endsWith(".")) h = h.substring(0, h.length() - 1);
        for (String s : MAPS.equals(pkg) ? MAPS_HOSTS : WAZE_HOSTS) if (h.equals(s) || h.endsWith("." + s)) return true;
        return false;
    }
}
