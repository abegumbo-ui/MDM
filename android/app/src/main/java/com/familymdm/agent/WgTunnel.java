package com.familymdm.agent;

import android.net.VpnService;
import android.util.Log;

import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * A minimal WireGuard client: Noise_IKpsk2 handshake (no PSK), ChaCha20-Poly1305 transport,
 * 25-second keepalive, automatic reconnect on failure. One peer only (the VPN server).
 */
final class WgTunnel {
    private static final String TAG = "MdmAgent";
    private static final byte[] CONSTRUCTION = "Noise_IKpsk2_25519_ChaChaPoly_BLAKE2s".getBytes(StandardCharsets.US_ASCII);
    private static final byte[] IDENTIFIER = "WireGuard v1 zx2c4 Jason@zx2c4.com".getBytes(StandardCharsets.US_ASCII);
    private static final byte[] LABEL_MAC1 = "mac1----".getBytes(StandardCharsets.US_ASCII);
    private static final long KEEPALIVE_MS = 25_000;
    private static final long REKEY_AFTER_MS = 120_000;
    private static final long HANDSHAKE_TIMEOUT_MS = 5_000;

    interface Receiver { void onPacket(byte[] ipPacket); }

    // Config
    private byte[] staticPriv, staticPub;
    private byte[] peerPub;
    private String endpointHost;
    private int endpointPort;

    // Handshake state
    private byte[] ephPriv;
    private byte[] chainingKey, hashState;
    private int senderIndex;

    // Transport state
    private byte[] sendKey, recvKey;
    private long sendCounter;
    private int peerIndex;
    private volatile boolean transportReady;
    private long handshakeTime;

    // Network
    private DatagramSocket socket;
    private final AtomicBoolean running = new AtomicBoolean(false);
    private Thread recvThread, keepaliveThread;
    private Receiver receiver;
    private VpnService vpnService;
    private volatile long lastRecv;

    void configure(byte[] privKey, byte[] peerPubKey, String endpoint) {
        this.staticPriv = privKey;
        this.staticPub = WgCrypto.publicKey(privKey);
        this.peerPub = peerPubKey;
        int colon = endpoint.lastIndexOf(':');
        this.endpointHost = endpoint.substring(0, colon);
        this.endpointPort = Integer.parseInt(endpoint.substring(colon + 1));
    }

    synchronized void start(VpnService service, Receiver recv) {
        this.vpnService = service;
        this.receiver = recv;
        running.set(true);
        recvThread = new Thread(this::recvLoop, "mdm-wg-recv");
        recvThread.setDaemon(true);
        recvThread.start();
        keepaliveThread = new Thread(this::keepaliveLoop, "mdm-wg-keepalive");
        keepaliveThread.setDaemon(true);
        keepaliveThread.start();
    }

    void stop() {
        running.set(false);
        transportReady = false;
        if (recvThread != null) recvThread.interrupt();
        if (keepaliveThread != null) keepaliveThread.interrupt();
        closeSocket();
    }

    boolean isReady() { return transportReady; }

    void send(byte[] ipPacket) {
        if (!transportReady) return;
        try {
            byte[] encrypted = WgCrypto.aead(true, sendKey, sendCounter, ipPacket, null);
            if (encrypted == null) return;
            byte[] msg = new byte[16 + encrypted.length];
            le32(msg, 0, 4); // type = transport data
            le32(msg, 4, peerIndex);
            le64(msg, 8, sendCounter);
            System.arraycopy(encrypted, 0, msg, 16, encrypted.length);
            sendCounter++;
            sendRaw(msg);
        } catch (Exception e) {
            Log.w(TAG, "WG send failed: " + e);
            transportReady = false;
        }
    }

