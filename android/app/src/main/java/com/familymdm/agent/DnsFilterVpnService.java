package com.familymdm.agent;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.net.VpnService;
import android.os.ParcelFileDescriptor;
import android.util.Log;

import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * The device's DNS blocklist AND its TLS-SNI-aware traffic log, both in one VPN -- not two
 * separate services, because both need the same thing: a look at traffic before it leaves the
 * phone. Captures every IPv4 route (0.0.0.0/0), which is a real change from this class's first
 * version (DNS-only, one fake address, nothing else could ever reach it) -- now a bug here CAN
 * affect any other app's connectivity, the tradeoff that came with being able to see a TLS
 * handshake's SNI hostname at all (it's sent for any HTTPS connection to any destination, not
 * just ones this already resolved through its own DNS sinkhole). See TcpRelay and UdpRelay for
 * the actual relaying; this class is the TUN read loop and the DNS sinkhole itself.
 *
 * What's NOT covered: IPv6 (no IPv6 address was added to the tun, so IPv6 traffic bypasses this
 * filter entirely -- not logged, not blockable), ICMP (ping stops working while this runs), and
 * QUIC/HTTP3's own SNI-equivalent (UdpRelay relays it, but doesn't decode it -- see its own doc).
 *
 * A query/connection whose hostname matches DnsBlocklist is stopped before it ever reaches its
 * destination -- an NXDOMAIN for DNS, a connection that's never even opened for TLS. Every other
 * query or connection is relayed byte-for-byte to where it was actually headed. TrafficLog.add()
 * records every DNS query and every TLS SNI hostname this sees, blocked or not, for the
 * Administrator panel's own Traffic Log (Blocking > Traffic Log) to show.
 *
 * A second, independent layer sits in front of all of that: NetworkBlocklist, keyed by app
 * instead of hostname. A network-blocked app's queries/connections only ever check against its
 * own PerAppDnsAllowlist entry, never DnsBlocklist/DnsAllowlist at all -- see TcpRelay's SNI
 * handling and this class's own DNS handling for exactly where the two layers diverge.
 */
public class DnsFilterVpnService extends VpnService {
    private static final String TAG = "MdmAgent";
    private static final String TUN_ADDRESS = "10.111.222.1";
    private static final String FAKE_DNS = "10.111.222.2";
    private static final int MTU = 1500;

    private final AtomicBoolean running = new AtomicBoolean(false);
    /** For the dashboard's health check. */
    static volatile boolean filterRunning;
    private ParcelFileDescriptor tun;
    private Thread readerThread;
    private final Object writeLock = new Object();
    private TcpRelay tcpRelay;
    private UdpRelay udpRelay;
    private UidResolver uidResolver;
    private AbesVpn abesVpn;

    /**
     * How much traffic goes through this filter. "full": every IPv4 connection (needed to see HTTPS names and to cut
     * apps off the internet). "dns": only the phone's name lookups; everything else goes straight out at full speed.
     * The light shape is used while ALL restrictions are off, and while the web filter is paused or the phone is set to
     * "faster internet", as long as no app is cut off from the internet (those cut-offs need the full shape).
     * Apps marked "Not filtered" never go through this filter at all.
     */
    private volatile int gen;
    private volatile String shape = "";
    private final android.os.Handler main = new android.os.Handler(android.os.Looper.getMainLooper());
    private final Runnable recheck = new Runnable() {
        @Override
        public void run() {
            if (!running.get()) return;
            reshapeIfNeeded();
            main.postDelayed(this, 30_000);
        }
    };

    private String shapeNow() {
        android.content.SharedPreferences p = Agent.prefs(this);
        boolean allOff = EmergencyUnlock.isActive(this);
        boolean appCutOffs = !NetworkBlocklist.list(this).isEmpty() || p.getBoolean("internetOnlyApps", false) || Protection.internetOff(this) || Protection.hasAppInternetRules(this) || DataLimits.anyOver(this) || AppOrigin.anyClosed(this);
        // With "Cut the internet if the filter stops", whatever does not come through here is refused by Android: everything must come through.
        boolean vpnOn = AbesVpn.enabled(this);
        boolean light = !vpnOn && p.getString("filterLockdownKey", "").isEmpty() && (allOff || (!appCutOffs && (Protection.paused(this) || p.getBoolean("filterFast", false))));
        return (light ? "dns" : "full") + "|" + String.join(",", Protection.outside(this));
    }

