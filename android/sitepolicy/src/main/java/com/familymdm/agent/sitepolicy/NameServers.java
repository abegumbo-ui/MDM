package com.familymdm.agent.sitepolicy;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/**
 * Other people's name servers. The filter answers the phone's name lookups; a browser that asks one of these itself, inside an encrypted connection
 * (Firefox, Brave and others can), would find every site the filter closes. So they are closed to apps: by name, and the well-known ones by address too,
 * for apps that know those by heart. What an app asks them the ordinary way (UDP 53) is not refused: it comes to the filter like every other lookup.
 */
public final class NameServers {
    private NameServers() {}

    private static final Set<String> HOSTS = new HashSet<>(Arrays.asList(
            "use-application-dns.net", // not a server: "no such name" is how a network tells Firefox to leave the name lookups to the phone
            "dns.google", "dns.google.com", "dns64.dns.google", "cloudflare-dns.com", "one.one.one.one", "1dot1dot1dot1.cloudflare-dns.com", "quad9.net", "opendns.com", "umbrella.com",
            "nextdns.io", "adguard-dns.com", "adguard.com.dns", "dns.adguard.com", "dns-family.adguard.com", "dns-unfiltered.adguard.com", "cleanbrowsing.org", "controld.com", "mullvad.net.dns", "dns.mullvad.net",
            "doh.mullvad.net", "base.dns.mullvad.net", "all.dns.mullvad.net", "extended.dns.mullvad.net", "dns.sb", "doh.dns.sb", "doh.sb", "dns0.eu", "doh.libredns.gr", "doh.pub", "dot.pub", "dns.alidns.com",
            "doh.360.cn", "dns.twnic.tw", "doh.dnslify.com", "doh.xfinity.com", "doh.cox.net", "dns.njal.la", "doh.applied-privacy.net", "dnsforge.de", "dns.digitale-gesellschaft.ch", "ordns.he.net",
            "anycast.dns.nextdns.io", "freedns.zone", "blahdns.com", "ahadns.net", "doh.tiar.app", "doh.tiarap.org", "jp.tiar.app", "dns.switch.ch", "dns.brahma.world", "common.dot.dns.yandex.net", "dns.yandex.net",
            "sec-tunnel.com", "opera-mini.net", "puffinbrowser.com", "cloudmosa.com")); // the last ones: Opera's built-in VPN, Opera Mini and Puffin fetch every page through these

    /** Their ordinary websites (nextdns.io, quad9.net...) are not in the way; only the names a lookup goes to. */
    private static final Set<String> ONLY_BELOW = new HashSet<>(Arrays.asList("quad9.net", "opendns.com", "umbrella.com", "nextdns.io", "cleanbrowsing.org", "controld.com"));

    private static final String[] ADDRESSES = {
            "1.1.1.1", "1.0.0.1", "1.1.1.2", "1.0.0.2", "1.1.1.3", "1.0.0.3", // Cloudflare
            "104.16.248.249", "104.16.249.249", "162.159.61.3", "172.64.41.3", "162.159.61.4", "172.64.41.4", // cloudflare-dns.com and the ones for Chrome and Firefox
            "8.8.8.8", "8.8.4.4", // Google
            "9.9.9.9", "149.112.112.112", "9.9.9.10", "149.112.112.10", "9.9.9.11", "149.112.112.11", // Quad9
            "208.67.222.222", "208.67.220.220", "208.67.222.123", "208.67.220.123", // OpenDNS
            "94.140.14.14", "94.140.15.15", "94.140.14.15", "94.140.15.16", "94.140.14.140", "94.140.14.141", // AdGuard
            "185.228.168.168", "185.228.169.168", "185.228.168.9", "185.228.169.9", "185.228.168.10", "185.228.169.11", // CleanBrowsing
            "76.76.2.0", "76.76.10.0", "76.76.2.1", "76.76.10.1", "76.76.2.22", "76.76.10.22", // Control D
            "45.90.28.0", "45.90.30.0", // NextDNS
            "194.242.2.2", "194.242.2.3", "194.242.2.4", // Mullvad
            "77.88.8.8", "77.88.8.1", "223.5.5.5", "223.6.6.6", "119.29.29.29", "1.12.12.12", "120.53.53.53", // Yandex, Alibaba, Tencent
    };
    private static final String[] LONG_ADDRESSES = {
            "2606:4700:4700::1111", "2606:4700:4700::1001", "2606:4700:4700::1112", "2606:4700:4700::1002", "2606:4700:4700::1113", "2606:4700:4700::1003", "2606:4700:4700::64", "2606:4700:4700::6400",
            "2606:4700::6810:f8f9", "2606:4700::6810:f9f9", "2a06:98c1:52::4", "2803:f800:53::4", // Cloudflare
            "2001:4860:4860::8888", "2001:4860:4860::8844", "2001:4860:4860::64", "2001:4860:4860::6464", // Google
            "2620:fe::fe", "2620:fe::9", "2620:fe::10", "2620:fe::fe:10", "2620:fe::11", "2620:fe::fe:11", // Quad9
            "2620:119:35::35", "2620:119:53::53", "2620:119:35::123", "2620:119:53::123", // OpenDNS
            "2a10:50c0::ad1:ff", "2a10:50c0::ad2:ff", "2a10:50c0::bad1:ff", "2a10:50c0::bad2:ff", "2a10:50c0::1:ff", "2a10:50c0::2:ff", // AdGuard
            "2a07:e340::2", "2a07:e340::3", "2a02:6b8::feed:ff", "2a02:6b8:0:1::feed:ff", // Mullvad, Yandex
    };
    private static final Set<Integer> NUMBERS = new HashSet<>();
    static {
        for (String s : ADDRESSES) NUMBERS.add(number(s));
    }

    private static int number(String ip) {
        int n = 0;
        for (String p : ip.split("\\.")) n = (n << 8) | Integer.parseInt(p);
        return n;
    }

    public static String[] addresses() {
        return ADDRESSES.clone();
    }

    /** The same servers' IPv6 addresses. */
    public static String[] longAddresses() {
        return LONG_ADDRESSES.clone();
    }

    /** Is this the address of one of them? */
    public static boolean is(byte[] ip) {
        return ip != null && ip.length == 4 && NUMBERS.contains(((ip[0] & 0xff) << 24) | ((ip[1] & 0xff) << 16) | ((ip[2] & 0xff) << 8) | (ip[3] & 0xff));
    }

    /** The ways to ask them that the filter could not see: https (443), dns-over-tls (853), and lookups over TCP. */
    public static boolean hidden(byte[] ip, int port) {
        return (port == 443 || port == 853 || port == 53) && is(ip);
    }

    /** A name such lookups go to. */
    public static boolean is(String host) {
        if (host == null) return false;
        String h = host.toLowerCase(Locale.ROOT);
        if (h.endsWith(".")) h = h.substring(0, h.length() - 1);
        for (String d = h; ; d = d.substring(d.indexOf('.') + 1)) {
            if (HOSTS.contains(d) && !(ONLY_BELOW.contains(d) && (h.equals(d) || h.equals("www." + d) || !h.matches("(?:.*[.-])?(?:dns|doh|dot|dns[0-9]+|doh[0-9]*|familyshield|sandbox)[0-9]*[.-].*")))) return true;
            if (d.indexOf('.') < 0) return false;
        }
    }
}
