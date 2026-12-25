package com.familymdm.agent;

import android.content.Context;
import android.net.VpnService;

import com.familymdm.agent.sitepolicy.SafeSearchDns;

import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

/**
 * A second opinion on every site, besides the list on the phone: Cloudflare has name servers for families, free and for anyone, that say "nowhere" (0.0.0.0) for an
 * adult site, and they know the new ones within hours. It costs next to no time. Somebody has to be asked where a site is anyway, and these are the same servers
 * as the plain ones, asked instead of them, through a connection that nobody on the way can answer on (SealedDns). A site they found nothing wrong with is not
 * asked about again for some hours. Only while adult sites are closed on this phone. They also close harmful sites (phishing...); whether those are closed
 * here is the parent's own choice, so a third server, which only closes the harmful ones, tells the two apart.
 *
 * Only their verdict counts, never the address they give: for some sites that is another one (YouTube's Restricted Mode, SafeSearch), and those are the parent's
 * choice too. Where the site is, a plain server says; it is asked at the same moment, so this costs no time either.
 */
final class FamilyDns {
    private FamilyDns() {}

    static final String[] PLAIN = {"1.1.1.1", "1.0.0.1"};
    private static final SealedDns FAMILY = new SealedDns("family.cloudflare-dns.com", "1.1.1.3", "1.0.0.3"), HARMFUL = new SealedDns("security.cloudflare-dns.com", "1.1.1.2", "1.0.0.2");
    private static final long KEEP_MS = 6 * 60 * 60_000L;

    private static final Map<String, Long> ADULT = kept(500), FINE = kept(3000);
    private static final ExecutorService ASKING = Executors.newFixedThreadPool(8, r -> {
        Thread t = new Thread(r, "mdm-family-dns");
        t.setDaemon(true);
        return t;
    });

    private static final ExecutorService WHERE = Executors.newCachedThreadPool(r -> {
        Thread t = new Thread(r, "mdm-where");
        t.setDaemon(true);
        return t;
    });

    private static byte[] got(Future<byte[]> where) {
        try {
            return where == null ? null : where.get(5500, TimeUnit.MILLISECONDS);
        } catch (Exception silent) {
            return null;
        }
    }