    private static volatile DnsFilterVpnService current;

    /** An app came, went or changed: does the tunnel still leave out the right ones? (Otherwise noticed within half a minute.) */
    static void lookAgain() {
        final DnsFilterVpnService s = current;
        if (s != null) s.main.post(s::reshapeIfNeeded);
    }

    /** Rebuilds the tunnel when the shape it should have changed (a pause began or ended, an app was marked Not filtered...). */
    private synchronized void reshapeIfNeeded() {
        if (!running.get() || shapeNow().equals(shape)) return;
        ParcelFileDescriptor old = tun;
        try {
            establish();
        } catch (Exception e) {
            Log.w(TAG, "DNS filter could not change its shape: " + e);
            return;
        }
        int g = ++gen;
        final ParcelFileDescriptor now = tun;
        readerThread = new Thread(() -> readLoop(now, g), "mdm-dns-filter");
        readerThread.start();
        if (old != null) {
            try {
                old.close();
            } catch (IOException ignored) {
            }
        }
        Log.i(TAG, "DNS filter shape: " + shape);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        startForeground(2, notification());
        if (running.get()) reshapeIfNeeded();
        if (running.compareAndSet(false, true)) {
            try {
                establish();
                uidResolver = new UidResolver(this);
                tcpRelay = new TcpRelay(this, this, this::writePacket);
                udpRelay = new UdpRelay(this, this, this::writePacket);
                if (AbesVpn.enabled(this)) {
                    abesVpn = new AbesVpn();
                    abesVpn.start(this, this::writePacket);
                }
                final int g = gen;
                final ParcelFileDescriptor first = tun;
                readerThread = new Thread(() -> readLoop(first, g), "mdm-dns-filter");
                readerThread.start();
                main.postDelayed(recheck, 30_000);
                filterRunning = true;
                current = this;
            } catch (Exception e) {
                Log.w(TAG, "DNS filter failed to start: " + e);
                running.set(false);
                filterRunning = false;
                stopSelf();
            }
        }
        return START_STICKY;
    }

    @Override
    public void onRevoke() {
        stopSelf();
    }

    @Override
    public void onDestroy() {
        running.set(false);
        filterRunning = false;
        current = null;
        VpnFreeze.kick(this); // "Freeze apps if the filter stops": starts counting now
        main.removeCallbacks(recheck);
        if (readerThread != null) readerThread.interrupt();
        if (abesVpn != null) abesVpn.stop();
        if (tcpRelay != null) tcpRelay.shutdown();
        if (udpRelay != null) udpRelay.shutdown();
        closeTun();
        super.onDestroy();
    }

    /** Android's window for a Wi-Fi's own sign-in page. */
    static final String[] SIGN_IN = {"com.google.android.captiveportallogin", "com.android.captiveportallogin"};

