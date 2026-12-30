package com.familymdm.web;

import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.AlgorithmParameters;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PrivateKey;
import java.security.PublicKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECParameterSpec;
import java.security.spec.ECPoint;
import java.security.spec.ECPublicKeySpec;
import java.util.Arrays;

import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/** Website notifications arrive locked for this phone alone (RFC 8291 and RFC 8188): this makes the keys and opens them. No Android in here, so it can be checked anywhere. */
final class PushLock {
    private PushLock() {}

    static KeyPair newKeys() throws Exception {
        KeyPairGenerator g = KeyPairGenerator.getInstance("EC");
        g.initialize(new ECGenParameterSpec("secp256r1"));
        return g.generateKeyPair();
    }

    /** 0x04, X, Y: how websites write a public key. */
    static byte[] raw(PublicKey k) {
        ECPoint w = ((ECPublicKey) k).getW();
        byte[] out = new byte[65];
        out[0] = 4;
        put(w.getAffineX(), out, 1);
        put(w.getAffineY(), out, 33);
        return out;
    }

    private static void put(BigInteger n, byte[] out, int at) {
        byte[] b = n.toByteArray();
        int from = Math.max(0, b.length - 32), len = b.length - from;
        System.arraycopy(b, from, out, at + 32 - len, len);
    }

    private static PublicKey publicKey(byte[] raw) throws Exception {
        if (raw.length != 65 || raw[0] != 4) throw new IllegalArgumentException("not a key");
        AlgorithmParameters p = AlgorithmParameters.getInstance("EC");
        p.init(new ECGenParameterSpec("secp256r1"));
        ECPoint w = new ECPoint(new BigInteger(1, Arrays.copyOfRange(raw, 1, 33)), new BigInteger(1, Arrays.copyOfRange(raw, 33, 65)));
        return KeyFactory.getInstance("EC").generatePublic(new ECPublicKeySpec(w, p.getParameterSpec(ECParameterSpec.class)));
    }

    private static byte[] hmac(byte[] key, byte[]... parts) throws Exception {
        Mac m = Mac.getInstance("HmacSHA256");
        m.init(new SecretKeySpec(key, "HmacSHA256"));
        for (byte[] p : parts) m.update(p);
        return m.doFinal();
    }

    private static byte[] words(String s) {
        return s.getBytes(StandardCharsets.US_ASCII);
    }

    static byte[] open(byte[] message, PrivateKey mine, byte[] myPublic, byte[] auth) throws Exception {
        byte[] salt = Arrays.copyOf(message, 16);
        int idLen = message[20] & 255;
        byte[] theirs = Arrays.copyOfRange(message, 21, 21 + idLen);
        KeyAgreement a = KeyAgreement.getInstance("ECDH");
        a.init(mine);
        a.doPhase(publicKey(theirs), true);
        byte[] one = {1};
        byte[] ikm = hmac(hmac(auth, a.generateSecret()), words("WebPush: info\0"), myPublic, theirs, one);
        byte[] prk = hmac(salt, ikm);
        byte[] key = Arrays.copyOf(hmac(prk, words("Content-Encoding: aes128gcm\0"), one), 16);
        byte[] nonce = Arrays.copyOf(hmac(prk, words("Content-Encoding: nonce\0"), one), 12);
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, nonce));
        byte[] plain = c.doFinal(message, 21 + idLen, message.length - 21 - idLen);
        int end = plain.length - 1;
        while (end >= 0 && plain[end] == 0) end--;
        if (end < 0 || plain[end] != 2) throw new IllegalArgumentException("bad padding");
        return Arrays.copyOf(plain, end);
    }
}
