package com.familymdm.agent.sitepolicy;

/** Run on a computer: java com.familymdm.agent.sitepolicy.UrlsCheck */
public final class UrlsCheck {
    private static int bad;

    private static void is(Object got, Object want, String what) {
        boolean ok = String.valueOf(got).equals(String.valueOf(want));
        if (!ok) bad++;
        System.out.println((ok ? "ok   " : "FAIL ") + what + " -> " + got);
    }

    public static void main(String[] a) throws Exception {
        for (String odd : new String[] {"", "\\", "|", "^", "{", "}", "`", "<", "\"", "100%", "%zz", "[", "]", " "}) {
            String u = "https://www.google.com/search?q=dogs" + odd + "&udm=";
            is(ProtectionRules.isImageSearch(u + "2"), true, "images with " + odd);
            is(AiSite.inside(u + "50"), true, "AI Mode with " + odd);
            is(ProtectionRules.isImageSearch(u + "14"), false, "an ordinary search with " + odd);
            is(BadSearch.query(u + "14") != null, true, "the words are read with " + odd);
        }
        is(Urls.uri("https://good.example\\@bad.example/x").getHost(), "good.example", "a backslash ends the host, as in a browser");
        is(Urls.uri("good.example/a b").getRawPath(), "/a%20b", "no https in front");
        is(Urls.uri("https://a.example/x%20y?z=%D7%A9#one#two").toString(), "https://a.example/x%20y?z=%D7%A9#one%23two", "what was right stays as it was");
        is(Urls.uri("https://[::1]:8443/a[1]").getHost(), "[::1]", "an address in numbers");
        is(SitePolicy.hostOf("https://www.a.example/x|y"), "a.example", "the site of an odd address");
        System.out.println(bad == 0 ? "ALL OK" : bad + " FAILED");
        if (bad != 0) System.exit(1);
    }
}