    private void establish() throws IOException {
        String want = shapeNow();
        Builder builder = new Builder()
                .setSession("LockGuard DNS Filter")
                .setMtu(MTU)
                .addAddress(TUN_ADDRESS, 30)
                .addDnsServer(FAKE_DNS)
                .setBlocking(true);
        if (want.startsWith("dns")) {
            builder.addRoute(FAKE_DNS, 32); // only name lookups come here; the rest goes straight out
            // And what is meant for somebody else's name servers: a browser could ask those for every site the filter closes (NameServers).
            for (String ip : com.familymdm.agent.sitepolicy.NameServers.addresses()) builder.addRoute(ip, 32);
            // The longer kind of addresses (IPv6) goes straight out as well, the way it does without a filter; only those same name servers do not.
            builder.addAddress("fd6c:6f63:6b67::1", 126);
            for (String ip : com.familymdm.agent.sitepolicy.NameServers.longAddresses()) builder.addRoute(ip, 128);
        } else builder.addRoute("0.0.0.0", 0);
        // "Not filtered" apps skip this filter completely (full speed). A cut-off app is never let out this way.
        for (String pkg : want.substring(want.indexOf('|') + 1).split(",")) {
            if (pkg.isEmpty()) continue;
            try {
                builder.addDisallowedApplication(pkg);
            } catch (android.content.pm.PackageManager.NameNotFoundException ignored) {
            }
        }
        // Android's own window for the sign-in page of a hotel's or an airport's Wi-Fi: before the sign-in nothing else works there, the filter's
        // name lookups too. It only opens for such a page, has no address bar, and closes by itself after the sign-in.
        for (String pkg : SIGN_IN) {
            try {
                builder.addDisallowedApplication(pkg);
            } catch (android.content.pm.PackageManager.NameNotFoundException ignored) {
            }
        }
        // Critical: without this, this app's own network traffic -- including the DNS lookup it
        // needs to reach the dashboard at all -- gets captured by its own filter too. Any hiccup
        // in the relay logic above then breaks this app's own connectivity to the server, which
        // looks exactly like "the dashboard stopped hearing from the phone" (it did: this app
        // could no longer reach it) rather than like a DNS filter bug.
        try {
            builder.addDisallowedApplication(getPackageName());
        } catch (android.content.pm.PackageManager.NameNotFoundException e) {
            throw new IOException("could not exclude this app's own traffic: " + e.getMessage(), e);
        }
        ParcelFileDescriptor made = builder.establish();
        if (made == null) throw new IOException("establish() returned null -- VPN permission not granted");
        tun = made;
        shape = want;
    }

    private void closeTun() {
        if (tun != null) {
            try {
                tun.close();
            } catch (IOException ignored) {
            }
            tun = null;
        }
    }

