package com.familymdm.agent.sitepolicy;

import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/**
 * Finds the browsers that do not take the filter's certificate (Firefox has a list of its own). Nothing opens in such a browser, which is
 * safe, but all it shows is a puzzling "secure connection" error on every page. A browser counts as one after several different sites were
 * refused and not one was taken; a single site it takes proves the opposite. Different means different owners (example.com, not www and cdn of it):
 * some browsers insist on their own certificate for their maker's servers, and call several of those before the first page.
 *
 * Plain Java so it is checked on a computer. See CertRefusalsCheck.
 */
public final class CertRefusals {
    static final int ENOUGH = 3;

    private final Map<String, Set<String>> refused = new HashMap<>();
    private final Set<String> takes = new HashSet<>();

    /** This browser turned the certificate for this site down. True when it is now clear that it takes none. */
    public synchronized boolean refused(String pkg, String host) {
        if (pkg == null || host == null || takes.contains(pkg)) return false;
        Set<String> s = refused.get(pkg);
        if (s == null) refused.put(pkg, s = new HashSet<>());
        return s.add(site(host)) && s.size() == ENOUGH;
    }

    /** "cdn.news.example.co.uk" -> "example.co.uk". */
    static String site(String host) {
        String[] p = host.toLowerCase(java.util.Locale.ROOT).split("\\.");
        int n = p.length;
        if (n <= 2) return host.toLowerCase(java.util.Locale.ROOT);
        boolean three = p[n - 1].length() == 2 && p[n - 2].length() <= 3; // co.uk, com.au, org.il
        return (three ? p[n - 3] + "." : "") + p[n - 2] + "." + p[n - 1];
    }

    /** This browser took it. True the first time. */
    public synchronized boolean took(String pkg) {
        if (pkg == null) return false;
        refused.remove(pkg);
        return takes.add(pkg);
    }

    /** It was updated or put on again: look afresh. */
    public synchronized void forget(String pkg) {
        refused.remove(pkg);
        takes.remove(pkg);
    }
}
