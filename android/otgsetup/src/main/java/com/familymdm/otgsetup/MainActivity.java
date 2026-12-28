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
import android.animation.ValueAnimator;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.hardware.usb.UsbDevice;
import android.hardware.usb.UsbManager;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;

import java.util.List;
import java.util.concurrent.SynchronousQueue;
import java.util.concurrent.TimeUnit;

/**
 * Family MDM Phone Setup: makes a phone managed by LockGuard. Three ways to reach it:
 *  - This phone: it sets itself up through its own Wireless debugging (Android 11 and newer). The 6-digit pairing
 *    code is typed into this app's notification, so the "Pair with code" window can stay open in Settings.
 *  - Another phone over Wi-Fi: its Wireless debugging, on the same Wi-Fi, with the address and code it shows.
 *  - Another phone with a cable: USB cable + OTG adapter, this phone playing the computer.
 * The steps themselves are in OtgSetup. This is the screen: a home page with the three ways, then one page per way.
 */
public class MainActivity extends Activity {
    private static final String ACTION_PERMISSION = "com.familymdm.otgsetup.USB_PERMISSION";
    private static final String ACTION_CODE = "com.familymdm.otgsetup.PAIR_CODE";
    private static final String KEY_CODE = "code";
    private static final String CHANNEL = "pair";
    private static final int NOTE = 7;

    // Colors — SafeGuard's slate neutrals with LockGuard's indigo accent.
    private static final int BG = 0xFFFAFAFE, CARD = 0xFFFFFFFF, TEXT = 0xFF1A1C20, MUTED = 0xFF5A5F6B, BORDER = 0xFFDEE2EE,
            ACCENT = 0xFF3B50D4, ACCENT_END = 0xFF2D3FBB, ACCENT_SOFT = 0xFFE8EAFF,
            GOOD = 0xFF16A34A, GOOD_SOFT = 0xFFDCFCE7, BAD = 0xFFDC2626, BAD_SOFT = 0xFFFEE2E2;
    private static final Typeface MEDIUM = Typeface.create("sans-serif-medium", Typeface.NORMAL);

    private static final String SELF = "self", WIFI = "wifi", CABLE = "cable";

    private UsbManager usb;
    private FrameLayout frame;
    private View home;
    private EditText code, server, pairAt, pairCode, connectPort;
    private String method; // the page that is open, null on the home page

    // the page of one way
    private TextView primary, checkBtn, backBtn, statusTitle, statusText, detailsToggle, logView;
    private LinearLayout statusCard;
    private ProgressBar spinner;
    private ImageView statusIcon;
    private ScrollView pageScroll;
    private String lastProblem;

    private volatile OtgSetup running;
    private volatile boolean busy;
    private String pendingMode; // "setup", "check" or "restore", while the USB permission question is open
    /** The code typed into the notification reaches the waiting setup through here. */
    private final SynchronousQueue<String> typedCode = new SynchronousQueue<>();

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        usb = (UsbManager) getSystemService(Context.USB_SERVICE);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        SelfUpdate.check(this, s -> runOnUiThread(() -> android.widget.Toast.makeText(this, s, android.widget.Toast.LENGTH_LONG).show()));
        if (Build.VERSION.SDK_INT >= 26)
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        else getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        frame = new FrameLayout(this);
        frame.setBackgroundColor(BG);
        setContentView(frame);
        showUpdateCheck();
        IntentFilter f = new IntentFilter(ACTION_PERMISSION);
        f.addAction(UsbManager.ACTION_USB_DEVICE_DETACHED);
        f.addAction(ACTION_CODE);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(receiver, f, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(receiver, f);
        // Made while this screen is open, so Android 13+ asks right away to allow this app's notifications
        // (the pairing code is typed into one of them); made later, from Settings, it would never ask.
        channel();
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        unregisterReceiver(receiver);
        OtgSetup r = running;
        if (r != null) r.abort();
        cancelNote();
    }

    @Override
    public void onBackPressed() {
        if (method != null && !busy) showHome();
        else if (method == null) super.onBackPressed();
    }