    private static Map<String, Long> kept(final int most) {
        return Collections.synchronizedMap(new LinkedHashMap<String, Long>(64, 0.75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<String, Long> e) {
                return size() > most;
            }
        });
    }

    private static String clean(String host) {
        String h = host.toLowerCase(Locale.ROOT);
        if (h.endsWith(".")) h = h.substring(0, h.length() - 1);
        return h.startsWith("www.") ? h.substring(4) : h;
    }

    private static boolean holds(Map<String, Long> m, String h) {
        Long until = m.get(h);
        return until != null && until > System.currentTimeMillis();
    }

    /** Found out before that it is an adult site? (Asks nobody.) */
    static boolean known(String host) {
        return host != null && !ADULT.isEmpty() && holds(ADULT, clean(host));
    }

    /**
     * Are the family servers the ones to ask about this name? Not about the best-known ordinary sites, which is nearly every lookup there is. Not about a search engine: they would switch its SafeSearch on, and that is the parent's choice.
     * Nor about what the parent opened, or an app left out of the filter.
     */
    static boolean judges(Context c, String pkg, String host) {
        return host != null && !Protection.paused(c) && WebFilter.closes(c, "adult") && !Protection.skips(c, pkg) && !WebFilter.wellKnown(c, host)
                && SafeSearchDns.target(host, true, "strict") == null && !com.familymdm.agent.sitepolicy.ConnectivityProbe.isProbeHost(host.toLowerCase(Locale.ROOT))
                && !DnsAllowlist.allows(c, host) && !DashboardHost.isDashboardHost(c, host) && !BrowserCategoryFilter.approvedSite(c, host);
    }

    private static volatile long warmedAt;
    private static boolean watching;

    /** A browser is being used: the connection to the family servers is opened now if it is not open, so that no site has to wait for it. Returns at once. */
    static void warm(Context c, VpnService vpn) {
        long now = android.os.SystemClock.elapsedRealtime();
        if (now - warmedAt < 1500) return;
        warmedAt = now;
        watch(c);
        if (!Protection.paused(c) && WebFilter.closes(c, "adult")) FAMILY.warm(vpn);
    }

    /** Another Wi-Fi, or mobile internet: the connections of the old one are given up at once, not after a lookup got lost in them. */
    private static synchronized void watch(Context c) {
        if (watching) return;
        watching = true;
        try {
            c.getApplicationContext().getSystemService(android.net.ConnectivityManager.class).registerNetworkCallback(new android.net.NetworkRequest.Builder()
                    .addCapability(android.net.NetworkCapabilities.NET_CAPABILITY_INTERNET).addCapability(android.net.NetworkCapabilities.NET_CAPABILITY_NOT_VPN).build(),
                    new android.net.ConnectivityManager.NetworkCallback() {
                        @Override
                        public void onAvailable(android.net.Network n) {
                            moved();
                        }

                        @Override
                        public void onLost(android.net.Network n) {
                            moved();
                        }
                    });
        } catch (Exception ignored) {
        }
    }

    private static void moved() {
        FAMILY.moved();
        HARMFUL.moved();
    }

    /** One question to the first server, and to the second when that one stays silent. Null: neither answered. vpn: the filter itself, null anywhere else in LockGuard. */
    static byte[] ask(String[] servers, byte[] query, VpnService vpn) {
        for (int i = 0; i < servers.length; i++) {
            try (DatagramSocket s = new DatagramSocket()) {
                if (vpn != null) vpn.protect(s);
                s.setSoTimeout(i == 0 ? 1800 : 3200);
                s.send(new DatagramPacket(query, query.length, InetAddress.getByName(servers[i]), 53));
                byte[] b = new byte[4096];
                DatagramPacket p = new DatagramPacket(b, b.length);
                s.receive(p);
                return Arrays.copyOf(b, p.getLength());
            } catch (Exception silent) {
                // the next one
            }
        }
        return null;
    }

    /** What the family servers made of a lookup. */
    static final class Verdict {
        /** The answer for the app; null when nobody answered, or when it is closed. */
        final byte[] answer;
        final boolean closed;

        Verdict(byte[] answer, boolean closed) {
            this.answer = answer;
            this.closed = closed;
        }
    }

    /** vpn: the filter, which needs the site's address as well; null when only the verdict is asked for (Inspection). */
    static Verdict look(Context c, String host, final byte[] query, final VpnService vpn) {
        String h = clean(host);
        if (holds(FINE, h)) return new Verdict(vpn == null ? null : ask(PLAIN, query, vpn), false);
        Future<byte[]> where = vpn == null ? null : WHERE.submit((Callable<byte[]>) () -> ask(PLAIN, query, vpn));
        byte[] a = FAMILY.ask(query, 3500, vpn);
        long until = System.currentTimeMillis() + KEEP_MS;
        if (a == null) return new Verdict(got(where), false); // a network that lets nobody near them: the list on the phone still counts
        if (!SafeSearchDns.saysNowhere(a)) {
            FINE.put(h, until);
            return new Verdict(got(where), false);
        }
        byte[] b = HARMFUL.ask(query, 3500, vpn);
        if (b != null && SafeSearchDns.saysNowhere(b)) { // harmful, not adult
            if (WebFilter.closes(c, "scams")) return new Verdict(null, true);
            FINE.put(h, until);
            return new Verdict(got(where), false);
        }
        ADULT.put(h, until);
        return new Verdict(null, true);
    }

    /** For browsers that go through Inspection, which looks the sites up itself: is this one adult? The first time it waits for the answer, a blink at most. */
    static boolean closes(final Context c, final String host) {
        if (known(host)) return true;
        warm(c, null);
        if (host == null || holds(FINE, clean(host)) || host.matches("[0-9.]+|.*:.*") || !judges(c, null, host)) return false;
        final byte[] q = SafeSearchDns.buildQuery((int) (System.nanoTime() & 0xffff), clean(host));
        Future<Verdict> f = ASKING.submit((Callable<Verdict>) () -> look(c, host, q, null));
        try {
            return f.get(450, TimeUnit.MILLISECONDS).closed;
        } catch (Exception late) {
            return false; // it is noted when it comes, for the next request
        }
    }
}
