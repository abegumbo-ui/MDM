package com.familymdm.agent;

import android.content.Context;
import android.net.VpnService;
import android.os.SystemClock;
import android.util.Log;

import androidx.webkit.ProxyConfig;
import androidx.webkit.ProxyController;
import androidx.webkit.WebViewFeature;

import com.familymdm.agent.sitepolicy.SafeSearchDns;

import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * "Ignore the network's YouTube filter" (dashboard: YouTube, More; off unless the parent wants it). Some Wi-Fi networks answer every lookup of YouTube with the
 * address of its Restricted Mode, whichever name server was asked: no comments, many videos missing. Then this phone asks for YouTube's real address over
 * an encrypted connection, for every app (the filter), for browsers that go through Inspection, and for our own YouTube. What the parent closed stays
 * closed: these are only addresses. Not with the parent's own Restricted Mode, which is the same thing on purpose.
 */
final class RealYoutube {
    private RealYoutube() {}

    private static final SealedDns ASK = new SealedDns("one.one.one.one", "1.1.1.1", "1.0.0.1");

    static boolean on(Context c) {
        return Agent.prefs(c).getBoolean("youtubeReal", false) && "off".equals(Agent.prefs(c).getString("youtubeDns", "off"));
    }

    /** The names that a network's Restricted Mode takes over (Google's own list). */
    static boolean is(String host) {
        if (host == null) return false;
        String h = host.toLowerCase(java.util.Locale.ROOT);
        return h.equals("www.youtube.com") || h.equals("m.youtube.com") || h.equals("youtube.com") || h.equals("music.youtube.com") || h.equals("youtubei.googleapis.com")
                || h.equals("youtube.googleapis.com") || h.equals("www.youtube-nocookie.com") || h.endsWith(".youtube.com");
    }

    /** The real answer to this lookup, or null when it could not be asked. */
    static byte[] answer(byte[] query, VpnService vpn) {
        return ASK.ask(query, 3500, vpn);
    }

    private static final class Known {
        final String ip;
        final long until;

        Known(String ip, long until) {
            this.ip = ip;
            this.until = until;
        }
    }

    private static final Map<String, Known> KNOWN = new ConcurrentHashMap<>();

    /** YouTube's real address, for LockGuard's own connections (they do not go through the filter); null when it is not known. */
    static String address(Context c, String host) {
        if (!on(c) || !is(host)) return null;
        Known k = KNOWN.get(host);
        if (k != null && SystemClock.elapsedRealtime() < k.until) return k.ip;
        try {
            byte[] a = answer(SafeSearchDns.buildQuery((int) (System.nanoTime() & 0xffff), host), null);
            List<byte[]> ips = a == null ? java.util.Collections.emptyList() : SafeSearchDns.parseA(a);
            if (ips.isEmpty()) return k == null ? null : k.ip;
            String ip = InetAddress.getByAddress(ips.get(0)).getHostAddress();
            KNOWN.put(host, new Known(ip, SystemClock.elapsedRealtime() + 5 * 60_000L));
            return ip;
        } catch (Exception e) {
            return k == null ? null : k.ip;
        }
    }

    /* ---------------- our own YouTube (a web view looks names up by itself, past the filter) ---------------- */

    private static ServerSocket door;

    /** Sends the web views of LockGuard to YouTube through a small door on the phone itself that knows the real address; the pages stay sealed all the way. */
    static void webViews(Context context) {
        final Context c = context.getApplicationContext();
        try {
            if (!WebViewFeature.isFeatureSupported(WebViewFeature.PROXY_OVERRIDE) || !WebViewFeature.isFeatureSupported(WebViewFeature.PROXY_OVERRIDE_REVERSE_BYPASS)) return;
            if (!on(c)) {
                if (door == null) return;
                ProxyController.getInstance().clearProxyOverride(Runnable::run, () -> { });
                close();
                return;
            }
            if (door != null) return;
            door = new ServerSocket(0, 64, InetAddress.getByName("127.0.0.1"));
            final ServerSocket d = door;
            Thread t = new Thread(() -> {
                while (!d.isClosed()) {
                    try {
                        final Socket s = d.accept();
                        run(() -> serve(c, s));
                    } catch (Exception e) {
                        return;
                    }
                }
            }, "mdm-yt-door");
            t.setDaemon(true);
            t.start();
            ProxyController.getInstance().setProxyOverride(new ProxyConfig.Builder().addProxyRule("127.0.0.1:" + d.getLocalPort())
                    .addBypassRule("*.youtube.com").addBypassRule("youtubei.googleapis.com").addBypassRule("youtube.googleapis.com").addBypassRule("*.youtube-nocookie.com")
                    .setReverseBypassEnabled(true).build(), Runnable::run, () -> { });
        } catch (Exception e) {
            Log.w("MdmAgent", "own YouTube, real address: " + e);
            close();
        }
    }

    private static void close() {
        try {
            if (door != null) door.close();
        } catch (Exception ignored) {
        }
        door = null;
    }

    private static void run(Runnable r) {
        Thread t = new Thread(r, "mdm-yt-pass");
        t.setDaemon(true);
        t.start();
    }

    /** One "CONNECT www.youtube.com:443", then the bytes both ways. Only to YouTube. */
    private static void serve(Context c, Socket s) {
        Socket up = null;
        try {
            s.setSoTimeout(15_000);
            InputStream in = s.getInputStream();
            StringBuilder head = new StringBuilder();
            for (int b; head.length() < 8192 && (b = in.read()) >= 0; ) {
                head.append((char) b);
                if (head.length() > 3 && head.substring(head.length() - 4).equals("\r\n\r\n")) break;
            }
            String[] first = head.toString().split("\r\n", 2)[0].split(" ");
            int colon = first.length > 1 ? first[1].lastIndexOf(':') : -1;
            String host = colon < 0 ? "" : first[1].substring(0, colon);
            if (!"CONNECT".equals(first[0]) || !is(host)) {
                s.getOutputStream().write("HTTP/1.1 403 Forbidden\r\n\r\n".getBytes());
                s.close();
                return;
            }
            String ip = address(c, host);
            up = new Socket();
            up.setTcpNoDelay(true);
            up.connect(new InetSocketAddress(ip == null ? host : ip, Integer.parseInt(first[1].substring(colon + 1))), 12_000);
            s.getOutputStream().write("HTTP/1.1 200 OK\r\n\r\n".getBytes());
            s.setSoTimeout(0);
            s.setTcpNoDelay(true);
            final Socket a = s, b = up;
            run(() -> pour(a, b));
            pour(b, a);
        } catch (Exception e) {
            try {
                s.close();
                if (up != null) up.close();
            } catch (Exception ignored) {
            }
        }
    }

    private static void pour(Socket from, Socket to) {
        try {
            byte[] b = new byte[32 * 1024];
            InputStream in = from.getInputStream();
            OutputStream out = to.getOutputStream();
            for (int n; (n = in.read(b)) >= 0; ) {
                out.write(b, 0, n);
                out.flush();
            }
        } catch (Exception ignored) {
        }
        try {
            from.close();
            to.close();
        } catch (Exception ignored) {
        }
    }
}
