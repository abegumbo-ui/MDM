package com.familymdm.agent;

import android.net.VpnService;
import android.os.SystemClock;
import android.util.Log;

import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URL;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;

/**
 * Name lookups through an encrypted connection to one name server. The ordinary ones (UDP 53) can be answered by anybody on the way: some home internet
 * boxes and hotels answer all of them themselves, whoever was asked (seen on the A16's Wi-Fi), and then a server for families never hears the question.
 * One connection stays open and carries many lookups at a time, so each takes one trip there and back, the same as an ordinary one. When it was closed
 * for want of use, the next lookup opens it again. A network that lets nobody use that port (853): the same over https.
 */
final class SealedDns {
    private final String host;
    private final String[] ips;
    private final AtomicInteger next = new AtomicInteger((int) (System.nanoTime() & 0x7fff));
    private final Object opening = new Object();
    private volatile Line line;
    private volatile long noPortUntil;

    SealedDns(String host, String... ips) {
        this.host = host;
        this.ips = ips;
    }

    private static final class Waiting {
        final CountDownLatch come = new CountDownLatch(1);
        volatile byte[] answer;
    }

    /** One open connection, and who waits for what on it. */
    private static final class Line {
        final SSLSocket socket;
        final OutputStream out;
        final Map<Integer, Waiting> waiting = new ConcurrentHashMap<>();
        volatile boolean dead;

        Line(SSLSocket s) throws Exception {
            socket = s;
            out = s.getOutputStream();
        }

        void read() {
            try {
                DataInputStream in = new DataInputStream(socket.getInputStream());
                while (!dead) {
                    byte[] b = new byte[in.readUnsignedShort()];
                    in.readFully(b);
                    if (b.length < 12) continue;
                    Waiting w = waiting.remove(((b[0] & 0xff) << 8) | (b[1] & 0xff));
                    if (w == null) continue;
                    w.answer = b;
                    w.come.countDown();
                }
            } catch (Exception closed) {
                // the server hung up, or the phone changed networks
            }
            end();
        }

        void end() {
            dead = true;
            try {
                socket.close();
            } catch (Exception ignored) {
            }
            for (Waiting w : waiting.values()) w.come.countDown();
            waiting.clear();
        }
    }

    /** The answer to a lookup, or null. vpn: LockGuard's filter, whose own connections go past itself; null elsewhere. */
    byte[] ask(byte[] query, int ms, VpnService vpn) {
        if (query == null || query.length < 12) return null;
        long until = SystemClock.elapsedRealtime() + ms;
        for (int i = 0; i < 2; i++) { // the second time on a new connection: the old one was dead without a word
            if (SystemClock.elapsedRealtime() < noPortUntil) break;
            Line l = line(vpn);
            if (l == null) break;
            byte[] a = over(l, query, Math.min(i == 0 ? 1300 : 2500, until - SystemClock.elapsedRealtime()));
            if (a != null) return a;
            l.end();
            if (SystemClock.elapsedRealtime() >= until) return null;
        }
        return overHttps(query, (int) Math.max(1500, until - SystemClock.elapsedRealtime()));
    }

    private byte[] over(Line l, byte[] query, long ms) {
        if (ms <= 0) return null;
        int id = next.incrementAndGet() & 0xffff;
        Waiting w = new Waiting();
        l.waiting.put(id, w);
        byte[] m = new byte[query.length + 2];
        m[0] = (byte) (query.length >> 8);
        m[1] = (byte) query.length;
        System.arraycopy(query, 0, m, 2, query.length);
        m[2] = (byte) (id >> 8); // a number of its own: two apps can use the same one
        m[3] = (byte) id;
        try {
            synchronized (l.out) {
                l.out.write(m);
                l.out.flush();
            }
            w.come.await(ms, TimeUnit.MILLISECONDS);
        } catch (Exception e) {
            return null;
        } finally {
            l.waiting.remove(id);
        }
        byte[] a = w.answer;
        if (a == null) return null;
        a[0] = query[0];
        a[1] = query[1];
        return a;
    }

    private Line line(VpnService vpn) {
        Line l = line;
        if (l != null && !l.dead) return l;
        synchronized (opening) {
            l = line;
            if (l != null && !l.dead) return l;
            if (SystemClock.elapsedRealtime() < noPortUntil) return null;
            for (String ip : ips) {
                Socket raw = new Socket();
                try {
                    if (vpn != null) vpn.protect(raw);
                    raw.setTcpNoDelay(true);
                    raw.connect(new InetSocketAddress(ip, 853), 1500);
                    raw.setSoTimeout(3000);
                    SSLSocket s = (SSLSocket) ((SSLSocketFactory) SSLSocketFactory.getDefault()).createSocket(raw, host, 853, true);
                    s.startHandshake();
                    if (!HttpsURLConnection.getDefaultHostnameVerifier().verify(host, s.getSession())) throw new Exception("not " + host);
                    s.setSoTimeout(0);
                    final Line n = new Line(s);
                    Thread t = new Thread(n::read, "mdm-sealed-dns");
                    t.setDaemon(true);
                    t.start();
                    line = n;
                    return n;
                } catch (Exception e) {
                    try {
                        raw.close();
                    } catch (Exception ignored) {
                    }
                    Log.i("MdmAgent", "sealed lookups: " + host + " at " + ip + ": " + e);
                }
            }
            noPortUntil = SystemClock.elapsedRealtime() + 5 * 60_000L;
            return null;
        }
    }

    private byte[] overHttps(byte[] query, int ms) {
        HttpsURLConnection h = null;
        try {
            h = (HttpsURLConnection) new URL("https://" + host + "/dns-query").openConnection(java.net.Proxy.NO_PROXY);
            h.setConnectTimeout(ms);
            h.setReadTimeout(ms);
            h.setRequestMethod("POST");
            h.setDoOutput(true);
            h.setRequestProperty("Content-Type", "application/dns-message");
            h.setRequestProperty("Accept", "application/dns-message");
            h.setFixedLengthStreamingMode(query.length);
            try (OutputStream o = h.getOutputStream()) {
                o.write(query);
            }
            if (h.getResponseCode() != 200) return null;
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] buf = new byte[2048];
            try (InputStream in = h.getInputStream()) { // read to its end and not cut: Android keeps the connection for the next one
                int n;
                while ((n = in.read(buf)) > 0 && b.size() < 65536) b.write(buf, 0, n);
            }
            return b.size() < 12 ? null : b.toByteArray();
        } catch (Exception e) {
            if (h != null) h.disconnect();
            return null;
        }
    }
}