    /** Title/text are admin-editable (AdminActivity's own "Notification text" setting) so the
     * filter's always-visible notification can say whatever the admin wants instead of a fixed
     * default -- the notification itself still can't be hidden (Android requires one for any
     * running foreground service), just worded however's wanted.
     *
     * Channel ID "dnsfilter2", not "dnsfilter" -- Android ignores importance on a channel ID that
     * already exists (by design, so a user's own manual override is never silently clobbered), so
     * the original "dnsfilter" channel (created back when this was IMPORTANCE_LOW) never actually
     * picked up IMPORTANCE_MIN on an already-enrolled phone, despite that change having shipped.
     * A fresh ID is the standard way around that -- the old "dnsfilter" channel is simply left
     * unused. */
    private Notification notification() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        NoBadge.install(nm, "dnsfilter3", "DNS filter", NotificationManager.IMPORTANCE_MIN, "dnsfilter2");
        return new Notification.Builder(this, "dnsfilter3")
                .setContentTitle(Agent.prefs(this).getString("dnsFilterNotifTitle", "LockGuard filter"))
                .setContentText(Agent.prefs(this).getString("dnsFilterNotifText", "Keeping you safe"))
                .setContentIntent(MainActivity.explainIntent(this, "filter"))
                .setSmallIcon(R.drawable.ic_shield)
                .build();
    }

    private void readLoop(ParcelFileDescriptor fd, int myGen) {
        FileInputStream in = new FileInputStream(fd.getFileDescriptor());
        byte[] buf = new byte[4096];
        while (running.get() && myGen == gen) { // a newer tunnel (another shape) has its own reader
            try {
                int len = in.read(buf);
                if (len <= 0) continue;
                handlePacket(buf, len);
            } catch (IOException e) {
                if (myGen != gen) return; // this tunnel was replaced and closed
                if (running.get()) Log.w(TAG, "DNS filter read failed: " + e);
            } catch (Exception e) {
                // Never let one bad packet kill the loop -- the worst case for a parse failure is
                // one unanswered query or one dropped connection, same as a hiccup on any flaky
                // network, not an outage for anything else.
                Log.w(TAG, "DNS filter packet handling failed: " + e);
            }
        }
    }

    private void writePacket(byte[] packet) {
        synchronized (writeLock) {
            try (FileOutputStream out = new FileOutputStream(tun.getFileDescriptor())) {
                out.write(packet);
            } catch (IOException e) {
                Log.w(TAG, "DNS filter write failed: " + e);
            }
        }
    }

    private void handlePacket(byte[] buf, int len) {
        if (len < 20) return; // shorter than any valid IPv4 header
        int version = (buf[0] >> 4) & 0xF;
        if (version != 4) return; // IPv6 not handled -- see class doc
        int ihl = (buf[0] & 0xF) * 4;
        if (ihl < 20 || len < ihl) return;
        int protocol = buf[9] & 0xFF;

        byte[] srcIp = {buf[12], buf[13], buf[14], buf[15]};
        byte[] dstIp = {buf[16], buf[17], buf[18], buf[19]};
        DashboardHost.refresh(this); // cheap: does nothing until 90 s have passed since the last try

        if (protocol == NetUtil.IPPROTO_TCP) {
            if (abesVpn != null && abesVpn.isConnected()) {
                abesVpn.forward(buf, len);
            } else {
                tcpRelay.handle(buf, ihl, len, srcIp, dstIp);
            }
            return;
        }
        if (protocol != NetUtil.IPPROTO_UDP) return; // ICMP and anything else: not handled, see class doc
        if (len < ihl + 8) return;

        int udpOffset = ihl;
        int srcPort = ((buf[udpOffset] & 0xFF) << 8) | (buf[udpOffset + 1] & 0xFF);
        int dstPort = ((buf[udpOffset + 2] & 0xFF) << 8) | (buf[udpOffset + 3] & 0xFF);
        int udpLength = ((buf[udpOffset + 4] & 0xFF) << 8) | (buf[udpOffset + 5] & 0xFF);

        if (dstPort != 53) {
            // "Turn the internet off" covers every other UDP flow too, QUIC above all: it is how Chrome and our Browser reach Google and YouTube,
            // and it has no hostname to check, so it is simply dropped for every app that may not use the internet right now -- except the
            // dashboard itself, which this phone must always be able to reach, whatever else is off (see DashboardHost). QUIC's destination
            // hostname is hidden inside encryption, so this goes by IP instead of by name.
            if (Protection.internetOff(this) && !DashboardHost.isDashboardIp(dstIp)) {
                String owner = null;
                try {
                    owner = uidResolver.packageFor(uidResolver.uidFor(NetUtil.IPPROTO_UDP,
                            new InetSocketAddress(InetAddress.getByAddress(srcIp), srcPort),
                            new InetSocketAddress(InetAddress.getByAddress(dstIp), dstPort)));
                } catch (Exception ignored) {
                }
                if (!Protection.internetAllowed(this, owner)) return;
            }
            // Not a DNS query -- plain NAT relay (QUIC on :443 is the common case).
            // QUIC hides the site's name, so while category filtering is on it is dropped: browsers then
            // fall back to the ordinary connection the filter can see.
            // Answered at once with "not available here" (instead of silently dropped), so the app switches to its ordinary
            // connection straight away rather than waiting for an answer that never comes.
            if (dstPort == 443 && BrowserCategoryFilter.blockQuic(this) || com.familymdm.agent.sitepolicy.NameServers.hidden(dstIp, dstPort) && BrowserCategoryFilter.byName(this)) {
                byte[] refusal = NetUtil.buildIcmpPortUnreachable(buf, ihl, len);
                if (refusal != null) writePacket(refusal);
                return;
            }
            if (abesVpn != null && abesVpn.isConnected()) {
                abesVpn.forward(buf, len);
                return;
            }
            int payloadLen = Math.min(udpLength, len - udpOffset) - 8;
            if (payloadLen <= 0) return;
            byte[] payload = new byte[payloadLen];
            System.arraycopy(buf, udpOffset + 8, payload, 0, payloadLen);
            udpRelay.handle(srcIp, dstIp, srcPort, dstPort, payload);
            return;
        }

        int dnsOffset = udpOffset + 8;
        int dnsLength = udpLength - 8;
        if (dnsLength <= 12 || dnsOffset + dnsLength > len) return; // shorter than a DNS header plus a question

        String qname = parseQuestionName(buf, dnsOffset, dnsOffset + dnsLength);
        int uid = -1;
        String pkg = null;
        try {
            uid = uidResolver.uidFor(NetUtil.IPPROTO_UDP,
                    new InetSocketAddress(InetAddress.getByAddress(srcIp), srcPort),
                    new InetSocketAddress(InetAddress.getByAddress(dstIp), 53));
            pkg = uidResolver.packageFor(uid);
        } catch (Exception ignored) {
        }
        if (BrowserSites.isBrowser(pkg)) FamilyDns.warm(this, this);
        boolean blocked = qname != null && blockedForApp(this, pkg, qname);
        if (qname != null) TrafficLog.add(this, TrafficLog.KIND_DNS, qname, uid, uidResolver.labelFor(uid), blocked);

        if (blocked) {
            byte[] response = buildNxdomain(buf, dnsOffset, dnsLength);
            // Reply's source is what the query was addressed to; its destination is what the
            // query came from (the querying app).
            if (response != null) writeDnsReply(dstIp, srcIp, dstPort, srcPort, response);
            SiteShut.refused(this, pkg);
            AppCheck.refused(this, pkg, qname);
            return;
        }

        // Not blocked: relay to a real resolver on a protected socket (bypasses this VPN itself,
        // so the relay's own traffic doesn't loop back into this same tunnel) and relay the real
        // answer back. Off the read loop's own thread so one slow lookup never blocks the next query.
        final byte[] query = new byte[dnsLength];
        System.arraycopy(buf, dnsOffset, query, 0, dnsLength);
        final byte[] origSrcIp = srcIp, origDstIp = dstIp;
        // Forced SafeSearch / YouTube Restricted Mode: give the search engine's own "safe" address instead.
        final String safeTarget = com.familymdm.agent.sitepolicy.SafeSearchDns.target(qname,
                !Protection.paused(this) && Agent.prefs(this).getBoolean("safeSearch", false),
                Protection.paused(this) ? "off" : Agent.prefs(this).getString("youtubeDns", "off"));
        if (safeTarget != null) {
            final int qtype = com.familymdm.agent.sitepolicy.SafeSearchDns.questionType(query);
            if (qtype == com.familymdm.agent.sitepolicy.SafeSearchDns.TYPE_A || qtype == com.familymdm.agent.sitepolicy.SafeSearchDns.TYPE_AAAA
                    || qtype == com.familymdm.agent.sitepolicy.SafeSearchDns.TYPE_HTTPS) {
                new Thread(() -> answerSafely(origSrcIp, origDstIp, srcPort, dstPort, query, safeTarget, qtype), "mdm-dns-safe").start();
                return;
            }
        }
        if (abesVpn != null && abesVpn.isConnected()) {
            abesVpn.forwardDns(buf, len);
            return;
        }
        final String asker = pkg;
        final int askerUid = uid;
        new Thread(() -> forward(origSrcIp, origDstIp, srcPort, dstPort, query, qname, asker, askerUid), "mdm-dns-relay").start();
    }

    /**
     * Is this site closed for this app? The one rule for every app's site names: used for the app's name lookups here, and by
     * the inspection proxy for apps that connect through it (the proxy looks the site up itself, so this filter never sees
     * those lookups). pkg may be null when the app could not be told.
     */
    static boolean blockedForApp(Context c, String pkg, String qname) {
        if (qname == null) return false;
        // The dashboard itself: never blocked by any rule on this list, whatever else is on or off (see DashboardHost/DashboardMatch).
        if (DashboardHost.isDashboardHost(c, qname)) return false;
        if (com.familymdm.agent.sitepolicy.NameServers.is(qname) && BrowserCategoryFilter.byName(c) && !Protection.skips(c, pkg)) return true; // it would ask there for what is closed here
        if (YoutubeOnly.blocks(c, pkg, qname)) return true; // YouTube only in the apps the parent allows
        if (NetworkBlocklist.isBlocked(c, pkg) || !Protection.internetAllowed(c, pkg)) {
            // A network-blocked app only ever gets what's on its own allow list -- the
            // device-wide DnsAllowlist does NOT apply here, on purpose (see PerAppDnsAllowlist).
            return !PerAppDnsAllowlist.allows(c, pkg, qname);
        }
        // Website hours close a site even when it is on the always-allowed list: the hours are the rule for that site.
        // Sites blocked in this very app count even when the app is "not filtered" (that only turns the general filter off for it).
        return !Protection.paused(c) && ((!Protection.skips(c, pkg) && (((DnsBlocklist.blocks(c, qname) || BrowserCategoryFilter.blocks(c, pkg, qname) || BlockedWords.blocksHost(c, qname)) && !DnsAllowlist.allows(c, qname)) || SiteSchedules.closed(c, qname))) || AppSiteBlocks.blocks(c, pkg, qname));
    }

    private void forward(byte[] origSrcIp, byte[] origDstIp, int origSrcPort, int origDstPort, byte[] query, String qname, String pkg, int uid) {
        try {
            byte[] answer;
            if (FamilyDns.judges(this, pkg, qname)) {
                FamilyDns.Verdict v = FamilyDns.look(this, qname, query, this);
                if (v.closed) {
                    TrafficLog.add(this, TrafficLog.KIND_DNS, qname, uid, uidResolver.labelFor(uid), true);
                    byte[] none = buildNxdomain(query, 0, query.length);
                    if (none != null) writeDnsReply(origDstIp, origSrcIp, origDstPort, origSrcPort, none);
                    SiteShut.refused(this, pkg);
                    AppCheck.refused(this, pkg, qname);
                    return;
                }
                answer = v.answer;
            } else answer = FamilyDns.ask(FamilyDns.PLAIN, query, this);
            if (RealYoutube.on(this) && RealYoutube.is(qname)) { // the network would answer with its own Restricted Mode
                byte[] real = RealYoutube.answer(query, this);
                if (real != null) answer = real;
            }
            if (answer == null) return; // like a lookup that got lost on any network: the app asks again
            // Keep answers short-lived, so a rule that changes (a pause that ends, another filter level) applies within a minute
            // instead of whenever the phone's own DNS memory lets go of the old answer.
            // The light filter is there to cost nothing: five minutes, so that a page opened again asks nobody.
            answer = com.familymdm.agent.sitepolicy.SafeSearchDns.capTtl(answer, shape.startsWith("dns") ? 300 : 60);
            writeDnsReply(origDstIp, origSrcIp, origDstPort, origSrcPort, answer);
        } catch (Exception e) {
            // An unanswered lookup here behaves exactly like one dropped on any flaky network --
            // the app's own DNS client retries or gives up; nothing else is affected.
        }
    }

    private static final class SafeEntry {
        final java.util.List<byte[]> ips;
        final long expires;

        SafeEntry(java.util.List<byte[]> ips, long expires) {
            this.ips = ips;
            this.expires = expires;
        }
    }

    private final java.util.concurrent.ConcurrentHashMap<String, SafeEntry> safeCache = new java.util.concurrent.ConcurrentHashMap<>();

    /**
     * Answers a lookup for a search engine or YouTube with the address of its "safe" host. Only the
     * plain address question gets addresses; the IPv6 and HTTPS-record questions are answered "none",
     * so the app falls back to the plain address. If the safe host cannot be found, the lookup is
     * passed on untouched rather than breaking the site.
     */
    private void answerSafely(byte[] origSrcIp, byte[] origDstIp, int origSrcPort, int origDstPort, byte[] query, String target, int qtype) {
        byte[] reply;
        if (qtype != com.familymdm.agent.sitepolicy.SafeSearchDns.TYPE_A) {
            reply = com.familymdm.agent.sitepolicy.SafeSearchDns.answer(query, new java.util.ArrayList<byte[]>(), 60);
        } else {
            java.util.List<byte[]> ips = safeAddresses(target);
            reply = ips.isEmpty() ? null : com.familymdm.agent.sitepolicy.SafeSearchDns.answer(query, ips, 60);
        }
        if (reply == null) {
            forward(origSrcIp, origDstIp, origSrcPort, origDstPort, query, null, null, -1);
            return;
        }
        writeDnsReply(origDstIp, origSrcIp, origDstPort, origSrcPort, reply);
    }

    private java.util.List<byte[]> safeAddresses(String target) {
        long now = System.currentTimeMillis();
        SafeEntry cached = safeCache.get(target);
        if (cached != null && cached.expires > now) return cached.ips;
        java.util.List<byte[]> ips = new java.util.ArrayList<>();
        byte[] a = FamilyDns.ask(FamilyDns.PLAIN, com.familymdm.agent.sitepolicy.SafeSearchDns.buildQuery((int) (now & 0xffff), target), this);
        if (a != null) ips = com.familymdm.agent.sitepolicy.SafeSearchDns.parseA(a);
        if (ips.isEmpty()) ips = com.familymdm.agent.sitepolicy.SafeSearchDns.fallback(target);
        if (!ips.isEmpty()) safeCache.put(target, new SafeEntry(ips, now + 30 * 60 * 1000L));
        return ips;
    }

    /** Builds a full IPv4+UDP packet and writes it into the tunnel as a reply. */
    private void writeDnsReply(byte[] replySrcIp, byte[] replyDstIp, int replySrcPort, int replyDstPort, byte[] dnsMessage) {
        writePacket(NetUtil.buildUdpPacket(replySrcIp, replyDstIp, replySrcPort, replyDstPort, dnsMessage));
    }

    /** The first (and, for ordinary app lookups, only) question's QNAME, dotted and lowercased.
     * Bails out (returns null) rather than guess on anything unexpected, including a compression
     * pointer -- not valid in a question section to begin with, and not worth the risk of
     * misreading past the end of the buffer for traffic this was never meant to handle. */
    private static String parseQuestionName(byte[] buf, int dnsStart, int dnsEnd) {
        int pos = dnsStart + 12; // past the 12-byte DNS header
        if (pos >= dnsEnd) return null;
        StringBuilder sb = new StringBuilder();
        int guard = 0;
        while (pos < dnsEnd && guard++ < 128) {
            int len = buf[pos] & 0xFF;
            if (len == 0) break;
            if ((len & 0xC0) == 0xC0) return null;
            pos++;
            if (pos + len > dnsEnd) return null;
            if (sb.length() > 0) sb.append('.');
            sb.append(new String(buf, pos, len, java.nio.charset.StandardCharsets.US_ASCII));
            pos += len;
        }
        return sb.length() == 0 ? null : sb.toString().toLowerCase(java.util.Locale.ROOT);
    }

    /** A minimal NXDOMAIN reply: the query's own ID, standard response flags, the question echoed
     * back verbatim (most resolvers and clients expect that to match their own query), zero
     * answer/authority/additional records. */
    private static byte[] buildNxdomain(byte[] buf, int dnsStart, int dnsLength) {
        int qStart = dnsStart + 12;
        int pos = qStart;
        int end = dnsStart + dnsLength;
        int guard = 0;
        while (pos < end && guard++ < 128) {
            int len = buf[pos] & 0xFF;
            pos++;
            if (len == 0) break;
            if ((len & 0xC0) == 0xC0) return null;
            pos += len;
        }
        pos += 4; // QTYPE + QCLASS
        if (pos > end) return null;
        int questionLen = pos - qStart;
        byte[] out = new byte[12 + questionLen];
        out[0] = buf[dnsStart];
        out[1] = buf[dnsStart + 1]; // echo the query's own transaction ID
        out[2] = (byte) 0x81; // QR=1 (response), Opcode=0, AA=0, TC=0, RD=1
        out[3] = (byte) 0x83; // RA=1, Z=0, RCODE=3 (NXDOMAIN)
        out[4] = 0;
        out[5] = 1; // QDCOUNT=1
        out[6] = 0;
        out[7] = 0; // ANCOUNT=0
        out[8] = 0;
        out[9] = 0; // NSCOUNT=0
        out[10] = 0;
        out[11] = 0; // ARCOUNT=0
        System.arraycopy(buf, qStart, out, 12, questionLen);
        return out;
    }
}
