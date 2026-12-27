package com.familymdm.agent;

import org.bouncycastle.crypto.agreement.X25519Agreement;
import org.bouncycastle.crypto.digests.Blake2sDigest;
import org.bouncycastle.crypto.engines.ChaCha7539Engine;
import org.bouncycastle.crypto.macs.HMac;
import org.bouncycastle.crypto.macs.Poly1305;
import org.bouncycastle.crypto.params.KeyParameter;
import org.bouncycastle.crypto.params.ParametersWithIV;
import org.bouncycastle.crypto.params.X25519PrivateKeyParameters;
import org.bouncycastle.crypto.params.X25519PublicKeyParameters;

import java.security.SecureRandom;

final class WgCrypto {
    private static final SecureRandom RNG = new SecureRandom();

    static byte[] generatePrivateKey() {
        byte[] k = new byte[32];
        RNG.nextBytes(k);
        k[0] &= (byte) 248;
        k[31] &= 127;
        k[31] |= 64;
        return k;
    }

    static byte[] publicKey(byte[] priv) {
        return new X25519PrivateKeyParameters(priv, 0).generatePublicKey().getEncoded();
    }

    static byte[] dh(byte[] priv, byte[] pub) {
        X25519Agreement a = new X25519Agreement();
        a.init(new X25519PrivateKeyParameters(priv, 0));
        byte[] out = new byte[32];
        a.calculateAgreement(new X25519PublicKeyParameters(pub, 0), out, 0);
        return out;
    }

    static byte[] hash(byte[] a, byte[] b) {
        Blake2sDigest d = new Blake2sDigest(256);
        d.update(a, 0, a.length);
        if (b != null) d.update(b, 0, b.length);
        byte[] out = new byte[32];
        d.doFinal(out, 0);
        return out;
    }

    static byte[] mac16(byte[] key, byte[] data, int off, int len) {
        Blake2sDigest d = new Blake2sDigest(key, 16, null, null);
        d.update(data, off, len);
        byte[] out = new byte[16];
        d.doFinal(out, 0);
        return out;
    }

    static byte[] hmac(byte[] key, byte[] data) {
        HMac h = new HMac(new Blake2sDigest(256));
        h.init(new KeyParameter(key));
        h.update(data, 0, data.length);
        byte[] out = new byte[32];
        h.doFinal(out, 0);
        return out;
    }

    static byte[][] kdf(int n, byte[] key, byte[] input) {
        byte[] t0 = hmac(key, input);
        byte[][] out = new byte[n][];
        out[0] = hmac(t0, new byte[]{1});
        if (n >= 2) {
            byte[] cat = new byte[33];
            System.arraycopy(out[0], 0, cat, 0, 32);
            cat[32] = 2;
            out[1] = hmac(t0, cat);
        }
        if (n >= 3) {
            byte[] cat = new byte[33];
            System.arraycopy(out[1], 0, cat, 0, 32);
            cat[32] = 3;
            out[2] = hmac(t0, cat);
        }
        return out;
    }

    static byte[] aead(boolean encrypt, byte[] key, long counter, byte[] input, byte[] aad) {
        byte[] nonce = new byte[12];
        for (int i = 0; i < 8; i++) nonce[4 + i] = (byte) (counter >>> (8 * i));

        ChaCha7539Engine chacha = new ChaCha7539Engine();
        chacha.init(encrypt, new ParametersWithIV(new KeyParameter(key), nonce));

        byte[] block0 = new byte[64];
        chacha.processBytes(block0, 0, 64, block0, 0);
        byte[] polyKey = new byte[32];
        System.arraycopy(block0, 0, polyKey, 0, 32);

        int ptLen = encrypt ? input.length : input.length - 16;
        if (ptLen < 0) return null;

        byte[] ct = new byte[ptLen];
        if (encrypt) {
            chacha.processBytes(input, 0, ptLen, ct, 0);
        } else {
            chacha.processBytes(input, 0, ptLen, ct, 0);
        }

        // Build Poly1305 input: aad || pad || ct_or_input || pad || len(aad) LE64 || len(ct) LE64
        byte[] actualCt = encrypt ? ct : input;
        int actualCtLen = encrypt ? ct.length : ptLen;

        Poly1305 poly = new Poly1305();
        poly.init(new KeyParameter(polyKey));
        if (aad != null && aad.length > 0) {
            poly.update(aad, 0, aad.length);
            int pad = (16 - (aad.length % 16)) % 16;
            if (pad > 0) poly.update(new byte[pad], 0, pad);
        }
        poly.update(actualCt, 0, actualCtLen);
        int pad = (16 - (actualCtLen % 16)) % 16;
        if (pad > 0) poly.update(new byte[pad], 0, pad);

        byte[] lens = new byte[16];
        long aadLen = (aad != null) ? aad.length : 0;
        for (int i = 0; i < 8; i++) { lens[i] = (byte) (aadLen >>> (8 * i)); }
        for (int i = 0; i < 8; i++) { lens[8 + i] = (byte) ((long) actualCtLen >>> (8 * i)); }
        poly.update(lens, 0, 16);

        byte[] tag = new byte[16];
        poly.doFinal(tag, 0);

        if (encrypt) {
            byte[] out = new byte[ct.length + 16];
            System.arraycopy(ct, 0, out, 0, ct.length);
            System.arraycopy(tag, 0, out, ct.length, 16);
            return out;
        } else {
            for (int i = 0; i < 16; i++) {
                if (tag[i] != input[ptLen + i]) return null;
            }
            return ct;
        }
    }

    static byte[] tai64n() {
        long ms = System.currentTimeMillis();
        long sec = ms / 1000 + 4611686018427387914L;
        int nano = (int) ((ms % 1000) * 1000000);
        byte[] ts = new byte[12];
        for (int i = 7; i >= 0; i--) { ts[i] = (byte) sec; sec >>>= 8; }
        ts[8] = (byte) (nano >> 24); ts[9] = (byte) (nano >> 16);
        ts[10] = (byte) (nano >> 8); ts[11] = (byte) nano;
        return ts;
    }

    static int randomInt() { return RNG.nextInt(); }
}
