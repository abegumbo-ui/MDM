package com.familymdm.agent;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.VpnService;
import android.util.Base64;
import android.util.Log;

import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Abes VPN: routes allowed traffic through a WireGuard tunnel to a VPN server.
 * Config comes from the dashboard policy (Firebase), stored in SharedPreferences.
 * When enabled, all filtered traffic goes through the tunnel; the DNS filter still runs first.
 *
 * Dashboard policy keys:
 *   vpnPrivateKey  - base64 WireGuard private key (generated once, stored)
 *   vpnPeerKey     - base64 server public key
 *   vpnEndpoint    - server:port (e.g. "185.159.157.1:51820")
 *   vpnDns         - DNS inside tunnel (e.g. "10.2.0.1")
 *   vpnAddress     - our address inside tunnel (e.g. "10.2.0.2")
 *   vpnEnabled     - "true" to connect
 *   vpnCountry     - country code for display (e.g. "US")
 */
final class AbesVpn {
    private static final String TAG = "MdmAgent";
    static final byte[] TUN_SRC = {10, 111, (byte) 222, 1};
    private static final byte[] FAKE_DNS = {10, 111, (byte) 222, 2};

    private final WgTunnel tunnel = new WgTunnel();
    private final AtomicBoolean started = new AtomicBoolean(false);
    private byte[] vpnAddress; // e.g. 10.2.0.2
    private byte[] vpnDns;     // e.g. 10.2.0.1
    private WgTunnel.Receiver tunWriter;

    static boolean enabled(Context c) {
        return "true".equals(Agent.prefs(c).getString("vpnEnabled", ""));
    }

    private static boolean configured(Context c) {
        SharedPreferences p = Agent.prefs(c);
        return !p.getString("vpnPeerKey", "").isEmpty()
                && !p.getString("vpnEndpoint", "").isEmpty();
    }

    static String ensurePrivateKey(Context c) {
        SharedPreferences p = Agent.prefs(c);
        String existing = p.getString("vpnPrivateKey", "");
        if (!existing.isEmpty()) return existing;
        byte[] key = WgCrypto.generatePrivateKey();
        String b64 = Base64.encodeToString(key, Base64.NO_WRAP);
        p.edit().putString("vpnPrivateKey", b64).apply();
        return b64;
    }

    static String publicKeyB64(Context c) {
        String priv = ensurePrivateKey(c);
        byte[] pub = WgCrypto.publicKey(Base64.decode(priv, Base64.DEFAULT));
        return Base64.encodeToString(pub, Base64.NO_WRAP);
    }

    void start(VpnService service, WgTunnel.Receiver onReceived) {
        if (started.getAndSet(true)) return;
        this.tunWriter = onReceived;

        new Thread(() -> {
            try {
                // Guest login + server setup if needed
                if (!configured(service)) {
                    if (!ProtonApi.hasSession(service)) {
                        String err = ProtonApi.guestLogin(service);
                        if (err != null) {
                            Log.w(TAG, "Abes VPN guest login failed: " + err);
                            started.set(false);
                            return;
                        }
                    } else {
                        ProtonApi.setupVpn(service);
                    }
                }

                SharedPreferences p = Agent.prefs(service);
                byte[] privKey = Base64.decode(p.getString("vpnPrivateKey", ""), Base64.DEFAULT);
                byte[] peerKey = Base64.decode(p.getString("vpnPeerKey", ""), Base64.DEFAULT);
                String endpoint = p.getString("vpnEndpoint", "");
                vpnAddress = parseIp(p.getString("vpnAddress", "10.2.0.2"));
                vpnDns = parseIp(p.getString("vpnDns", "10.2.0.1"));

                tunnel.configure(privKey, peerKey, endpoint);
                tunnel.start(service, ip -> {
                    rewriteInbound(ip);
                    onReceived.onPacket(ip);
                });
                Log.i(TAG, "Abes VPN started → " + endpoint);
            } catch (Exception e) {
                Log.w(TAG, "Abes VPN start failed: " + e);
                started.set(false);
            }
        }, "abes-vpn-setup").start();
    }

    void stop() {
        if (!started.getAndSet(false)) return;
        tunnel.stop();
        Log.i(TAG, "Abes VPN stopped");
    }

    boolean isConnected() { return started.get() && tunnel.isReady(); }

    /** Forward a filtered IP packet through the VPN tunnel. Rewrites source address. */
    void forward(byte[] buf, int len) {
        if (!isConnected()) return;
        byte[] pkt = new byte[len];
        System.arraycopy(buf, 0, pkt, 0, len);
        rewriteOutbound(pkt);
        tunnel.send(pkt);
    }

