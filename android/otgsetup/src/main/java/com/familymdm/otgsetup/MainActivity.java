package com.familymdm.otgsetup;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.RemoteInput;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Typeface;
import android.hardware.usb.UsbDevice;
import android.hardware.usb.UsbManager;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.text.InputType;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.List;
import java.util.concurrent.SynchronousQueue;
import java.util.concurrent.TimeUnit;

/**
 * Family MDM Phone Setup: makes a phone managed by the Family MDM app. Three ways to reach it:
 *  - Cable: ANOTHER phone on a USB cable and an OTG adapter, this phone playing the computer.
 *  - This phone: THIS phone sets itself up through its own Wireless debugging (Android 11 and newer). The 6-digit
 *    pairing code is typed into this app's notification, so the "Pair with code" window can stay open in Settings.
 *  - Another phone over Wi-Fi: its Wireless debugging, on the same Wi-Fi, with the address and code it shows.
 * The steps themselves are in OtgSetup; this is the screen.
 */
public class MainActivity extends Activity {
    private static final String ACTION_PERMISSION = "com.familymdm.otgsetup.USB_PERMISSION";
    private static final String ACTION_CODE = "com.familymdm.otgsetup.PAIR_CODE";
    private static final String KEY_CODE = "code";
    private static final String CHANNEL = "pair";
    private static final int NOTE = 7;

    private UsbManager usb;
    private TextView logView;
    private EditText code, server, pairAt, pairCode, connectPort;
    private Button go, check, back, selfGo, selfCheck, selfBack, wifiGo, wifiCheck, wifiBack;
    private ScrollView scroll;
    private volatile OtgSetup running;
    private volatile boolean busy;
    private String pendingMode; // "setup", "check" or "restore", while the USB permission question is open
    /** The code typed into the notification reaches the waiting setup through here. */
    private final SynchronousQueue<String> typedCode = new SynchronousQueue<>();

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        usb = (UsbManager) getSystemService(Context.USB_SERVICE);
        setContentView(buildScreen());
        IntentFilter f = new IntentFilter(ACTION_PERMISSION);
        f.addAction(UsbManager.ACTION_USB_DEVICE_DETACHED);
        f.addAction(ACTION_CODE);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(receiver, f, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(receiver, f);
        setButtons(true);
        // Made while this screen is open, so Android 13+ asks right away to allow this app's notifications
        // (the pairing code is typed into one of them); made later, from Settings, it would never ask.
        channel();
        if (!getPackageManager().hasSystemFeature("android.hardware.usb.host"))
            log("This phone cannot act as a USB host, so the cable way does not work here. The Wi-Fi ways do.");
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        unregisterReceiver(receiver);
        OtgSetup r = running;
        if (r != null) r.abort();
        cancelNote();
    }

    private int dp(int v) {
        return (int) (v * getResources().getDisplayMetrics().density + 0.5f);
    }

