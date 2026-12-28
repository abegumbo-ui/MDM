package com.familymdm.agent.sitepolicy;

import java.util.Locale;

/**
 * Did the network the phone is on (its router or provider) close this site itself? Such a filter answers the name lookup with the
 * address of its own block page. Then a secure page shows "Privacy error" in the browser, which looks as if LockGuard did it. Only
 * answers that are known to be a block page count: FlashStart (stop.fsflt.net) and OpenDNS (146.112.61.104 to .110).
 * Pure Java, checked by WifiBlockCheck.
 */
public final class WifiBlock {
    private WifiBlock() {}

    private static final String[] BLOCK_HOSTS = {"fsflt.net"};

    /** Names in the certificates such filters show in place of the site's own. */
    private static final String[] BLOCK_CERTS = {"webfilter ssl hook", "flashstart", "cisco umbrella", "opendns"};

    /** Is this (subject or issuer of the certificate a site showed) one a network's filter shows for its block page? */
    public static boolean cert(String name) {
        String n = name == null ? "" : name.toLowerCase(Locale.ROOT);
        for (String b : BLOCK_CERTS) if (n.contains(b)) return true;
        return false;
    }

    public static boolean in(byte[] dns) {
        try {
            if (dns == null || dns.length < 12) return false;
            int questions = u16(dns, 4), answers = u16(dns, 6), at = 12;
            for (int i = 0; i < questions; i++) at = skip(dns, at) + 4;
            for (int i = 0; i < answers && i < 40; i++) {
                at = skip(dns, at);
                int type = u16(dns, at), len = u16(dns, at + 8), data = at + 10;
                if (type == 5 && blockHost(name(dns, data))) return true;
                if (type == 1 && len == 4 && (dns[data] & 255) == 146 && (dns[data + 1] & 255) == 112 && (dns[data + 2] & 255) == 61
                        && (dns[data + 3] & 255) >= 104 && (dns[data + 3] & 255) <= 110) return true;
                at = data + len;
            }
        } catch (RuntimeException e) { // cut short or not a lookup answer
        }
        return false;
    }

    private static boolean blockHost(String h) {
        for (String b : BLOCK_HOSTS) if (h.equals(b) || h.endsWith("." + b)) return true;
        return false;
    }

    private static int u16(byte[] d, int at) {
        return (d[at] & 255) << 8 | (d[at + 1] & 255);
    }

    private static int skip(byte[] d, int at) {
        while (true) {
            int n = d[at] & 255;
            if (n == 0) return at + 1;
            if (n >= 192) return at + 2;
            at += n + 1;
        }
    }

    private static String name(byte[] d, int at) {
        StringBuilder b = new StringBuilder();
        for (int hops = 0; hops < 64; hops++) {
            int n = d[at] & 255;
            if (n == 0) break;
            if (n >= 192) {
                at = (n & 63) << 8 | (d[at + 1] & 255);
                continue;
            }
            if (b.length() > 0) b.append('.');
            for (int i = 1; i <= n; i++) b.append((char) (d[at + i] & 255));
            at += n + 1;
        }
        return b.toString().toLowerCase(Locale.ROOT);
    }
}