    /** Forward a DNS query through the VPN, rewriting both source and destination. */
    void forwardDns(byte[] buf, int len) {
        if (!isConnected()) return;
        byte[] pkt = new byte[len];
        System.arraycopy(buf, 0, pkt, 0, len);
        // Change dest from FAKE_DNS to VPN's DNS
        rewriteIpAddresses(pkt, vpnAddress, vpnDns);
        tunnel.send(pkt);
    }

    private void rewriteOutbound(byte[] pkt) {
        // Source: TUN_SRC → vpnAddress
        rewriteIpAddresses(pkt, vpnAddress, null);
    }

    private void rewriteInbound(byte[] pkt) {
        if (pkt.length < 20) return;
        // Destination: vpnAddress → TUN_SRC
        byte[] srcIp = new byte[4];
        System.arraycopy(pkt, 12, srcIp, 0, 4);
        // Check if the source is the VPN DNS and rewrite it to FAKE_DNS
        byte[] newSrc = null;
        if (srcIp[0] == vpnDns[0] && srcIp[1] == vpnDns[1] && srcIp[2] == vpnDns[2] && srcIp[3] == vpnDns[3]) {
            newSrc = FAKE_DNS;
        }
        rewriteIpAddresses(pkt, newSrc, TUN_SRC);
    }

    /** Rewrite source and/or destination IP in an IPv4 packet, fixing checksums. */
    private static void rewriteIpAddresses(byte[] pkt, byte[] newSrc, byte[] newDst) {
        if (pkt.length < 20) return;
        int ihl = (pkt[0] & 0xF) * 4;
        byte[] oldSrc = new byte[4], oldDst = new byte[4];
        System.arraycopy(pkt, 12, oldSrc, 0, 4);
        System.arraycopy(pkt, 16, oldDst, 0, 4);

        if (newSrc != null) System.arraycopy(newSrc, 0, pkt, 12, 4);
        if (newDst != null) System.arraycopy(newDst, 0, pkt, 16, 4);

        // Recalculate IP header checksum
        pkt[10] = 0; pkt[11] = 0;
        int sum = 0;
        for (int i = 0; i < ihl; i += 2) sum += ((pkt[i] & 0xFF) << 8) | (pkt[i + 1] & 0xFF);
        while (sum > 0xFFFF) sum = (sum >> 16) + (sum & 0xFFFF);
        int check = ~sum & 0xFFFF;
        pkt[10] = (byte) (check >> 8); pkt[11] = (byte) check;

        // Adjust TCP/UDP pseudo-header checksum
        int proto = pkt[9] & 0xFF;
        int ckOff = -1;
        if (proto == 6 && pkt.length >= ihl + 20) ckOff = ihl + 16;      // TCP
        else if (proto == 17 && pkt.length >= ihl + 8) ckOff = ihl + 6;   // UDP
        if (ckOff < 0) return;

        int ck = ((pkt[ckOff] & 0xFF) << 8) | (pkt[ckOff + 1] & 0xFF);
        if (ck == 0 && proto == 17) return; // UDP 0 = not computed
        long adj = ~ck & 0xFFFFL;
        // Subtract old IPs, add new IPs
        if (newSrc != null) {
            for (int i = 0; i < 4; i += 2) {
                adj -= ((oldSrc[i] & 0xFF) << 8) | (oldSrc[i+1] & 0xFF);
                adj += ((newSrc[i] & 0xFF) << 8) | (newSrc[i+1] & 0xFF);
            }
        }
        if (newDst != null) {
            for (int i = 0; i < 4; i += 2) {
                adj -= ((oldDst[i] & 0xFF) << 8) | (oldDst[i+1] & 0xFF);
                adj += ((newDst[i] & 0xFF) << 8) | (newDst[i+1] & 0xFF);
            }
        }
        while (adj < 0) adj += 0x10000;
        while (adj > 0xFFFF) adj = (adj >> 16) + (adj & 0xFFFF);
        int result = (int) (~adj & 0xFFFF);
        if (result == 0 && proto == 17) result = 0xFFFF;
        pkt[ckOff] = (byte) (result >> 8); pkt[ckOff + 1] = (byte) result;
    }

    private static byte[] parseIp(String s) {
        String[] parts = s.split("\\.");
        return new byte[]{(byte) Integer.parseInt(parts[0]), (byte) Integer.parseInt(parts[1]),
                (byte) Integer.parseInt(parts[2]), (byte) Integer.parseInt(parts[3])};
    }
}
