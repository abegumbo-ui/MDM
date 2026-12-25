package com.familymdm.agent.sitepolicy;

/** Run on a computer: java com.familymdm.agent.sitepolicy.NameServersCheck */
public final class NameServersCheck {
    private static int bad;

    private static void is(String what, boolean got, boolean want) {
        if (got != want) bad++;
        System.out.println((got == want ? "ok   " : "FAIL ") + what + " -> " + got);
    }

    public static void main(String[] a) throws Exception {
        for (String h : new String[] {"dns.google", "mozilla.cloudflare-dns.com", "chrome.cloudflare-dns.com", "cloudflare-dns.com", "dns.quad9.net", "dns9.quad9.net", "doh.opendns.com", "doh.familyshield.opendns.com",
                "dns.nextdns.io", "firefox.dns.nextdns.io", "abc123.dns.nextdns.io", "doh.cleanbrowsing.org", "dns.adguard-dns.com", "family.adguard-dns.com", "dns.controld.com", "use-application-dns.net", "doh.dns.sb",
                "DNS.GOOGLE.", "doh.umbrella.com"}) is(h, NameServers.is(h), true);
        for (String h : new String[] {"google.com", "www.quad9.net", "quad9.net", "nextdns.io", "my.nextdns.io", "www.opendns.com", "opendns.com", "cloudflare.com", "www.cloudflare.com", "adguard.com", "example.com", "dns.example.com",
                "controld.com", "", "com"}) is(h, NameServers.is(h), false);
        is("null", NameServers.is((String) null), false);
        is("8.8.8.8", NameServers.is(new byte[] {8, 8, 8, 8}), true);
        is("1.1.1.3:853", NameServers.hidden(new byte[] {1, 1, 1, 3}, 853), true);
        is("8.8.4.4:443", NameServers.hidden(new byte[] {8, 8, 4, 4}, 443), true);
        is("8.8.4.4:80", NameServers.hidden(new byte[] {8, 8, 4, 4}, 80), false);
        is("149.112.112.112", NameServers.is(new byte[] {(byte) 149, 112, 112, 112}), true);
        is("142.250.1.1:443", NameServers.hidden(new byte[] {(byte) 142, (byte) 250, 1, 1}, 443), false);
        for (String s : NameServers.addresses()) if (!NameServers.is(java.net.InetAddress.getByName(s).getAddress())) is(s, false, true);
        for (String s : NameServers.longAddresses()) if (java.net.InetAddress.getByName(s).getAddress().length != 16) is(s, false, true);
        System.out.println(bad == 0 ? "ALL OK" : bad + " FAILED");
        if (bad != 0) System.exit(1);
    }
}