    // ---------------- little building blocks ----------------

    private int dp(int v) {
        return (int) (v * getResources().getDisplayMetrics().density + 0.5f);
    }

    private GradientDrawable round(int color, int radiusDp, int strokeColor) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(dp(radiusDp));
        if (strokeColor != 0) g.setStroke(dp(1), strokeColor);
        return g;
    }

    private GradientDrawable gradient(int from, int to, int radiusDp) {
        GradientDrawable g = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{from, to});
        g.setCornerRadius(dp(radiusDp));
        return g;
    }

    private void pressable(View v, int color, int radiusDp, int strokeColor) {
        v.setBackground(new RippleDrawable(ColorStateList.valueOf(0x22000000 | (ACCENT & 0xFFFFFF)), round(color, radiusDp, strokeColor), round(Color.WHITE, radiusDp, 0)));
        v.setClickable(true);
        v.setFocusable(true);
    }

    private TextView text(String s, int sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        t.setLineSpacing(dp(3), 1f);
        if (bold) t.setTypeface(MEDIUM);
        return t;
    }

    private void reveal(View v) {
        if (ValueAnimator.areAnimatorsEnabled()) {
            v.setAlpha(0f);
            v.setTranslationY(dp(8));
            v.animate().alpha(1f).translationY(0f).setDuration(250L).start();
        }
    }

    private LinearLayout.LayoutParams wide(int top, int bottom) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        p.topMargin = dp(top);
        p.bottomMargin = dp(bottom);
        return p;
    }

    private LinearLayout card() {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setPadding(dp(20), dp(20), dp(20), dp(20));
        c.setBackground(round(CARD, 20, BORDER));
        c.setElevation(dp(2));
        return c;
    }

    /** A rounded square with a white-on-color icon. */
    private FrameLayout iconTile(int icon, int bg, int fg, int sizeDp) {
        FrameLayout f = new FrameLayout(this);
        f.setBackground(round(bg, sizeDp / 3, 0));
        ImageView i = new ImageView(this);
        i.setImageResource(icon);
        i.setImageTintList(ColorStateList.valueOf(fg));
        f.addView(i, new FrameLayout.LayoutParams(dp(sizeDp / 2), dp(sizeDp / 2), Gravity.CENTER));
        f.setLayoutParams(new LinearLayout.LayoutParams(dp(sizeDp), dp(sizeDp)));
        return f;
    }

    private EditText field(String label, String hint, LinearLayout into, int inputType) {
        TextView l = text(label, 13, MUTED, true);
        into.addView(l, wide(10, 6));
        EditText e = new EditText(this);
        e.setHint(hint);
        e.setSingleLine(true);
        e.setTextSize(16);
        e.setTextColor(TEXT);
        e.setHintTextColor(0xFF9EA2B6);
        e.setInputType(inputType);
        e.setPadding(dp(14), dp(13), dp(14), dp(13));
        e.setBackground(round(BG, 14, BORDER));
        into.addView(e, wide(0, 0));
        return e;
    }

    private TextView primaryButton(String s, View.OnClickListener l) {
        TextView t = text(s, 17, Color.WHITE, true);
        t.setGravity(Gravity.CENTER);
        t.setMinHeight(dp(54));
        t.setPadding(dp(20), dp(16), dp(20), dp(16));
        t.setBackground(new RippleDrawable(ColorStateList.valueOf(0x33FFFFFF), gradient(ACCENT, ACCENT_END, 16), round(Color.WHITE, 16, 0)));
        t.setElevation(dp(3));
        t.setClickable(true);
        t.setFocusable(true);
        t.setOnClickListener(l);
        return t;
    }

    private TextView quietButton(String s, View.OnClickListener l) {
        TextView t = text(s, 15, ACCENT, true);
        t.setGravity(Gravity.CENTER);
        t.setMinHeight(dp(48));
        t.setPadding(dp(16), dp(14), dp(16), dp(14));
        pressable(t, CARD, 14, BORDER);
        t.setOnClickListener(l);
        return t;
    }

    private ScrollView scroller(View content) {
        ScrollView s = new ScrollView(this);
        s.setFillViewport(true);
        s.setClipToPadding(false);
        s.addView(content);
        return s;
    }

    // ---------------- update gate ----------------

    private void showUpdateCheck() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setPadding(dp(32), dp(60), dp(32), dp(32));

        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.ic_shield);
        logo.setImageTintList(ColorStateList.valueOf(ACCENT));
        root.addView(logo, new LinearLayout.LayoutParams(dp(56), dp(56)));
        root.addView(text("LockGuard", 22, TEXT, true), wide(12, 0));
        TextView checking = text("Checking for updates...", 14, MUTED, false);
        checking.setGravity(Gravity.CENTER);
        root.addView(checking, wide(6, 0));
        ProgressBar spin = new ProgressBar(this);
        spin.setIndeterminateTintList(ColorStateList.valueOf(ACCENT));
        root.addView(spin, wide(20, 0));

        frame.removeAllViews();
        frame.addView(root);

        new Thread(() -> {
            SelfUpdate.CheckResult r = SelfUpdate.checkBlocking(this);
            runOnUiThread(() -> {
                if (r.offline) {
                    // Can't reach the server — let them in, the setup won't work without internet anyway
                    showHomePage();
                } else if (r.updateAvailable) {
                    showUpdateRequired(r.newest);
                } else {
                    showHomePage();
                }
            });
        }, "update-gate").start();
    }

    private void showUpdateRequired(int newest) {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setPadding(dp(32), dp(60), dp(32), dp(32));

        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.ic_shield);
        logo.setImageTintList(ColorStateList.valueOf(ACCENT));
        root.addView(logo, new LinearLayout.LayoutParams(dp(56), dp(56)));
        root.addView(text("Update required", 22, TEXT, true), wide(16, 0));
        TextView msg = text("Build " + newest + " is available. You are on build " + SelfUpdate.mine(this)
                + ". This app needs the latest version to set up a phone.", 14, MUTED, false);
        msg.setGravity(Gravity.CENTER);
        root.addView(msg, wide(8, 0));
        root.addView(primaryButton("Update now", v -> {
            v.setEnabled(false);
            v.setAlpha(0.5f);
            new Thread(() -> {
                SelfUpdate.doUpdate(this, s -> runOnUiThread(() ->
                        android.widget.Toast.makeText(this, s, android.widget.Toast.LENGTH_LONG).show()));
            }, "do-update").start();
        }), wide(24, 0));
        TextView retry = text("Check again", 14, ACCENT, true);
        retry.setGravity(Gravity.CENTER);
        retry.setPadding(0, dp(16), 0, 0);
        retry.setOnClickListener(v -> showUpdateCheck());
        root.addView(retry);

        frame.removeAllViews();
        frame.addView(root);
        reveal(root);
    }

    private void showHomePage() {
        home = buildHome();
        frame.removeAllViews();
        frame.addView(home);
    }

    // ---------------- the home page ----------------

    private View buildHome() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(BG);

        // Top: big accent banner with shield and name
        LinearLayout banner = new LinearLayout(this);
        banner.setOrientation(LinearLayout.VERTICAL);
        banner.setGravity(Gravity.CENTER);
        banner.setPadding(dp(32), dp(48), dp(32), dp(32));
        banner.setBackground(gradient(ACCENT, ACCENT_END, 0));
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.ic_shield);
        logo.setImageTintList(ColorStateList.valueOf(Color.WHITE));
        banner.addView(logo, new LinearLayout.LayoutParams(dp(64), dp(64)));
        TextView brand = text("LockGuard", 26, Color.WHITE, true);
        brand.setGravity(Gravity.CENTER);
        banner.addView(brand, wide(10, 0));
        TextView tagline = text("Phone setup", 15, 0xBBFFFFFF, false);
        tagline.setGravity(Gravity.CENTER);
        banner.addView(tagline, wide(2, 0));
        root.addView(banner);

        // Enrollment code — compact row under the banner
        LinearLayout codeRow = new LinearLayout(this);
        codeRow.setOrientation(LinearLayout.VERTICAL);
        codeRow.setPadding(dp(24), dp(20), dp(24), dp(0));
        TextView codeLabel = text("Enrollment code", 14, MUTED, true);
        codeRow.addView(codeLabel);
        code = new EditText(this);
        code.setHint("Optional — paste or type your code");
        code.setSingleLine(true);
        code.setTextSize(18);
        code.setTextColor(TEXT);
        code.setHintTextColor(0xFF9EA2B6);
        code.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS);
        code.setPadding(dp(16), dp(14), dp(16), dp(14));
        code.setBackground(round(CARD, 14, BORDER));
        codeRow.addView(code, wide(8, 0));
        final LinearLayout more = new LinearLayout(this);
        more.setOrientation(LinearLayout.VERTICAL);
        more.setVisibility(View.GONE);
        server = field("Dashboard address", "Only if it is not the usual one", more, InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        final TextView moreLink = text("Use a different dashboard", 13, ACCENT, true);
        moreLink.setPadding(0, dp(8), 0, 0);
        moreLink.setOnClickListener(v -> {
            more.setVisibility(View.VISIBLE);
            moreLink.setVisibility(View.GONE);
        });
        codeRow.addView(moreLink);
        codeRow.addView(more);
        root.addView(codeRow);

        // Section title
        TextView how = text("How are you connecting?", 18, TEXT, true);
        how.setPadding(dp(24), dp(24), dp(24), dp(12));
        root.addView(how);

        // Three big buttons — each is a tall card, not a row
        LinearLayout buttons = new LinearLayout(this);
        buttons.setOrientation(LinearLayout.VERTICAL);
        buttons.setPadding(dp(20), 0, dp(20), dp(32));

        boolean android11 = Build.VERSION.SDK_INT >= 30, host = getPackageManager().hasSystemFeature("android.hardware.usb.host");
        buttons.addView(bigOption(R.drawable.ic_phone, "This phone", "Set up over Wi-Fi debugging",
                android11 ? null : "Needs Android 11+", SELF), wide(0, 0));
        buttons.addView(bigOption(R.drawable.ic_wifi, "Wi-Fi", "From another phone on the same network",
                null, WIFI), wide(12, 0));
        buttons.addView(bigOption(R.drawable.ic_usb, "USB cable", "From another phone with a cable",
                host ? null : "No cable adapter", CABLE), wide(12, 0));

        root.addView(scroller(buttons), new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        return root;
    }

    /** A big option card with centered icon, title, and description. */
    private View bigOption(int icon, String title, String desc, String notHere, String which) {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.HORIZONTAL);
        card.setGravity(Gravity.CENTER_VERTICAL);
        card.setPadding(dp(20), dp(22), dp(16), dp(22));
        card.setBackground(round(CARD, 16, BORDER));
        card.setElevation(dp(2));
        if (notHere == null) {
            card.setBackground(new RippleDrawable(ColorStateList.valueOf(0x22000000 | (ACCENT & 0xFFFFFF)),
                    round(CARD, 16, BORDER), round(Color.WHITE, 16, 0)));
            card.setClickable(true);
            card.setFocusable(true);
        }

        // Icon circle
        FrameLayout circle = new FrameLayout(this);
        GradientDrawable circBg = new GradientDrawable();
        circBg.setShape(GradientDrawable.OVAL);
        circBg.setColor(notHere != null ? 0xFFE8E9ED : ACCENT_SOFT);
        circle.setBackground(circBg);
        ImageView ic = new ImageView(this);
        ic.setImageResource(icon);
        ic.setImageTintList(ColorStateList.valueOf(notHere != null ? 0xFFAAADB8 : ACCENT));
        circle.addView(ic, new FrameLayout.LayoutParams(dp(26), dp(26), Gravity.CENTER));
        card.addView(circle, new LinearLayout.LayoutParams(dp(52), dp(52)));

        // Text
        LinearLayout t = new LinearLayout(this);
        t.setOrientation(LinearLayout.VERTICAL);
        t.setPadding(dp(16), 0, dp(8), 0);
        t.addView(text(title, 18, notHere != null ? 0xFFAAADB8 : TEXT, true));
        TextView d = text(notHere != null ? notHere : desc, 13, notHere != null ? 0xFFBBBEC8 : MUTED, false);
        d.setPadding(0, dp(3), 0, 0);
        t.addView(d);
        card.addView(t, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        // Arrow
        ImageView chev = new ImageView(this);
        chev.setImageResource(R.drawable.ic_chevron);
        chev.setImageTintList(ColorStateList.valueOf(notHere != null ? 0xFFD0D2DA : ACCENT));
        card.addView(chev, new LinearLayout.LayoutParams(dp(24), dp(24)));

        if (notHere != null) card.setAlpha(0.6f);
        else card.setOnClickListener(v -> showPage(which));
        return card;
    }

    private void showHome() {
        method = null;
        frame.removeAllViews();
        frame.addView(home);
    }

    // ---------------- the page of one way ----------------

    private void showPage(String which) {
        method = which;
        lastProblem = null;
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);

        // Colored header bar matching the home banner
        LinearLayout header = new LinearLayout(this);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setPadding(dp(12), dp(14), dp(20), dp(14));
        header.setBackground(gradient(ACCENT, ACCENT_END, 0));
        header.setElevation(dp(2));
        FrameLayout back = iconTile(R.drawable.ic_back, 0x22FFFFFF, Color.WHITE, 40);
        back.setOnClickListener(v -> onBackPressed());
        header.addView(back);
        String title = SELF.equals(which) ? "This phone" : WIFI.equals(which) ? "Wi-Fi" : "USB cable";
        TextView tt = text(title, 18, Color.WHITE, true);
        tt.setPadding(dp(10), 0, 0, 0);
        header.addView(tt, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.ic_shield);
        logo.setImageTintList(ColorStateList.valueOf(0xBBFFFFFF));
        header.addView(logo, new LinearLayout.LayoutParams(dp(28), dp(28)));
        root.addView(header);

        LinearLayout body = new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        body.setPadding(dp(16), dp(16), dp(16), dp(32));

        LinearLayout steps = card();
        steps.addView(text("Before you start", 16, TEXT, true));
        String[] list;
        if (SELF.equals(which)) list = new String[]{
                "Connect this phone to Wi-Fi.",
                "Turn on Developer options: Settings > About phone > Software information > tap Build number 7 times.",
                "Press the button below. Developer options opens: turn on Wireless debugging and tap 'Pair device with pairing code'.",
                "Pull down the notification from this app, type the 6-digit code and tap Send. Leave the code window open while you do."};
        else if (WIFI.equals(which)) list = new String[]{
                "Put both phones on the same Wi-Fi.",
                "On the other phone, turn on Developer options (tap Build number 7 times) and Wireless debugging.",
                "On the other phone, tap 'Pair device with pairing code' and type what it shows below.",
                "Paired once already? Only the address is needed."};
        else list = new String[]{
                "On the other phone, turn on Developer options (tap Build number 7 times) and USB debugging.",
                "Join the phones with a USB cable and an OTG adapter on THIS phone.",
                "Press the button, then tap Allow on the other phone when it asks."};
        for (int i = 0; i < list.length; i++) steps.addView(step(i + 1, list[i]), wide(i == 0 ? 14 : 12, 0));
        body.addView(steps, wide(0, 0));

        if (WIFI.equals(which)) {
            LinearLayout f = card();
            f.addView(text("The other phone", 16, TEXT, true));
            pairAt = field("IP address & port", "192.168.1.23:37123", f, InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
            pairCode = field("Wi-Fi pairing code", "6 digits", f, InputType.TYPE_CLASS_NUMBER);
            connectPort = field("Connection port (optional)", "Found by itself", f, InputType.TYPE_CLASS_NUMBER);
            body.addView(f, wide(12, 0));
        }

        primary = primaryButton(SELF.equals(which) ? "Set up this phone" : "Set up the other phone", v -> go("setup"));
        body.addView(primary, wide(18, 0));
        LinearLayout row = new LinearLayout(this);
        checkBtn = quietButton("Only check", v -> go("check"));
        backBtn = quietButton("Put things back", v -> go("restore"));
        LinearLayout.LayoutParams half = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        row.addView(checkBtn, half);
        LinearLayout.LayoutParams half2 = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        half2.leftMargin = dp(10);
        row.addView(backBtn, half2);
        body.addView(row, wide(8, 0));
        TextView hint = text("'Only check' changes nothing. 'Put things back' restores anything a setup left off.", 12, MUTED, false);
        body.addView(hint, wide(8, 0));

        statusCard = card();
        statusCard.setVisibility(View.GONE);
        LinearLayout sr = new LinearLayout(this);
        sr.setGravity(Gravity.CENTER_VERTICAL);
        FrameLayout iconBox = new FrameLayout(this);
        spinner = new ProgressBar(this);
        spinner.setIndeterminateTintList(ColorStateList.valueOf(ACCENT));
        iconBox.addView(spinner, new FrameLayout.LayoutParams(dp(30), dp(30), Gravity.CENTER));
        statusIcon = new ImageView(this);
        statusIcon.setPadding(dp(6), dp(6), dp(6), dp(6));
        statusIcon.setVisibility(View.GONE);
        iconBox.addView(statusIcon, new FrameLayout.LayoutParams(dp(36), dp(36), Gravity.CENTER));
        sr.addView(iconBox, new LinearLayout.LayoutParams(dp(40), dp(40)));
        LinearLayout st = new LinearLayout(this);
        st.setOrientation(LinearLayout.VERTICAL);
        st.setPadding(dp(14), 0, 0, 0);
        statusTitle = text("Working...", 17, TEXT, true);
        statusText = text("", 14, MUTED, false);
        st.addView(statusTitle);
        st.addView(statusText, wide(2, 0));
        sr.addView(st, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        statusCard.addView(sr);
        detailsToggle = text("Show details", 14, ACCENT, true);
        detailsToggle.setPadding(0, dp(14), 0, 0);
        logView = text("", 12, MUTED, false);
        logView.setTypeface(Typeface.MONOSPACE);
        logView.setPadding(dp(12), dp(12), dp(12), dp(12));
        logView.setBackground(round(BG, 12, 0));
        logView.setTextIsSelectable(true);
        logView.setVisibility(View.GONE);
        detailsToggle.setOnClickListener(v -> {
            boolean show = logView.getVisibility() != View.VISIBLE;
            logView.setVisibility(show ? View.VISIBLE : View.GONE);
            detailsToggle.setText(show ? "Hide details" : "Show details");
        });
        statusCard.addView(detailsToggle);
        statusCard.addView(logView, wide(10, 0));
        body.addView(statusCard, wide(14, 0));

        pageScroll = scroller(body);
        root.addView(pageScroll, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        frame.removeAllViews();
        frame.addView(root);
        reveal(pageScroll);
        setButtons(!busy);
    }

    private View step(int n, String s) {
        LinearLayout r = new LinearLayout(this);
        r.setPadding(0, dp(2), 0, dp(2));
        TextView num = text(String.valueOf(n), 12, ACCENT, true);
        num.setGravity(Gravity.CENTER);
        num.setBackground(round(ACCENT_SOFT, 14, 0));
        LinearLayout.LayoutParams np = new LinearLayout.LayoutParams(dp(28), dp(28));
        r.addView(num, np);
        TextView t = text(s, 14, TEXT, false);
        t.setPadding(dp(12), dp(4), 0, 0);
        r.addView(t, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        return r;
    }

    private void setButtons(boolean on) {
        runOnUiThread(() -> {
            for (TextView b : new TextView[]{primary, checkBtn, backBtn}) {
                if (b == null) continue;
                b.setEnabled(on);
                b.setAlpha(on ? 1f : 0.5f);
                b.setElevation(on ? dp(b == primary ? 3 : 0) : 0);
            }
        });
    }

    /** One line from the steps: goes into the details, and the newest one is shown in plain words. */
    private void log(String line) {
        runOnUiThread(() -> {
            if (logView == null) return;
            statusCard.setVisibility(View.VISIBLE);
            logView.append(line + "\n");
            String plain = line.startsWith("OK  ") ? line.substring(4) : line;
            if (line.startsWith("----")) return;
            if (plain.startsWith("PROBLEM: ")) {
                lastProblem = plain.substring(9);
                plain = lastProblem;
            }
            statusText.setText(plain);
        });
    }

    private void working() {
        statusCard.setVisibility(View.VISIBLE);
        spinner.setVisibility(View.VISIBLE);
        statusIcon.setVisibility(View.GONE);
        statusTitle.setText("Working...");
        statusTitle.setTextColor(TEXT);
        statusText.setText("");
        logView.setText("");
        lastProblem = null;
        statusCard.setBackground(round(CARD, 22, BORDER));
        pageScroll.post(() -> pageScroll.smoothScrollTo(0, statusCard.getTop()));
    }

    private void finished(boolean ok, String mode) {
        runOnUiThread(() -> {
            if (statusCard == null) return;
            spinner.setVisibility(View.GONE);
            statusIcon.setVisibility(View.VISIBLE);
            statusIcon.setImageResource(ok ? R.drawable.ic_check : R.drawable.ic_alert);
            statusIcon.setImageTintList(ColorStateList.valueOf(Color.WHITE));
            statusIcon.setBackground(round(ok ? GOOD : BAD, 18, 0));
            statusCard.setBackground(round(ok ? GOOD_SOFT : BAD_SOFT, 20, 0));
            statusCard.setElevation(dp(ok ? 3 : 1));
            statusTitle.setText(ok ? ("check".equals(mode) ? "Checked: nothing was changed" : "restore".equals(mode) ? "Everything is back on" : "Done: LockGuard is set up")
                    : "Did not finish");
            statusTitle.setTextColor(ok ? GOOD : BAD);
            if (!ok && lastProblem != null) statusText.setText(lastProblem);
            reveal(statusCard);
            pageScroll.post(() -> pageScroll.smoothScrollTo(0, statusCard.getTop()));
        });
    }

    private void go(String mode) {
        if (busy || method == null) return;
        if (SELF.equals(method)) startSelf(mode);
        else if (WIFI.equals(method)) startWifi(mode);
        else start(mode);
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
            say(false, "No phone found on the cable", "Check the cable and the OTG adapter, and that USB debugging is on in the other phone's Developer options.");
            return null;
        }
        if (count > 1) {
            say(false, "More than one phone is plugged in", "Unplug the others, so the wrong one is never changed.");
            return null;
        }
        return found;
    }

    /** A message on the status card without running anything. */
    private void say(boolean ok, String title, String body) {
        runOnUiThread(() -> {
            working();
            lastProblem = ok ? null : body;
            statusText.setText(body);
            spinner.setVisibility(View.GONE);
            statusIcon.setVisibility(View.VISIBLE);
            statusIcon.setImageResource(ok ? R.drawable.ic_check : R.drawable.ic_alert);
            statusIcon.setImageTintList(ColorStateList.valueOf(Color.WHITE));
            statusIcon.setBackground(round(ok ? GOOD : BAD, 18, 0));
            statusCard.setBackground(round(ok ? GOOD_SOFT : BAD_SOFT, 22, 0));
            statusTitle.setText(title);
            statusTitle.setTextColor(ok ? GOOD : BAD);
        });
    }

    private void start(String mode) {
        UsbDevice d = otherPhone();
        if (d == null) return;
        if (!usb.hasPermission(d)) {
            pendingMode = mode;
            int flags = Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0;
            Intent i = new Intent(ACTION_PERMISSION).setPackage(getPackageName());
            usb.requestPermission(d, PendingIntent.getBroadcast(this, 0, i, flags));
            say(true, "Allow the USB connection", "Tap OK when Android asks whether this app may use the USB device.");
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
                    say(false, "USB not allowed", "The USB connection was not allowed, so nothing was done.");
                }
            } else if (UsbManager.ACTION_USB_DEVICE_DETACHED.equals(i.getAction())) {
                OtgSetup r = running;
                if (r != null) {
                    log("PROBLEM: The cable was unplugged.");
                    r.abort();
                }
            }
        }
    };

    // ---------------- this phone, over its own wireless debugging ----------------

    private void startSelf(String mode) {
        if (!((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).areNotificationsEnabled()) {
            say(false, "Allow notifications first", "The pairing code is typed into a notification from this app. Allow them in the screen that opens, then come back and press the button again.");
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
            log.line("Waiting for the pairing code: turn on Wireless debugging, tap 'Pair device with pairing code', then type the code into this app's notification and tap Send.");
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
            log.line("Pairing...");
            List<WifiLink.Found> pair = WifiLink.discover(app, WifiLink.PAIRING, null, true, 15);
            if (pair.isEmpty()) {
                note("The pairing window was not found. Keep it open and try again.", false);
                throw new java.io.IOException("The pairing window was not found. Keep 'Pair device with pairing code' open, make sure Wi-Fi is on, and try again.");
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
        b.setSmallIcon(R.drawable.ic_shield).setColor(ACCENT).setContentTitle("Phone setup").setContentText(text).setOngoing(askCode)
                .setContentIntent(PendingIntent.getActivity(this, 2, new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        if (askCode) {
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            PendingIntent pi = PendingIntent.getBroadcast(this, 1, new Intent(ACTION_CODE).setPackage(getPackageName()), flags);
            RemoteInput in = new RemoteInput.Builder(KEY_CODE).setLabel("Pairing code").build();
            b.addAction(new Notification.Action.Builder(R.drawable.ic_shield, "Type the pairing code", pi).addRemoteInput(in).build());
        }
        nm.notify(NOTE, b.build());
    }

    private void cancelNote() {
        ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).cancel(NOTE);
    }

    // ---------------- another phone over Wi-Fi ----------------

    private void startWifi(String mode) {
        final Context app = getApplicationContext();
        final String at = pairAt.getText().toString().trim(), typed = pairCode.getText().toString().trim(), cp = connectPort.getText().toString().trim();
        final String host = at.contains(":") ? at.substring(0, at.lastIndexOf(':')) : at;
        if (!host.matches("[0-9]{1,3}(\\.[0-9]{1,3}){3}")) {
            say(false, "Type the other phone's address", "It is shown in its 'Pair with code' window, like 192.168.1.23:37123.");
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
            if (typed.isEmpty() || !at.contains(":")) throw new java.io.IOException("Type the address with its port and the 6-digit code from the other phone's 'Pair with code' window.");
            int pairPort = Integer.parseInt(at.substring(at.lastIndexOf(':') + 1));
            log.line("Pairing with " + host + "...");
            WifiLink.pair(app, host, pairPort, typed);
            log.line("OK  Paired with " + host + ".");
            if (port < 0) {
                List<WifiLink.Found> conn = WifiLink.discover(app, WifiLink.CONNECT, host, false, 15);
                if (conn.isEmpty()) throw new java.io.IOException("Paired, but the other phone's connection port was not found. Type the port shown under 'IP address & Port' on its Wireless debugging screen and try again.");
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
        working();
        final OtgSetup setup = new OtgSetup(this, this::log);
        running = setup;
        new Thread(() -> {
            boolean ok = false;
            try {
                if ("restore".equals(mode)) ok = setup.restore(opener);
                else ok = setup.run(opener, c, s, "check".equals(mode));
                final boolean done = ok;
                runOnUiThread(() -> note(done ? "Finished. Open the app to see the result." : "Stopped. Open the app to see why.", false));
            } finally {
                running = null;
                busy = false;
                finished(ok, mode);
                setButtons(true);
            }
        }, "mdm-otg-setup").start();
    }
}
