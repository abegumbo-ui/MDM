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
        check(ProxyRoute.decide("com.android.chrome", true, false, false, CHROME) == ProxyRoute.INSPECT, "Chrome is looked inside");
        check(ProxyRoute.decide("com.whatsapp", false, false, false, WHATSAPP) == ProxyRoute.NAME_ONLY, "WhatsApp is never opened up, only its site names are checked");
        check(ProxyRoute.decide("com.whatsapp", false, true, false, WHATSAPP) == ProxyRoute.FREE, "WhatsApp set to Not filtered is not checked at all");
        check(ProxyRoute.decide("com.android.chrome", true, true, false, CHROME) == ProxyRoute.FREE, "even a browser set to Not filtered is left alone");
        check(ProxyRoute.decide("com.some.app", false, false, false, CHROME) == ProxyRoute.NAME_ONLY, "an app's own web page (calls itself Mozilla) is not opened up");
        check(ProxyRoute.decide("com.android.chrome", true, false, false, "Dalvik/2.1.0 (Linux; U; Android 15)") == ProxyRoute.NAME_ONLY, "a browser's own background download is not opened up");
        check(ProxyRoute.decide("com.familymdm.agent", false, false, true, CHROME) == ProxyRoute.INSPECT, "LockGuard's own Browser is looked inside");
        check(ProxyRoute.decide("com.familymdm.agent", false, false, true, "Dalvik/2.1.0") == ProxyRoute.FREE, "LockGuard's own downloads pass");
        check(ProxyRoute.decide(null, false, false, false, CHROME) == ProxyRoute.INSPECT, "unknown app that is a browser engine: looked inside");
        check(ProxyRoute.decide(null, false, false, false, WHATSAPP) == ProxyRoute.NAME_ONLY, "unknown app with its own client: name only");
        check(ProxyRoute.decide(null, false, false, false, null) == ProxyRoute.NAME_ONLY, "unknown app with no User-Agent: name only");
        check(ProxyRoute.decide(null, false, false, false, "okhttp/4.12.0") == ProxyRoute.NAME_ONLY, "OkHttp: name only");

        System.out.println(failures == 0 ? "ALL OK" : failures + " FAILED");
        System.exit(failures == 0 ? 0 : 1);
    }
}