    private void recvLoop() {
        while (running.get()) {
            try {
                ensureConnected();
                byte[] buf = new byte[1600];
                DatagramPacket pkt = new DatagramPacket(buf, buf.length);
                socket.setSoTimeout(5000);
                socket.receive(pkt);
                lastRecv = System.currentTimeMillis();
                handleMessage(buf, pkt.getLength());
            } catch (java.net.SocketTimeoutException ignored) {
                // check running and retry
            } catch (Exception e) {
                if (!running.get()) return;
                Log.w(TAG, "WG recv error: " + e);
                transportReady = false;
                closeSocket();
                try { Thread.sleep(2000); } catch (InterruptedException ex) { return; }
            }
        }
    }

    private void keepaliveLoop() {
        while (running.get()) {
            try { Thread.sleep(KEEPALIVE_MS); } catch (InterruptedException e) { return; }
            if (!running.get()) return;
            if (transportReady) {
                if (System.currentTimeMillis() - handshakeTime > REKEY_AFTER_MS) {
                    Log.i(TAG, "WG rekey");
                    transportReady = false;
                    closeSocket();
                    continue;
                }
                // Keepalive = empty transport data
                send(new byte[0]);
            }
        }
    }

    private void ensureConnected() throws Exception {
        if (socket != null && !socket.isClosed() && transportReady) return;
        closeSocket();
        socket = new DatagramSocket();
        vpnService.protect(socket);
        socket.connect(new InetSocketAddress(endpointHost, endpointPort));
        doHandshake();
    }

    private void doHandshake() throws Exception {
        byte[] init = buildHandshakeInit();
        sendRaw(init);
        long deadline = System.currentTimeMillis() + HANDSHAKE_TIMEOUT_MS;
        while (System.currentTimeMillis() < deadline) {
            byte[] buf = new byte[256];
            DatagramPacket pkt = new DatagramPacket(buf, buf.length);
            socket.setSoTimeout((int) Math.max(100, deadline - System.currentTimeMillis()));
            try {
                socket.receive(pkt);
                if (pkt.getLength() >= 92 && (buf[0] & 0xFF) == 2) {
                    if (processHandshakeResp(buf, pkt.getLength())) {
                        handshakeTime = System.currentTimeMillis();
                        lastRecv = handshakeTime;
                        transportReady = true;
                        Log.i(TAG, "WG handshake complete");
                        // Send empty keepalive to confirm
                        send(new byte[0]);
                        return;
                    }
                }
            } catch (java.net.SocketTimeoutException ignored) {}
        }
        throw new Exception("WG handshake timeout");
    }

    private byte[] buildHandshakeInit() {
        byte[] Ci = WgCrypto.hash(CONSTRUCTION, null);
        byte[] Hi = WgCrypto.hash(Ci, IDENTIFIER);
        Hi = WgCrypto.hash(Hi, peerPub);

        ephPriv = WgCrypto.generatePrivateKey();
        byte[] ephPub = WgCrypto.publicKey(ephPriv);

        Ci = WgCrypto.kdf(1, Ci, ephPub)[0];
        Hi = WgCrypto.hash(Hi, ephPub);

        byte[][] kdf2 = WgCrypto.kdf(2, Ci, WgCrypto.dh(ephPriv, peerPub));
        Ci = kdf2[0]; byte[] k = kdf2[1];

        byte[] encStatic = WgCrypto.aead(true, k, 0, staticPub, Hi);
        Hi = WgCrypto.hash(Hi, encStatic);

        kdf2 = WgCrypto.kdf(2, Ci, WgCrypto.dh(staticPriv, peerPub));
        Ci = kdf2[0]; k = kdf2[1];

        byte[] encTimestamp = WgCrypto.aead(true, k, 0, WgCrypto.tai64n(), Hi);
        Hi = WgCrypto.hash(Hi, encTimestamp);

        this.chainingKey = Ci;
        this.hashState = Hi;
        senderIndex = WgCrypto.randomInt();

        byte[] msg = new byte[148];
        le32(msg, 0, 1); // type
        le32(msg, 4, senderIndex);
        System.arraycopy(ephPub, 0, msg, 8, 32);
        System.arraycopy(encStatic, 0, msg, 40, 48);
        System.arraycopy(encTimestamp, 0, msg, 88, 28);

        byte[] mac1Key = WgCrypto.hash(LABEL_MAC1, peerPub);
        byte[] mac1 = WgCrypto.mac16(mac1Key, msg, 0, 116);
        System.arraycopy(mac1, 0, msg, 116, 16);
        // mac2 stays zero

        return msg;
    }