    private View buildScreen() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(16), dp(16), dp(16), dp(16));
        root.addView(title("Family MDM phone setup", 22));
        root.addView(text("Makes Family MDM the manager of a phone. Get a code first: on the dashboard, Codes > Enrollment code > Generate new code."));
        code = field("Code from the dashboard");
        server = field("Dashboard address (leave empty if the app already has it)");
        server.setInputType(InputType.TYPE_TEXT_VARIATION_URI);
        root.addView(code);
        root.addView(server);

        // ---- This phone ----
        root.addView(title("Set up THIS phone (Wi-Fi, Android 11+)", 18));
        root.addView(text("1. This phone must be on Wi-Fi. Settings > About phone > tap Build number 7 times.\n"
                + "2. Press the button below. Then in Settings > Developer options > Wireless debugging: switch it on, tap 'Pair device with pairing code'.\n"
                + "3. Pull down the notification from this app and type the 6-digit code there, then tap Send (the pairing window must stay open)."));
        selfGo = button("Set up this phone", v -> startSelf("setup"));
        selfCheck = button("Only check this phone (change nothing)", v -> startSelf("check"));
        selfBack = button("Put things back on this phone", v -> startSelf("restore"));
        root.addView(selfGo);
        root.addView(selfCheck);
        root.addView(selfBack);

        // ---- Another phone over Wi-Fi ----
        root.addView(title("Set up ANOTHER phone over Wi-Fi (Android 11+)", 18));
        root.addView(text("On the other phone (same Wi-Fi): Developer options > Wireless debugging on > 'Pair device with pairing code'. "
                + "Type the address and code it shows. Once paired, only the address is needed again."));
        pairAt = field("Pairing address, like 192.168.1.23:37123");
        pairAt.setInputType(InputType.TYPE_TEXT_VARIATION_URI);
        pairCode = field("6-digit pairing code");
        pairCode.setInputType(InputType.TYPE_CLASS_NUMBER);
        connectPort = field("Port under 'IP address & Port' (optional, found by itself)");
        connectPort.setInputType(InputType.TYPE_CLASS_NUMBER);
        root.addView(pairAt);
        root.addView(pairCode);
        root.addView(connectPort);
        wifiGo = button("Set up the other phone over Wi-Fi", v -> startWifi("setup"));
        wifiCheck = button("Only check it (change nothing)", v -> startWifi("check"));
        wifiBack = button("Put things back on it", v -> startWifi("restore"));
        root.addView(wifiGo);
        root.addView(wifiCheck);
        root.addView(wifiBack);

        // ---- Cable ----
        root.addView(title("Set up ANOTHER phone with a cable", 18));
        root.addView(text("1. On the OTHER phone: Developer options > USB debugging on.\n"
                + "2. Join the two phones with a USB cable and an OTG adapter on THIS phone.\n"
                + "3. Press the button, then tap Allow on the other phone when it asks."));
        go = button("Set up the other phone (cable)", v -> start("setup"));
        check = button("Only check it (change nothing)", v -> start("check"));
        back = button("Put things back (cable)", v -> start("restore"));
        root.addView(go);
        root.addView(check);
        root.addView(back);

        logView = new TextView(this);
        logView.setTypeface(Typeface.MONOSPACE);
        logView.setTextSize(13);
        logView.setPadding(0, dp(12), 0, dp(24));
        root.addView(logView);
        scroll = new ScrollView(this);
        scroll.addView(root);
        return scroll;
    }

    private TextView title(String s, int size) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(size);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setPadding(0, dp(18), 0, dp(4));
        return t;
    }

    private TextView text(String s) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setPadding(0, dp(4), 0, dp(8));
        return t;
    }

    private EditText field(String hint) {
        EditText e = new EditText(this);
        e.setHint(hint);
        e.setSingleLine(true);
        return e;
    }

    private Button button(String text, View.OnClickListener l) {
        Button x = new Button(this);
        x.setText(text);
        x.setAllCaps(false);
        x.setOnClickListener(l);
        return x;
    }

    private void setButtons(boolean on) {
        runOnUiThread(() -> {
            boolean host = getPackageManager().hasSystemFeature("android.hardware.usb.host");
            for (Button b : new Button[]{go, check, back}) b.setEnabled(on && host);
            boolean wifi = Build.VERSION.SDK_INT >= 24;
            for (Button b : new Button[]{wifiGo, wifiCheck, wifiBack}) b.setEnabled(on && wifi);
            for (Button b : new Button[]{selfGo, selfCheck, selfBack}) b.setEnabled(on && Build.VERSION.SDK_INT >= 30);
        });
    }

    private void log(String line) {
        runOnUiThread(() -> {
            logView.append(line + "\n");
            scroll.post(() -> scroll.fullScroll(View.FOCUS_DOWN));
        });
    }

    // ---------------- the cable ----------------

    private UsbDevice otherPhone() {
        UsbDevice found = null;
        int count = 0;
        for (UsbDevice d : usb.getDeviceList().values()) {
            if (UsbTransport.hasAdb(d)) {
                found = d;
                count++;
            }
        }
        if (count == 0) {
            log("No phone with USB debugging found on the cable. Check the OTG adapter and cable, and that USB debugging is on in the other phone's Developer options.");
            return null;
        }
        if (count > 1) {
            log("More than one phone is plugged in. Unplug the others so the wrong one is never changed.");
            return null;
        }
        return found;
    }

    private void start(String mode) {
        if (busy) return;
        UsbDevice d = otherPhone();
        if (d == null) return;
        if (!usb.hasPermission(d)) {
            pendingMode = mode;
            int flags = Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0;
            Intent i = new Intent(ACTION_PERMISSION).setPackage(getPackageName());
            usb.requestPermission(d, PendingIntent.getBroadcast(this, 0, i, flags));
            log("Allow this app to use the USB connection when Android asks.");
            return;
        }
        run(mode, UsbLink.opener(this, usb, d));
    }

    private final BroadcastReceiver receiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) {
            if (ACTION_CODE.equals(i.getAction())) {
                Bundle r = RemoteInput.getResultsFromIntent(i);
                CharSequence typed = r == null ? null : r.getCharSequence(KEY_CODE);
                if (typed != null) typedCode.offer(typed.toString().trim());
                note("Pairing with the code...", false);
            } else if (ACTION_PERMISSION.equals(i.getAction())) {
                UsbDevice d = i.getParcelableExtra(UsbManager.EXTRA_DEVICE);
                if (d != null && i.getBooleanExtra(UsbManager.EXTRA_PERMISSION_GRANTED, false) && pendingMode != null) {
                    String mode = pendingMode;
                    pendingMode = null;
                    run(mode, UsbLink.opener(MainActivity.this, usb, d));
                } else {
                    pendingMode = null;
                    log("The USB connection was not allowed, so nothing was done.");
                }
            } else if (UsbManager.ACTION_USB_DEVICE_DETACHED.equals(i.getAction())) {
                OtgSetup r = running;
                if (r != null) {
                    log("The cable was unplugged.");
                    r.abort();
                }
            }
        }
    };

    // ---------------- this phone, over its own wireless debugging ----------------

    private void startSelf(String mode) {
        if (busy) return;
        if (!((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).areNotificationsEnabled()) {
            log("This app's notifications are off, and the pairing code is typed into one. Allow them (opening the setting now), then press the button again.");
            try {
                startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
            } catch (Exception ignored) {
            }
            return;
        }
        final Context app = getApplicationContext();
        run(mode, log -> {
            // Already paired and Wireless debugging on: just connect.
            log.line("Looking for this phone's Wireless debugging...");
            List<WifiLink.Found> conn = WifiLink.discover(app, WifiLink.CONNECT, null, true, 4);
            if (!conn.isEmpty()) {
                try {
                    return WifiLink.connect(app, conn.get(0).host, conn.get(0).port);
                } catch (Exception notPaired) {
                    log.line("Not paired yet: pairing first.");
                }
            }
            log.line("Now open Settings > Developer options > Wireless debugging, switch it on and tap 'Pair device with pairing code'.");
            log.line("Then pull down the notification 'Type the pairing code', type the 6-digit code there and tap Send.");
            note("Type the 6-digit pairing code from Wireless debugging", true);
            try {
                openWirelessDebugging();
            } catch (Exception ignored) {
            }
            typedCode.clear();
            String typed = typedCode.poll(5, TimeUnit.MINUTES);
            if (typed == null) {
                cancelNote();
                throw new java.io.IOException("No pairing code was typed within 5 minutes. Press the button to try again.");
            }
            List<WifiLink.Found> pair = WifiLink.discover(app, WifiLink.PAIRING, null, true, 15);
            if (pair.isEmpty()) {
                note("The pairing window was not found. Keep it open and try again.", false);
                throw new java.io.IOException("This phone's pairing window was not found on the Wi-Fi. Keep 'Pair device with pairing code' open, make sure Wi-Fi is on, and try again.");
            }
            WifiLink.pair(app, pair.get(0).host, pair.get(0).port, typed);
            log.line("OK  Paired.");
            conn = WifiLink.discover(app, WifiLink.CONNECT, null, true, 15);
            if (conn.isEmpty()) throw new java.io.IOException("Paired, but Wireless debugging is not answering. Check it is still on and try again.");
            note("Paired. Setting up this phone...", false);
            return WifiLink.connect(app, conn.get(0).host, conn.get(0).port);
        });
    }

    private void openWirelessDebugging() {
        // There is no public screen for Wireless debugging itself; Developer options is the closest one.
        Intent i = new Intent(Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        startActivity(i);
    }

    private void channel() {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null)
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Pairing", NotificationManager.IMPORTANCE_HIGH));
    }

    private void note(String text, boolean askCode) {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        channel();
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this);
        b.setSmallIcon(android.R.drawable.stat_sys_data_bluetooth).setContentTitle("Family MDM phone setup").setContentText(text).setOngoing(askCode);
        if (askCode) {
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            PendingIntent pi = PendingIntent.getBroadcast(this, 1, new Intent(ACTION_CODE).setPackage(getPackageName()), flags);
            RemoteInput in = new RemoteInput.Builder(KEY_CODE).setLabel("Pairing code").build();
            b.addAction(new Notification.Action.Builder(android.R.drawable.ic_menu_edit, "Type the pairing code", pi).addRemoteInput(in).build());
        }
        nm.notify(NOTE, b.build());
    }

    private void cancelNote() {
        ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).cancel(NOTE);
    }

    // ---------------- another phone over Wi-Fi ----------------

    private void startWifi(String mode) {
        if (busy) return;
        final Context app = getApplicationContext();
        final String at = pairAt.getText().toString().trim(), typed = pairCode.getText().toString().trim(), cp = connectPort.getText().toString().trim();
        final String host = at.contains(":") ? at.substring(0, at.lastIndexOf(':')) : at;
        if (!host.matches("[0-9]{1,3}(\\.[0-9]{1,3}){3}")) {
            log("Type the other phone's address first, like 192.168.1.23:37123 (it is shown in its 'Pair with code' window).");
            return;
        }
        run(mode, log -> {
            int port = cp.matches("[0-9]{2,5}") ? Integer.parseInt(cp) : -1;
            if (port < 0) {
                log.line("Looking for " + host + " on the Wi-Fi...");
                List<WifiLink.Found> conn = WifiLink.discover(app, WifiLink.CONNECT, host, false, 6);
                if (!conn.isEmpty()) port = conn.get(0).port;
            }
            if (port > 0) {
                try {
                    return WifiLink.connect(app, host, port);
                } catch (Exception e) {
                    if (typed.isEmpty()) throw e;
                    log.line("Not paired yet: pairing first.");
                }
            }
            if (typed.isEmpty() || !at.contains(":")) throw new java.io.IOException("Type the pairing address (with its port) and the 6-digit code from the other phone's 'Pair with code' window.");
            int pairPort = Integer.parseInt(at.substring(at.lastIndexOf(':') + 1));
            WifiLink.pair(app, host, pairPort, typed);
            log.line("OK  Paired with " + host + ".");
            if (port < 0) {
                List<WifiLink.Found> conn = WifiLink.discover(app, WifiLink.CONNECT, host, false, 15);
                if (conn.isEmpty()) throw new java.io.IOException("Paired, but could not find the other phone's connection port. Type the port shown under 'IP address & Port' on its Wireless debugging screen and press the button again.");
                port = conn.get(0).port;
            }
            return WifiLink.connect(app, host, port);
        });
    }

    // ---------------- running ----------------

    private void run(final String mode, final Link.Opener opener) {
        if (busy) return;
        busy = true;
        final String c = code.getText().toString().trim(), s = server.getText().toString().trim();
        setButtons(false);
        final OtgSetup setup = new OtgSetup(this, this::log);
        running = setup;
        new Thread(() -> {
            try {
                boolean ok;
                if ("restore".equals(mode)) ok = setup.restore(opener);
                else ok = setup.run(opener, c, s, "check".equals(mode));
                runOnUiThread(() -> note(ok ? "Finished. Open this app to see what happened." : "Stopped: open this app to see why.", false));
            } finally {
                running = null;
                busy = false;
                setButtons(true);
            }
        }, "mdm-otg-setup").start();
    }
}
