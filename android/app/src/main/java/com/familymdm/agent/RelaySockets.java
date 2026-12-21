package com.familymdm.agent;

import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URL;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SNIHostName;
import javax.net.ssl.SSLParameters;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;

/**
 * The Raspberry Pi's public address (Tailscale) stands for several relays. Seen on 2026-12-21: two of the three took the connection and then
 * never passed it on, so whoever landed on one waited until the timeout and the phone went to the slower backup. Android only tries the next
 * address when connecting fails, not when a relay stalls afterwards. Here every address gets a few seconds to finish the secure handshake,
 * the next one is tried otherwise, and the one that worked goes first the next time. Certificates are checked exactly as usual.
 */
final class RelaySockets extends SSLSocketFactory {
    private static final int CONNECT_MS = 4000, HANDSHAKE_MS = 5000;
    private static volatile InetAddress lastGood;
    private final SSLSocketFactory real = HttpsURLConnection.getDefaultSSLSocketFactory();

    /** Uses this for the connection when it goes to the Pi's relayed address; any other server is left alone. */
    static void use(java.net.HttpURLConnection c, URL url) {
        if (c instanceof HttpsURLConnection && url.getHost().endsWith(".ts.net")) ((HttpsURLConnection) c).setSSLSocketFactory(new RelaySockets());
    }

    @Override
    public Socket createSocket(Socket s, String host, int port, boolean autoClose) throws IOException {
        try {
            s.close(); // connected to whichever address came first; each is tried properly below
        } catch (IOException ignored) {
        }
        List<InetAddress> all = new ArrayList<>();
        Collections.addAll(all, InetAddress.getAllByName(host));
        InetAddress good = lastGood;
        if (good != null && all.remove(good)) all.add(0, good);
        IOException last = null;
        for (InetAddress a : all) {
            Socket raw = new Socket(java.net.Proxy.NO_PROXY);
            try {
                raw.connect(new InetSocketAddress(a, port), CONNECT_MS);
                raw.setSoTimeout(HANDSHAKE_MS);
                SSLSocket ssl = (SSLSocket) real.createSocket(raw, host, port, true);
                SSLParameters p = ssl.getSSLParameters();
                p.setServerNames(Collections.singletonList(new SNIHostName(host)));
                ssl.setSSLParameters(p);
                ssl.startHandshake();
                lastGood = a;
                return ssl; // the caller sets its own read timeout and checks that the certificate is for this host
            } catch (IOException e) {
                last = e;
                if (a.equals(lastGood)) lastGood = null;
                try {
                    raw.close();
                } catch (IOException ignored) {
                }
            }
        }
        throw last == null ? new IOException("no address for " + host) : last;
    }

    @Override
    public Socket createSocket() throws IOException {
        return real.createSocket();
    }

    @Override
    public Socket createSocket(String host, int port) throws IOException {
        return real.createSocket(host, port);
    }

    @Override
    public Socket createSocket(String host, int port, InetAddress local, int localPort) throws IOException {
        return real.createSocket(host, port, local, localPort);
    }

    @Override
    public Socket createSocket(InetAddress host, int port) throws IOException {
        return real.createSocket(host, port);
    }

    @Override
    public Socket createSocket(InetAddress host, int port, InetAddress local, int localPort) throws IOException {
        return real.createSocket(host, port, local, localPort);
    }

    @Override
    public String[] getDefaultCipherSuites() {
        return real.getDefaultCipherSuites();
    }

    @Override
    public String[] getSupportedCipherSuites() {
        return real.getSupportedCipherSuites();
    }
}
