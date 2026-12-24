package com.familymdm.agent.sitepolicy;

/** Plain checks for CertRefusals. Run on a computer like ProxyRouteCheck. */
public class CertRefusalsCheck {
    static int failures = 0;

    static void check(boolean ok, String what) {
        if (!ok) failures++;
        System.out.println((ok ? "ok:   " : "FAIL: ") + what);
    }

    public static void main(String[] args) {
        CertRefusals c = new CertRefusals();
        check(!c.refused("ff", "a.com") && !c.refused("ff", "a.com") && !c.refused("ff", "a.com"), "the same site three times proves nothing");
        check(!c.refused("ff", "b.com"), "two sites: not yet");
        check(!c.refused("ff", "www.b.com") && !c.refused("ff", "cdn.eu.b.com"), "other servers of the same site do not count again");
        CertRefusals own = new CertRefusals();
        check(!own.refused("brave", "go-updater.brave.com") && !own.refused("brave", "static.brave.com") && !own.refused("brave", "variations.brave.com") && !own.refused("brave", "p3a.brave.com"),
                "a browser that only refuses its own maker's servers is not one of them");
        check("example.co.uk".equals(CertRefusals.site("cdn.news.example.co.uk")) && "example.com".equals(CertRefusals.site("WWW.example.com")) && "example.io".equals(CertRefusals.site("a.example.io"))
                && "localhost".equals(CertRefusals.site("localhost")), "which site a server belongs to");
        check(c.refused("ff", "c.com"), "a third site: it takes none");
        check(!c.refused("ff", "d.com"), "said once, not on every site after it");
        check(c.took("chrome") && !c.took("chrome"), "Chrome takes it (told once)");
        check(!c.refused("chrome", "a.google.com") && !c.refused("chrome", "b.google.com") && !c.refused("chrome", "c.google.com"), "Chrome turning a few of Google's own down does not count");
        check(!c.refused("new", "a.com") && !c.refused("new", "b.com") && c.took("new") && !c.refused("new", "c.com"), "one it takes clears it");
        c.forget("ff");
        check(!c.refused("ff", "a.com") && !c.refused("ff", "b.com") && c.refused("ff", "c.com"), "after an update it is looked at afresh");
        check(!c.refused(null, "a.com") && !c.took(null), "an app that could not be named: nothing");
        System.out.println(failures == 0 ? "ALL OK" : failures + " FAILED");
        if (failures > 0) System.exit(1);
    }
}
