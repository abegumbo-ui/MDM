package com.familymdm.otgsetup;

import android.content.Context;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.os.Build;
import android.util.Log;

import org.bouncycastle.asn1.x500.X500Name;
import org.bouncycastle.cert.jcajce.JcaX509CertificateConverter;
import org.bouncycastle.cert.jcajce.JcaX509v3CertificateBuilder;
import org.bouncycastle.operator.jcajce.JcaContentSignerBuilder;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.math.BigInteger;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.nio.file.Files;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PrivateKey;
import java.security.cert.Certificate;
import java.security.cert.CertificateFactory;
import java.security.spec.PKCS8EncodedKeySpec;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import io.github.muntashirakon.adb.AbsAdbConnectionManager;
import io.github.muntashirakon.adb.AdbPairingRequiredException;
import io.github.muntashirakon.adb.AdbStream;

/**
 * A phone reached over Wi-Fi with Android's "Wireless debugging" (Android 11 and newer): either THIS phone itself
 * (it talks to its own wireless debugging) or another phone on the same Wi-Fi.
 *
 * The first time, the two have to be paired with the 6-digit code that phone shows under Wireless debugging >
 * "Pair device with pairing code". After that, as long as Wireless debugging stays on, this app connects again on its
 * own. The pairing and the connection are encrypted (TLS); the library is LibADB Android (Apache-2.0).
 *
 * The ports change every time Wireless debugging is switched on, so they are found the way a computer finds them:
 * the phone announces them on the Wi-Fi (mDNS: "_adb-tls-pairing._tcp" and "_adb-tls-connect._tcp").
 */
final class WifiLink implements Link {
    static final String PAIRING = "_adb-tls-pairing._tcp.";
    static final String CONNECT = "_adb-tls-connect._tcp.";

    private static final String TAG = "PhoneSetup";

    private final Manager adb;

    private WifiLink(Manager adb) {
        this.adb = adb;
    }

    // ---------------- this app's own key ----------------

    /** This app's key and certificate for wireless debugging, made once and kept (the phone remembers it when paired). */
    static final class Manager extends AbsAdbConnectionManager {
        private final PrivateKey key;
        private final Certificate cert;

        Manager(Context c) throws Exception {
            setApi(Build.VERSION_CODES.R); // wireless debugging only exists on Android 11 and newer
            setTimeout(20, TimeUnit.SECONDS);
            File kf = new File(c.getFilesDir(), "wifi-adb.key"), cf = new File(c.getFilesDir(), "wifi-adb.crt");
            if (kf.exists() && cf.exists()) {
                key = KeyFactory.getInstance("RSA").generatePrivate(new PKCS8EncodedKeySpec(Files.readAllBytes(kf.toPath())));
                try (InputStream in = new FileInputStream(cf)) {
                    cert = CertificateFactory.getInstance("X.509").generateCertificate(in);
                }
            } else {
                KeyPairGenerator g = KeyPairGenerator.getInstance("RSA");
                g.initialize(2048);
                KeyPair kp = g.generateKeyPair();
                X500Name name = new X500Name("CN=Family MDM Phone Setup");
                long now = System.currentTimeMillis();
                JcaX509v3CertificateBuilder b = new JcaX509v3CertificateBuilder(name, BigInteger.valueOf(now), new Date(now - 86400000L),
                        new Date(now + 20L * 365 * 86400000L), name, kp.getPublic());
                cert = new JcaX509CertificateConverter().getCertificate(b.build(new JcaContentSignerBuilder("SHA256withRSA").build(kp.getPrivate())));
                key = kp.getPrivate();
                write(kf, key.getEncoded());
                write(cf, cert.getEncoded());
            }
        }

        private static void write(File f, byte[] data) throws IOException {
            try (OutputStream o = new java.io.FileOutputStream(f)) {
                o.write(data);
            }
        }

        @Override
        protected PrivateKey getPrivateKey() {
            return key;
        }

