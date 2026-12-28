package com.familymdm.agent.sitepolicy;

import java.io.ByteArrayOutputStream;

public final class WifiBlockCheck {
    private static void certs() {
        if (!WifiBlock.cert("CN=WebFilter SSL Hook, C=IT") || !WifiBlock.cert("O=Cisco, CN=Cisco Umbrella Root CA")) throw new AssertionError("a filter's certificate");
        if (WifiBlock.cert("CN=WE1, O=Google Trust Services, C=US") || WifiBlock.cert("CN=redditmail.com") || WifiBlock.cert(null)) throw new AssertionError("a normal certificate");
    }

    public static void main(String[] a) {
        certs();
        ok(WifiBlock.in(answer("stop.fsflt.net", null)), "FlashStart's block page");
        ok(WifiBlock.in(answer("STOP.FSFLT.NET", new int[]{104, 255, 173, 243})), "capitals, with an address after it");
        ok(WifiBlock.in(answer(null, new int[]{146, 112, 61, 106})), "OpenDNS's block page");
        ok(!WifiBlock.in(answer(null, new int[]{146, 112, 61, 1})), "an ordinary OpenDNS address");
        ok(!WifiBlock.in(answer("notfsflt.net", null)), "a name that only ends alike");
        ok(!WifiBlock.in(answer("reddit.map.fastly.net", new int[]{151, 101, 33, 140})), "an ordinary answer");
        ok(!WifiBlock.in(null) && !WifiBlock.in(new byte[5]), "nothing there");
        byte[] whole = answer("stop.fsflt.net", null);
        for (int n = 0; n < whole.length; n++) WifiBlock.in(java.util.Arrays.copyOf(whole, n)); // cut anywhere: never throws
        byte[] loop = answer("x.y", null);
        loop[loop.length - 2] = (byte) 192;
        loop[loop.length - 1] = (byte) (loop.length - 2); // a name that points at itself: ends
        WifiBlock.in(loop);
        System.out.println("WifiBlockCheck: all good");
    }

    private static byte[] answer(String cname, int[] ip) {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        put(o, 1, 2, 0x81, 0x80, 0, 1, 0, (cname == null ? 0 : 1) + (ip == null ? 0 : 1), 0, 0, 0, 0);
        name(o, "click.redditmail.com");
        put(o, 0, 1, 0, 1);
        if (cname != null) {
            put(o, 192, 12, 0, 5, 0, 1, 0, 0, 0, 60, 0, cname.length() + 2);
            name(o, cname);
        }
        if (ip != null) {
            put(o, 192, 12, 0, 1, 0, 1, 0, 0, 0, 60, 0, 4);
            put(o, ip);
        }
        return o.toByteArray();
    }

    private static void name(ByteArrayOutputStream o, String n) {
        for (String p : n.split("\\.")) {
            o.write(p.length());
            for (char c : p.toCharArray()) o.write(c);
        }
        o.write(0);
    }

    private static void put(ByteArrayOutputStream o, int... b) {
        for (int x : b) o.write(x);
    }

    private static void ok(boolean b, String what) {
        if (!b) throw new AssertionError(what);
    }
}
