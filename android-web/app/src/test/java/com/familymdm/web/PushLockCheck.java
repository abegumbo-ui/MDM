package com.familymdm.web;

import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.AlgorithmParameters;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.PrivateKey;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECParameterSpec;
import java.security.spec.ECPrivateKeySpec;
import java.util.Base64;

/** The worked example at the end of RFC 8291, run by the build. */
public class PushLockCheck {
    private static byte[] b(String s) {
        return Base64.getUrlDecoder().decode(s);
    }

    public static void main(String[] args) throws Exception {
        AlgorithmParameters p = AlgorithmParameters.getInstance("EC");
        p.init(new ECGenParameterSpec("secp256r1"));
        PrivateKey mine = KeyFactory.getInstance("EC").generatePrivate(new ECPrivateKeySpec(new BigInteger(1, b("q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94")), p.getParameterSpec(ECParameterSpec.class)));
        byte[] myPublic = b("BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4");
        byte[] auth = b("BTBZMqHH6r4Tts7J_aSIgg");
        byte[] message = b("DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN");
        String said = new String(PushLock.open(message, mine, myPublic, auth), StandardCharsets.UTF_8);
        if (!said.equals("When I grow up, I want to be a watermelon")) throw new AssertionError(said);
        message[message.length - 1] ^= 1;
        boolean refused = false;
        try {
            PushLock.open(message, mine, myPublic, auth);
        } catch (Exception e) {
            refused = true;
        }
        if (!refused) throw new AssertionError("a changed message was opened");
        for (int i = 0; i < 300; i++) { // a number that starts with zeros must still take its full 32 places
            KeyPair k = PushLock.newKeys();
            byte[] raw = PushLock.raw(k.getPublic());
            if (raw.length != 65 || raw[0] != 4) throw new AssertionError("key " + i);
        }
        System.out.println("PushLock OK");
    }
}
