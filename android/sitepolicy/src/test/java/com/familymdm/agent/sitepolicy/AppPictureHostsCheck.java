package com.familymdm.agent.sitepolicy;

/** Plain checks for AppPictureHosts. Run on a computer like ProxyRouteCheck. */
public class AppPictureHostsCheck {
    static int failures = 0;

    static void check(boolean ok, String what) {
        if (!ok) failures++;
        System.out.println((ok ? "ok:   " : "FAIL: ") + what);
    }

    public static void main(String[] args) {
        String m = AppPictureHosts.MAPS, w = AppPictureHosts.WAZE;
        for (String h : new String[] {"lh3.googleusercontent.com", "LH5.googleusercontent.com.", "geo0.ggpht.com", "rr4---sn-2op5q5-5g.googlevideo.com", "streetviewpixels-pa.googleapis.com", "cbk0.google.com"})
            check(AppPictureHosts.picture(m, h), "Maps: " + h + " only brings pictures");
        for (String h : new String[] {"mobilemaps.googleapis.com", "mobilemaps-pa-gz.googleapis.com", "www.google.com", "maps.google.com", "www.gstatic.com", "fonts.gstatic.com", "googleapis.com", "notgoogleusercontent.com", "googleusercontent.com.evil.com"})
            check(!AppPictureHosts.picture(m, h), "Maps: " + h + " stays open (the map itself)");
        for (String h : new String[] {"venue-image.waze.com", "photos.waze.com", "adsassets.waze.com", "ads-resources.waze.com", "lh3.googleusercontent.com"})
            check(AppPictureHosts.picture(w, h), "Waze: " + h + " only brings pictures");
        for (String h : new String[] {"rt.waze.com", "cresg.waze.com", "gapi.waze.com", "voice-prompts.waze.com", "www.waze.com", "waze.com", "inbox.waze.com"})
            check(!AppPictureHosts.picture(w, h), "Waze: " + h + " stays open (roads, search, voice)");
        check(!AppPictureHosts.picture("com.android.chrome", "lh3.googleusercontent.com"), "no other app is touched");
        check(!AppPictureHosts.picture(null, "lh3.googleusercontent.com") && !AppPictureHosts.picture(m, null), "an unknown app or server: nothing");
        System.out.println(failures == 0 ? "ALL OK" : failures + " FAILED");
        if (failures > 0) System.exit(1);
    }
}