    private boolean processHandshakeResp(byte[] msg, int len) {
        if (len < 92) return false;
        int type = le32r(msg, 0);
        if (type != 2) return false;
        int theirIndex = le32r(msg, 4);
        int receiver = le32r(msg, 8);
        if (receiver != senderIndex) return false;

        byte[] respEph = new byte[32];
        System.arraycopy(msg, 12, respEph, 0, 32);
        byte[] encNothing = new byte[16];
        System.arraycopy(msg, 44, encNothing, 0, 16);

        byte[] Ci = chainingKey;
        byte[] Hi = hashState;

        Ci = WgCrypto.kdf(1, Ci, respEph)[0];
        Hi = WgCrypto.hash(Hi, respEph);

        // ee
        Ci = WgCrypto.kdf(1, Ci, WgCrypto.dh(ephPriv, respEph))[0];
        // se (our static, their ephemeral)
        Ci = WgCrypto.kdf(1, Ci, WgCrypto.dh(staticPriv, respEph))[0];

        // psk (all zeros)
        byte[][] kdf3 = WgCrypto.kdf(3, Ci, new byte[32]);
        Ci = kdf3[0];
        byte[] tau = kdf3[1];
        byte[] k = kdf3[2];
        Hi = WgCrypto.hash(Hi, tau);

        byte[] nothing = WgCrypto.aead(false, k, 0, encNothing, Hi);
        if (nothing == null) {
            Log.w(TAG, "WG handshake: AEAD verification failed");
            return false;
        }

        // Derive transport keys
        byte[][] transport = WgCrypto.kdf(2, Ci, new byte[0]);
        sendKey = transport[0];
        recvKey = transport[1];
        sendCounter = 0;
        peerIndex = theirIndex;
        return true;
    }

    private void handleMessage(byte[] buf, int len) {
        int type = buf[0] & 0xFF;
        if (type == 4 && len >= 32) {
            int recv = le32r(buf, 4);
            if (recv != senderIndex) return;
            long counter = le64r(buf, 8);
            byte[] encrypted = new byte[len - 16];
            System.arraycopy(buf, 16, encrypted, 0, encrypted.length);
            byte[] plain = WgCrypto.aead(false, recvKey, counter, encrypted, null);
            if (plain == null) return;
            if (plain.length > 0 && receiver != null) receiver.onPacket(plain);
        }
    }

    private void sendRaw(byte[] data) {
        try {
            if (socket != null && !socket.isClosed())
                socket.send(new DatagramPacket(data, data.length));
        } catch (Exception e) {
            Log.w(TAG, "WG raw send: " + e);
        }
    }

    private void closeSocket() {
        try { if (socket != null) socket.close(); } catch (Exception ignored) {}
        socket = null;
    }

    private static void le32(byte[] b, int off, int v) {
        b[off] = (byte) v; b[off+1] = (byte) (v >> 8);
        b[off+2] = (byte) (v >> 16); b[off+3] = (byte) (v >> 24);
    }

    private static void le64(byte[] b, int off, long v) {
        for (int i = 0; i < 8; i++) b[off + i] = (byte) (v >>> (8 * i));
    }

    private static int le32r(byte[] b, int off) {
        return (b[off] & 0xFF) | ((b[off+1] & 0xFF) << 8) | ((b[off+2] & 0xFF) << 16) | ((b[off+3] & 0xFF) << 24);
    }

    private static long le64r(byte[] b, int off) {
        long v = 0;
        for (int i = 7; i >= 0; i--) v = (v << 8) | (b[off + i] & 0xFF);
        return v;
    }
}