        @Override
        protected Certificate getCertificate() {
            return cert;
        }

        @Override
        protected String getDeviceName() {
            return "Family MDM Phone Setup";
        }
    }

    // ---------------- finding the ports ----------------

    /** One phone's announcement on the Wi-Fi: its address and port. */
    static final class Found {
        final String host;
        final int port;

        Found(String host, int port) {
            this.host = host;
            this.port = port;
        }
    }

    /** This phone's own addresses (to tell its own announcement apart from other phones'). */
    static Set<String> ownAddresses() {
        Set<String> out = new HashSet<>();
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces()))
                for (InetAddress a : Collections.list(ni.getInetAddresses()))
                    if (a instanceof Inet4Address) out.add(a.getHostAddress());
        } catch (Exception ignored) {
        }
        return out;
    }

    /**
     * Which announcement is wanted: `host` only that address, `name` only that announced name (null: any), `serial` only
     * the phone with that serial number (its connection is announced as "adb-SERIAL-xxxxxx").
     */
    static final class Want {
        final String host, name, serial;
        final boolean self;

        private Want(String host, String name, String serial, boolean self) {
            this.host = host;
            this.name = name;
            this.serial = serial;
            this.self = self;
        }

        static Want thisPhone() {
            return new Want(null, null, null, true);
        }

        static Want otherPhone(String host) {
            return new Want(host, null, null, false);
        }

        static Want named(String name) {
            return new Want(null, name, null, false);
        }

        static Want serial(String serial) {
            return new Want(null, null, serial, false);
        }
    }

    /**
     * Listens on the Wi-Fi for up to `seconds` for phones announcing `type`, or until `stop` says so.
     * Returns what was found (empty when nothing answered in time).
     */
    static List<Found> discover(Context c, String type, Want want, int seconds, java.util.function.BooleanSupplier stop) throws IOException {
        NsdManager nsd = (NsdManager) c.getSystemService(Context.NSD_SERVICE);
        Map<String, NsdServiceInfo> seen = new ConcurrentHashMap<>();
        AtomicInteger failed = new AtomicInteger();
        NsdManager.DiscoveryListener l = new NsdManager.DiscoveryListener() {
            @Override
            public void onStartDiscoveryFailed(String t, int e) {
                failed.set(e == 0 ? -1 : e);
            }

            @Override
            public void onStopDiscoveryFailed(String t, int e) {
            }

            @Override
            public void onDiscoveryStarted(String t) {
            }

            @Override
            public void onDiscoveryStopped(String t) {
            }

            @Override
            public void onServiceFound(NsdServiceInfo s) {
                Log.i(TAG, "found " + type + " " + s.getServiceName());
                seen.put(s.getServiceName(), s);
            }

            @Override
            public void onServiceLost(NsdServiceInfo s) {
                seen.remove(s.getServiceName());
            }
        };
        List<Found> out = new ArrayList<>();
        Set<String> own = ownAddresses();
        long end = System.currentTimeMillis() + seconds * 1000L;
        nsd.discoverServices(type, NsdManager.PROTOCOL_DNS_SD, l);
        try {
            while (out.isEmpty() && System.currentTimeMillis() < end && !stop.getAsBoolean()) {
                if (failed.get() != 0) throw new IOException("Android could not search the Wi-Fi (error " + failed.get() + "). Turn Wi-Fi off and on, and try again.");
                Thread.sleep(300);
                // Every phone still announced is asked again on each round: the first answer often gets lost on the Wi-Fi.
                for (NsdServiceInfo s : new ArrayList<>(seen.values())) {
                    if (want.name != null && !want.name.equals(s.getServiceName())) continue;
                    if (want.serial != null && !s.getServiceName().startsWith("adb-" + want.serial + "-")) continue;
                    Found f = resolve(nsd, s);
                    if (f == null) continue;
                    if (want.host != null && !want.host.equals(f.host)) continue;
                    if (want.self != own.contains(f.host)) continue;
                    out.add(want.self ? new Found("127.0.0.1", f.port) : f);
                }
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } finally {
            try {
                nsd.stopServiceDiscovery(l);
            } catch (Exception ignored) {
            }
        }
        Log.i(TAG, type + ": " + out.size() + " usable of " + seen.size() + " announced");
        return out;
    }

    @SuppressWarnings("deprecation")
    private static Found resolve(NsdManager nsd, NsdServiceInfo s) throws InterruptedException {
        AtomicReference<Found> r = new AtomicReference<>();
        CountDownLatch done = new CountDownLatch(1);
        nsd.resolveService(s, new NsdManager.ResolveListener() {
            @Override
            public void onResolveFailed(NsdServiceInfo i, int e) {
                Log.i(TAG, "no address for " + i.getServiceName() + " (error " + e + ")");
                done.countDown();
            }

            @Override
            public void onServiceResolved(NsdServiceInfo i) {
                List<InetAddress> all = Build.VERSION.SDK_INT >= 34 ? i.getHostAddresses() : Collections.singletonList(i.getHost());
                for (InetAddress a : all)
                    if (a instanceof Inet4Address) r.set(new Found(a.getHostAddress(), i.getPort()));
                Log.i(TAG, i.getServiceName() + " is at " + all + " port " + i.getPort());
                done.countDown();
            }
        });
        done.await(5, TimeUnit.SECONDS);
        return r.get();
    }
    // ---------------- pairing and connecting ----------------

    /** Pairs with the code that phone shows. Throws with a plain message when the code or the port was wrong. */
    static void pair(Context c, String host, int port, String code) throws Exception {
        try {
            if (!new Manager(c.getApplicationContext()).pair(host, port, code.trim())) throw new IOException("the phone said no");
            Log.i(TAG, "paired with " + host + ":" + port);
        } catch (Exception e) {
            Log.w(TAG, "pairing with " + host + ":" + port + " failed", e);
            throw new IOException("Pairing did not work (" + (e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage())
                    + "). Check the code, keep the 'Pair with code' window open on that phone, and try again.");
        }
    }

    /** Connects to a phone already paired with this app. */
    static WifiLink connect(Context c, String host, int port) throws Exception {
        Manager m = new Manager(c.getApplicationContext());
        try {
            if (!m.connect(host, port) && !m.isConnected()) throw new IOException("That phone did not answer on " + host + ":" + port + ".");
        } catch (AdbPairingRequiredException e) {
            throw new IOException("That phone is not paired with this app yet: pair it first with the 6-digit code.");
        }
        Log.i(TAG, "connected to " + host + ":" + port);
        return new WifiLink(m);
    }

    /**
     * Connects right after pairing. The phone can take a while to announce its connection, and changes the port when
     * Wireless debugging restarts, so it is looked up again before every try.
     */
    static WifiLink connectPaired(Context c, Want want, java.util.function.BooleanSupplier stop) throws Exception {
        Exception last = null;
        long end = System.currentTimeMillis() + 60_000L;
        while (System.currentTimeMillis() < end && !stop.getAsBoolean()) {
            for (Found f : discover(c, CONNECT, want, 15, stop)) {
                try {
                    return connect(c, f.host, f.port);
                } catch (Exception e) {
                    Log.w(TAG, "connecting to " + f.host + ":" + f.port + " failed", e);
                    last = e;
                }
            }
            Thread.sleep(1000);
        }
        throw last != null ? last : new IOException("Paired, but the phone is not answering. Check that Wireless debugging is still on, and try again.");
    }
    // ---------------- Link ----------------

    private static final ExecutorService OPENER = Executors.newCachedThreadPool();

    /**
     * Opens a command on the phone. The library sends the request and only then starts waiting for the phone's "OK";
     * when the phone answers first (it does when it talks to itself, the answer is that fast) the "OK" is missed and
     * the library waits forever. So: wait at most 8 seconds, and ask again (up to 3 times). Every command used here can
     * safely run twice.
     */
    private AdbStream open(String destination) throws Exception {
        Exception last = null;
        for (int attempt = 0; attempt < 3; attempt++) {
            Future<AdbStream> f = OPENER.submit(() -> adb.openStream(destination));
            try {
                return f.get(8, TimeUnit.SECONDS);
            } catch (TimeoutException slow) {
                f.cancel(true); // wakes the stuck wait; that half-open command is dropped when we disconnect
                last = new IOException("The phone did not answer in time.");
            } catch (ExecutionException e) {
                throw e.getCause() instanceof Exception ? (Exception) e.getCause() : e;
            }
        }
        throw last;
    }

    /** Printed after every command: the news that a command ended sometimes gets lost, and each one then cost 25 seconds. */
    private static final String END = "LG-END-OF-ANSWER";

    private static String readToEnd(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        String tail = "";
        int n;
        try {
            while (!tail.contains(END) && (n = in.read(buf)) != -1) {
                if (n <= 0) continue;
                out.write(buf, 0, n);
                tail += new String(buf, 0, n, java.nio.charset.StandardCharsets.ISO_8859_1);
                if (tail.length() > 64) tail = tail.substring(tail.length() - 64);
            }
        } catch (IOException closed) {
            // the command ended
        }
        String all = out.toString("UTF-8");
        int at = all.lastIndexOf(END);
        return at < 0 ? all : all.substring(0, at);
    }

    @Override
    public String shell(String cmd) throws Exception {
        Exception last = null;
        for (int attempt = 0; attempt < 2; attempt++) {
            AdbStream s = open("shell:" + cmd + "; echo " + END);
            Future<String> f = OPENER.submit(() -> readToEnd(s.openInputStream()));
            try {
                return f.get(25, TimeUnit.SECONDS);
            } catch (TimeoutException slow) {
                Log.w(TAG, "no end to: " + cmd);
                f.cancel(true);
                last = new IOException("The phone stopped answering.");
            } finally {
                OPENER.submit(() -> {
                    s.close(); // can itself wait on a connection that is gone
                    return null;
                });
            }
        }
        throw last;
    }

    /** A transfer the Wi-Fi cut off is started again, up to three times. */
    @Override
    public String install(File apk) throws Exception {
        IOException last = null;
        for (int attempt = 1; attempt <= 3; attempt++) {
            try {
                String said = installOnce(apk);
                if (!said.trim().isEmpty()) return said;
                last = new IOException("That phone did not say whether the app was installed.");
            } catch (IOException e) {
                last = e;
            }
            Log.w(TAG, "sending the app failed, try " + attempt, last);
            Thread.sleep(1500);
        }
        throw new IOException("The connection dropped while the app was being sent (" + last.getMessage() + "). Keep both phones awake and close to the router, then try again.");
    }

    private String installOnce(File apk) throws Exception {
        try (AdbStream s = open("exec:cmd package install -S " + apk.length() + " -r -t")) {
            OutputStream out = s.openOutputStream();
            byte[] buf = new byte[16384];
            try (InputStream in = new FileInputStream(apk)) {
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            }
            out.flush();
            return readAll(s.openInputStream());
        }
    }

    @Override
    public String key() throws Exception {
        return "wifi:" + shell("settings get secure android_id").trim();
    }

    @Override
    public String how() {
        return "Wi-Fi";
    }

    private static String readAll(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        try {
            while ((n = in.read(buf)) != -1) if (n > 0) out.write(buf, 0, n);
        } catch (IOException closed) {
            // the command ended
        }
        return out.toString("UTF-8");
    }

    @Override
    public void close() {
        try {
            adb.disconnect(); // not close(): that would also throw away this app's key
        } catch (Exception ignored) {
        }
    }
}
