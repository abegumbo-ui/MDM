package com.familymdm.agent.sitepolicy;

/**
 * Plain checks for ProxyRoute. Run on a computer:
 *   javac -d out android/sitepolicy/src/main/java/com/familymdm/agent/sitepolicy/ProxyRoute.java android/sitepolicy/src/test/java/com/familymdm/agent/sitepolicy/ProxyRouteCheck.java
 *   java -cp out com.familymdm.agent.sitepolicy.ProxyRouteCheck
 */
public class ProxyRouteCheck {
    static int failures = 0;

    static void check(boolean ok, String what) {
        if (!ok) {
            failures++;
            System.out.println("FAIL: " + what);
        } else {
            System.out.println("ok:   " + what);
        }
    }

    static final String CHROME = "Mozilla/5.0 (Linux; Android 15; SM-S931U) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
    static final String WHATSAPP = "WhatsApp/2.25.36.73 A";

    public static void main(String[] args) {
        // (pkg, isBrowser, notFiltered, isSelf, ua)
        check(ProxyRoute.decide("com.android.chrome", true, false, false, CHROME, false) == ProxyRoute.INSPECT, "Chrome is looked inside");
        check(ProxyRoute.decide("com.whatsapp", false, false, false, WHATSAPP, false) == ProxyRoute.NAME_ONLY, "WhatsApp is never opened up, only its site names are checked");
        check(ProxyRoute.decide("com.whatsapp", false, true, false, WHATSAPP, false) == ProxyRoute.FREE, "WhatsApp set to Not filtered is not checked at all");
        check(ProxyRoute.decide("com.android.chrome", true, true, false, CHROME, false) == ProxyRoute.FREE, "even a browser set to Not filtered is left alone");
        check(ProxyRoute.decide("com.some.app", false, false, false, CHROME, false) == ProxyRoute.NAME_ONLY, "an app's own web page (calls itself Mozilla) is not opened up");
        check(ProxyRoute.decide("com.android.chrome", true, false, false, "Dalvik/2.1.0 (Linux; U; Android 15)", false) == ProxyRoute.NAME_ONLY, "a browser's own background download is not opened up");
        check(ProxyRoute.decide("com.familymdm.agent", false, false, true, CHROME, false) == ProxyRoute.INSPECT, "LockGuard's own Browser is looked inside");
        check(ProxyRoute.decide("com.familymdm.agent", false, false, true, "Dalvik/2.1.0", false) == ProxyRoute.FREE, "LockGuard's own downloads pass");
        check(ProxyRoute.decide(null, false, false, false, CHROME, false) == ProxyRoute.INSPECT, "unknown app that is a browser engine: looked inside");
        check(ProxyRoute.decide(null, false, false, false, WHATSAPP, false) == ProxyRoute.NAME_ONLY, "unknown app with its own client: name only");
        check(ProxyRoute.decide(null, false, false, false, null, false) == ProxyRoute.NAME_ONLY, "unknown app with no User-Agent: name only");
        check(ProxyRoute.decide(null, false, false, false, "okhttp/4.12.0", false) == ProxyRoute.NAME_ONLY, "OkHttp: name only");

        // The S25 case: Gboard (Not filtered, so left out of the tunnel) cannot be named and its voice client calls itself a browser.
        String CRONET = "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36 Cronet";
        check(ProxyRoute.decide(null, false, false, false, CRONET, true) == ProxyRoute.FREE, "unnamed app while the tunnel runs is a Not filtered app: left alone even if it calls itself a browser");
        check(ProxyRoute.decide(null, false, false, false, WHATSAPP, true) == ProxyRoute.FREE, "unnamed app with its own client while the tunnel runs: left alone");
        check(ProxyRoute.decide("com.android.chrome", true, false, false, CHROME, true) == ProxyRoute.INSPECT, "a named browser is still looked inside while the tunnel runs");
        check(ProxyRoute.decide(null, false, false, false, CRONET, false) == ProxyRoute.INSPECT, "tunnel off: only then the browser guess is used");

        System.out.println(failures == 0 ? "ALL OK" : failures + " FAILED");
        System.exit(failures == 0 ? 0 : 1);
    }
}
