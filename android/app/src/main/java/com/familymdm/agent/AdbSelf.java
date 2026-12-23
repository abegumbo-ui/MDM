package com.familymdm.agent;

import android.content.Context;
import android.os.Build;

import org.bouncycastle.asn1.x500.X500Name;
import org.bouncycastle.cert.jcajce.JcaX509CertificateConverter;
import org.bouncycastle.cert.jcajce.JcaX509v3CertificateBuilder;
import org.bouncycastle.operator.jcajce.JcaContentSignerBuilder;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.math.BigInteger;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PrivateKey;
import java.security.cert.Certificate;
import java.util.Date;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import io.github.muntashirakon.adb.AbsAdbConnectionManager;
import io.github.muntashirakon.adb.AdbStream;

/**
 * LockGuard talking to its own phone's wireless debugging, for SelfRights only: one pairing, a fixed list of commands about
 * LockGuard itself, done. It only ever connects to 127.0.0.1, and its key lives in memory: once this is over nothing can use
 * the pairing again. The library is LibADB Android (used under Apache-2.0), the same one the setup app has.
 */
final class AdbSelf {
    private AdbSelf() {}

    private static final String HOST = "127.0.0.1";
    private static Manager manager;

    private static final class Manager extends AbsAdbConnectionManager {
        private final PrivateKey key;
        private final Certificate cert;

        Manager() throws Exception {
            setApi(Build.VERSION.SDK_INT);
            setTimeout(20, TimeUnit.SECONDS);
            KeyPairGenerator g = KeyPairGenerator.getInstance("RSA");
            g.initialize(2048);
            KeyPair kp = g.generateKeyPair();
            X500Name name = new X500Name("CN=LockGuard");
            long now = System.currentTimeMillis();
            cert = new JcaX509CertificateConverter().getCertificate(new JcaX509v3CertificateBuilder(name, BigInteger.valueOf(now), new Date(now - 86400000L),
                    new Date(now + 365L * 86400000L), name, kp.getPublic()).build(new JcaContentSignerBuilder("SHA256withRSA").build(kp.getPrivate())));
            key = kp.getPrivate();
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
            return "LockGuard";
        }
    }

    /** Pairs with the code on the screen, connects, and gives LockGuard its rights. */
    static void grant(Context c, int pairPort, String code, int port) throws Exception {
        manager = new Manager();
        try {
            manager.pair(HOST, pairPort, code);
        } catch (Exception e) {
            throw new IOException("pairing with itself did not work (" + e.getMessage() + ")");
        }
        Thread.sleep(500);
        if (!manager.connect(HOST, port) && !manager.isConnected()) throw new IOException("the phone's wireless debugging did not answer");
        String me = c.getPackageName();
        for (String perm : SelfRights.missing(c)) shell("pm grant " + me + " " + perm);
        for (String cmd : new String[] {"appops set " + me + " GET_USAGE_STATS allow",
                "appops set " + me + " SYSTEM_ALERT_WINDOW allow", "dumpsys deviceidle whitelist +" + me}) shell(cmd);
    }

    /** Runs one command. The library can miss a very fast "OK" and wait forever, so: 8 seconds, then ask again (all of these may run twice). */
    private static void shell(String cmd) throws Exception {
        ExecutorService ex = Executors.newCachedThreadPool();
        try {
            for (int attempt = 0; attempt < 3; attempt++) {
                Future<String> f = ex.submit(() -> {
                    try (AdbStream s = manager.openStream("shell:" + cmd)) {
                        return read(s.openInputStream());
                    }
                });
                try {
                    f.get(8, TimeUnit.SECONDS);
                    return;
                } catch (TimeoutException slow) {
                    f.cancel(true);
                }
            }
            throw new IOException("the phone did not answer in time");
        } finally {
            ex.shutdownNow();
        }
    }

    private static String read(InputStream in) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        int n;
        try {
            while ((n = in.read(buf)) != -1) out.write(buf, 0, n);
        } catch (IOException ended) {
            // the command is over
        }
        return out.toString();
    }

    /** Hangs up and throws the key away. */
    static void forget(Context c) {
        Manager m = manager;
        manager = null;
        if (m == null) return;
        try {
            m.close();
        } catch (Exception ignored) {
        }
    }
}
