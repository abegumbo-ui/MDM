package com.familymdm.otgsetup;

import android.content.Context;
import android.hardware.usb.UsbDevice;
import android.hardware.usb.UsbManager;
import android.util.Base64;

import com.cgutman.adblib.AdbBase64;
import com.cgutman.adblib.AdbConnection;
import com.cgutman.adblib.AdbCrypto;
import com.cgutman.adblib.AdbStream;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;

/** The other phone on a USB cable (through an OTG adapter on this phone), spoken to with the ADB protocol. */
final class UsbLink implements Link {
    private final UsbDevice device;
    private UsbTransport usb;
    private AdbConnection adb;

    private UsbLink(UsbDevice device) {
        this.device = device;
    }

    static Opener opener(Context ctx, UsbManager manager, UsbDevice device) {
        Context app = ctx.getApplicationContext();
        return log -> {
            UsbLink l = new UsbLink(device);
            try {
                l.usb = UsbTransport.open(manager, device);
                File priv = new File(app.getFilesDir(), "adbkey"), pub = new File(app.getFilesDir(), "adbkey.pub");
                AdbBase64 b64 = data -> Base64.encodeToString(data, Base64.NO_WRAP);
                AdbCrypto crypto;
                if (priv.exists() && pub.exists()) {
                    crypto = AdbCrypto.loadAdbKeyPair(b64, priv, pub);
                } else {
                    log.line("Making this phone's own key for talking to the other phone (once)...");
                    crypto = AdbCrypto.generateAdbKeyPair(b64);
                    crypto.saveAdbKeyPair(priv, pub);
                }
                l.adb = AdbConnection.create(l.usb.input(), l.usb.output(), l.usb, crypto);
                log.line("Look at the OTHER phone's screen: tap Allow on 'Allow USB debugging?' (tick 'Always allow from this computer').");
                l.adb.connect();
                return l;
            } catch (Exception e) {
                l.close();
                throw e;
            }
        };
    }

    @Override
    public String shell(String cmd) throws Exception {
        return readAll(adb.open("shell:" + cmd));
    }

    @Override
    public String install(File apk) throws Exception {
        long size = apk.length();
        AdbStream s = adb.open("exec:cmd package install -S " + size + " -r -t");
        int chunk = Math.max(1024, Math.min(16384, adb.getMaxData()));
        byte[] buf = new byte[chunk];
        try (InputStream in = new FileInputStream(apk)) {
            int n;
            while ((n = in.read(buf)) > 0) s.write(n == buf.length ? buf : java.util.Arrays.copyOf(buf, n));
        }
        return readAll(s);
    }

    /** The same name as before wireless setup existed, so a run that was cut short still finds what it switched off. */
    @Override
    public String key() {
        return device.getVendorId() + ":" + device.getProductId();
    }

    @Override
    public String how() {
        return "the cable";
    }

    private static String readAll(AdbStream s) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try {
            // read() hands over everything that arrived, and throws once the stream is closed AND empty: that is how a command ends.
            while (true) {
                byte[] d = s.read();
                if (d == null) break;
                out.write(d);
            }
        } catch (IOException closed) {
            // finished
        }
        return out.toString("UTF-8");
    }

    @Override
    public void close() {
        try {
            if (adb != null) adb.close();
        } catch (Exception ignored) {
        }
        if (usb != null) usb.close();
        adb = null;
        usb = null;
    }
}
