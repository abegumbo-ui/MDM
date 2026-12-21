package com.familymdm.agent;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import android.text.InputType;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

import java.text.DateFormat;
import java.util.Date;

/**
 * Status and enrollment screen. Actions are locked behind codes the administrator controls: one-time
 * codes made in the dashboard (install an APK, remove the agent) or the offline master code.
 */
public class MainActivity extends Activity {
    private static final int PICK_MESSAGE_PHOTO = 1;
    private static final int REQUEST_CODE_ENTRY = 2;
    private static final int REQUEST_APP_PIN = 3;
    private static final int REQUEST_MASTER_BYPASS = 4;
    // Which CodeRedeem type REQUEST_CODE_ENTRY's result is for -- set right before launching it.
    private String pendingCodeType;

    // Cleared the instant this screen loses focus (onPause), so leaving this app for any reason at
    // all -- the home button, switching apps, even a system picker launched from here -- demands
    // the PIN again on return. Deliberately strict: no grace period, no exemption for internal
    // navigation.
    private static boolean appLockPassed = false;
    // recreate() (used right after a successful unlock) triggers this same Activity's own onPause()
    // as part of tearing down the old instance -- without this, that onPause would immediately
    // reset appLockPassed back to false before the new instance ever got to check it, undoing the
    // unlock that was just entered.
    private static boolean suppressNextLockReset = false;
    private boolean locked;

    private TextView status;
    private LinearLayout logoHolder;
    private LinearLayout statusCard;
    private TextView updateText;
    private LinearLayout ownerBox;
    private LinearLayout modeBox;
    private LinearLayout switchBox;
    private boolean showEnroll;
    private boolean reshowFrp;
    private LinearLayout enrollBox;
    private LinearLayout actionsBox;
    private EditText serverField;
    private EditText codeField;
    private android.widget.Button enrollButton;
    private android.widget.Button updateButton;
    private android.widget.Button refreshButton;
    private LinearLayout statusIconBox;
    private android.widget.ImageView statusIcon;
    private android.widget.GridLayout quickGrid;
    private LinearLayout homeRoot;
    private LinearLayout updatingBox;
    private final Runnable refreshUpdating = new Runnable() {
        @Override
        public void run() {
            if (updatingBox != null) UpdateWatch.fill(MainActivity.this, updatingBox);
            refreshHandler.postDelayed(this, 2000);
        }
    };
    /** Whether the bottom bar is shown (only once the phone is set up); changes rebuild the screen frame. */
    private Boolean navShown;
    private final android.os.Handler refreshHandler = new android.os.Handler(android.os.Looper.getMainLooper());
    /** Redraws the status the moment restrictions turned off for a while come back on (red turns green again). */
    private final Runnable offEnds = this::refresh;

    /** "9:30 PM" today, or "Tue 9:30 PM" on another day. */
    private String whenText(long at) {
        String time = DateFormat.getTimeInstance(DateFormat.SHORT).format(new Date(at));
        if (android.text.format.DateUtils.isToday(at)) return time;
        return new java.text.SimpleDateFormat("EEE", java.util.Locale.getDefault()).format(new Date(at)) + " " + time;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        try {
            PolicyApplier.firstLocks(this); // does nothing unless LockGuard has just become this phone's manager
        } catch (Exception ignored) {
        }
        if (getIntent().getBooleanExtra("dropAdmin", false)) {
            dropLeftoverAdmin();
            finish();
            return;
        }
        checkAppLock();
        if (locked) return;
        seedDnsDefaultsIfNeeded();
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        int pad = Ui.dp(this, 20);
        root.setPadding(pad, Ui.dp(this, 12), pad, pad);

        // The header: the shield and the name.
        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(android.view.Gravity.CENTER_VERTICAL);
        android.widget.ImageView mark = new android.widget.ImageView(this);
        mark.setImageResource(R.drawable.ic_shield);
        mark.setColorFilter(Theme.get(this).muted);
        header.addView(mark, new LinearLayout.LayoutParams(Ui.dp(this, 18), Ui.dp(this, 18)));
        TextView name = Ui.sectionLabel(this, "LockGuard");
        name.setPadding(Ui.dp(this, 8), Ui.dp(this, 12), 0, Ui.dp(this, 12));
        header.addView(name);
        header.setPadding(0, 0, 0, 0);
        Ui.add(root, header, 0);
        logoHolder = new LinearLayout(this);
        logoHolder.setOrientation(LinearLayout.VERTICAL);
        Ui.add(root, logoHolder, 0);

        // How the phone is: the headline of the page, with two small buttons under it.
        statusCard = new LinearLayout(this);
        statusCard.setOrientation(LinearLayout.VERTICAL);
        statusCard.setPadding(0, Ui.dp(this, 20), 0, Ui.dp(this, 8));
        Ui.add(root, statusCard, 0);
        LinearLayout statusRow = new LinearLayout(this);
        statusRow.setOrientation(LinearLayout.HORIZONTAL);
        statusRow.setGravity(android.view.Gravity.CENTER_VERTICAL);
        statusIconBox = new LinearLayout(this);
        statusIconBox.setGravity(android.view.Gravity.CENTER);
        statusIcon = new android.widget.ImageView(this);
        statusIcon.setImageResource(R.drawable.ic_shield);
        statusIconBox.addView(statusIcon, new LinearLayout.LayoutParams(Ui.dp(this, 26), Ui.dp(this, 26)));
        statusRow.addView(statusIconBox, new LinearLayout.LayoutParams(Ui.dp(this, 52), Ui.dp(this, 52)));
        LinearLayout statusWords = new LinearLayout(this);
        statusWords.setOrientation(LinearLayout.VERTICAL);
        status = Ui.body(this, "", false);
        status.setTextSize(26);
        status.setTypeface(Theme.get(this).heading);
        statusWords.addView(status);
        updateText = Ui.body(this, "", true);
        statusWords.addView(updateText);
        LinearLayout.LayoutParams swl = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        swl.leftMargin = Ui.dp(this, 14);
        statusRow.addView(statusWords, swl);
        statusCard.addView(statusRow);
        refreshButton = Ui.button(this, "Refresh", Ui.TONAL, v -> {
            AgentService.requestSync();
            toast("Checking in with the dashboard…");
            refreshHandler.postDelayed(this::refresh, 2500);
        });
        updateButton = Ui.button(this, "Update", Ui.TONAL, v -> showUpdateScreen());
        refreshButton.setSingleLine(true);
        updateButton.setSingleLine(true);
        java.util.List<android.widget.Button> statusButtons = new java.util.ArrayList<>();
        statusButtons.add(refreshButton);
        statusButtons.add(updateButton);
        Ui.add(statusCard, Ui.buttonPairs(this, statusButtons), 20);

        // ---- step 1: device owner (shown until the adb command has been run) ----
        ownerBox = Ui.card(this, root);
        ownerBox.addView(Ui.titleText(this, "Step 1: make this app the device owner"));
        ownerBox.addView(Ui.body(this, "Connect the phone to a computer with USB debugging on and no accounts on the phone, then run this on the computer:", true));
        TextView adbCommand = Ui.body(this, "adb shell dpm set-device-owner com.familymdm.agent/.AdminReceiver", false);
        adbCommand.setTextIsSelectable(true);
        adbCommand.setTypeface(android.graphics.Typeface.MONOSPACE);
        adbCommand.setPadding(Ui.dp(this, 12), Ui.dp(this, 10), Ui.dp(this, 12), Ui.dp(this, 10));
        Ui.add(ownerBox, adbCommand, 8);
        ownerBox.addView(Ui.body(this, "It should print \"Success\". This screen updates by itself.", true));
        Ui.add(ownerBox, Ui.button(this, "Skip for now (preview only)", Ui.OUTLINED, v -> {
            Ui.alertDialog(this)
                    .setTitle("Skip step 1?")
                    .setMessage("Only for trying out the screens on a phone you're not setting up for real. Without device owner, nothing is actually hidden, locked, or restricted — every switch here will look like it works but won't enforce anything. Do step 1 for real use.")
                    .setNegativeButton("Cancel", null)
                    .setPositiveButton("Skip", (d, w) -> {
                        Agent.prefs(this).edit().putBoolean("previewSkip", true).apply();
                        refresh();
                    })
                    .show();
        }), 12);

        // ---- step 2: online or offline ----
        modeBox = Ui.card(this, root);
        modeBox.addView(Ui.titleText(this, "How do you want to use this phone?"));
        modeBox.addView(Ui.body(this, "Online: control it from a dashboard website. Offline: set everything up on this phone only, with no server.", true));
        Ui.add(modeBox, Ui.button(this, "Connect to a dashboard (online)", Ui.FILLED, v -> {
            showEnroll = true;
            refresh();
        }), 12);
        Ui.add(modeBox, Ui.button(this, "Use it on its own (offline)", Ui.TONAL, v -> startStandaloneSetup()), 8);

        // ---- enrollment ----
        enrollBox = Ui.card(this, root);
        enrollBox.addView(Ui.titleText(this, "Connect to the dashboard"));
        serverField = Ui.field(this, "Dashboard address (https://...)");
        Ui.add(enrollBox, serverField, 12);
        String defaultServer = getString(R.string.default_server);
        if (!defaultServer.isEmpty()) {
            serverField.setText(defaultServer);
            serverField.setVisibility(View.GONE);
            Ui.add(enrollBox, Ui.button(this, "Use a different dashboard", Ui.OUTLINED,
                    v -> serverField.setVisibility(View.VISIBLE)), 8);
        }
        codeField = Ui.field(this, "Enrollment code");
        Ui.add(enrollBox, codeField, 8);
        enrollButton = Ui.button(this, "Enroll", Ui.FILLED, v -> enroll());
        Ui.add(enrollBox, enrollButton, 12);

        // ---- code-protected actions (shown once enrolled) ----
        actionsBox = new LinearLayout(this);
        actionsBox.setOrientation(LinearLayout.VERTICAL);
        Ui.add(root, actionsBox, 0);

        // "Updating now": any app being installed or updated, with its icon and progress (refreshed while Home is open).
        updatingBox = new LinearLayout(this);
        updatingBox.setOrientation(LinearLayout.VERTICAL);
        updatingBox.setVisibility(View.GONE);
        Ui.add(actionsBox, updatingBox, 20);
        quickGrid = Ui.cardGrid(this);
        Ui.add(actionsBox, quickGrid, 16);
        Ui.add(actionsBox, Ui.rowTile(this, "Message your parent", "Write to them, with a photo if you like", R.drawable.ic_message_tile, v -> promptMessage()), 0);
        Ui.add(actionsBox, Ui.rowTile(this, "Change the look", Theme.get(this).name + " · " + Theme.get(this).hint, R.drawable.ic_palette_tile, v -> LookPicker.show(this)), 0);
        // Removing LockGuard stays possible, with the administrator code, but quietly at the bottom.
        TextView remove = Ui.body(this, "Remove LockGuard (administrator code)", true);
        remove.setTextSize(13);
        remove.setGravity(android.view.Gravity.CENTER);
        remove.setPadding(0, Ui.dp(this, 14), 0, Ui.dp(this, 14));
        remove.setOnClickListener(v -> promptCode("uninstall"));
        Ui.add(actionsBox, remove, 18);
        switchBox = Ui.card(this, actionsBox);
        switchBox.addView(Ui.titleText(this, "Dashboard"));
        switchBox.addView(Ui.body(this, "Want to control this phone from a dashboard website instead?", true));
        Ui.add(switchBox, Ui.button(this, "Connect to a dashboard", Ui.OUTLINED, v -> {
            showEnroll = true;
            refresh();
        }), 12);

        homeRoot = root;
        String server = getIntent().getStringExtra("server");
        String code = getIntent().getStringExtra("code");
        if (server != null) serverField.setText(server);
        if (code != null) codeField.setText(code);
        if (server != null && code != null && !Agent.enrolled(this)) enroll();
        askBatteryExemptionOnce();
    }

    /**
     * "adb shell am start -n com.familymdm.agent/.MainActivity --ez dropAdmin true" (the Windows phone installer sends it): gives up a
     * leftover device-admin registration. Android records, when an app is first activated as an admin, whether it was a test-only app, and
     * never looks again. So an app that an earlier failed hand-over left registered as an ordinary admin stays "not test-only" even after it
     * is reinstalled as a test build, and Android keeps refusing to make it the manager of a phone with accounts. Only the app itself can
     * remove its own registration (not "adb shell dpm"), then the next "dpm set-device-owner" registers it afresh. Does nothing once the
     * app is the manager (device owner or profile owner), so it cannot undo an enrolment.
     */
    private void dropLeftoverAdmin() {
        try {
            android.app.admin.DevicePolicyManager dpm = Agent.dpm(this);
            if (dpm.isDeviceOwnerApp(getPackageName()) || dpm.isProfileOwnerApp(getPackageName())) return;
            android.content.ComponentName admin = Agent.admin(this);
            if (dpm.isAdminActive(admin)) dpm.removeActiveAdmin(admin);
        } catch (Exception ignored) {
        }
    }

    /**
     * Without this, Android's own battery management can throttle the background sync loop to
     * minutes instead of ~15 seconds once the screen's been off a while -- the "Allow background
     * activity" button lower on this screen does the same thing, but only if someone finds it and
     * taps it themselves. This asks once, automatically, the first time the app is opened (the
     * system still shows its own one-tap confirmation; that part can't be skipped).
     */
    private void askBatteryExemptionOnce() {
        if (Agent.prefs(this).getBoolean("askedBattery", false)) return;
        Agent.prefs(this).edit().putBoolean("askedBattery", true).apply();
        android.os.PowerManager pm = (android.os.PowerManager) getSystemService(POWER_SERVICE);
        if (pm != null && !pm.isIgnoringBatteryOptimizations(getPackageName())) {
            try {
                startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName())));
            } catch (Exception ignored) {
            }
        }
    }

    /** The starting DNS Hostname Block/Allow lists (see DnsDefaults), same ones the Lockdown app
     * seeds on its own first run -- seeded here into this app's own DnsBlocklist/DnsAllowlist,
     * guarded so it only ever runs once per phone. Left as plain set() calls (not setLocal()), so
     * PolicyApplier.applyDnsFilter()/applyDnsAllowlist()'s existing rev==0-and-non-empty check is
     * what actually hands this up to the dashboard on the very first sync -- the same seed-guard
     * pattern already used for WholeAppBlocklist/NetworkBlocklist/PerAppDnsAllowlist, not a new one. */
    private void seedDnsDefaultsIfNeeded() {
        if (Agent.prefs(this).getBoolean("dnsDefaultsSeeded", false)) return;
        java.util.Set<String> block = new java.util.LinkedHashSet<>(DnsBlocklist.list(this));
        block.addAll(DnsDefaults.BLOCKLIST);
        DnsBlocklist.set(this, block);
        java.util.Set<String> allow = new java.util.LinkedHashSet<>(DnsAllowlist.list(this));
        allow.addAll(DnsDefaults.ALLOWLIST);
        DnsAllowlist.set(this, allow);
        Agent.prefs(this).edit().putBoolean("dnsDefaultsSeeded", true).apply();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent); // a tap on one of LockGuard's notifications while this screen is already open
    }

    /** Notifications that always stay (LockGuard, LockGuard filter) open here and say what they are there for. */
    static PendingIntent explainIntent(Context c, String which) {
        Intent i = new Intent(c, MainActivity.class).putExtra("explain", which)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c, "filter".equals(which) ? 41 : 40, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private void explainNotification() {
        String which = getIntent() == null ? null : getIntent().getStringExtra("explain");
        if (which == null) return;
        getIntent().removeExtra("explain");
        String title, msg;
        if ("filter".equals(which)) {
            String now = Agent.prefs(this).getString("dnsFilterNotifText", "Keeping you safe");
            title = Agent.prefs(this).getString("dnsFilterNotifTitle", "LockGuard filter");
            msg = "Right now: " + now + ".\n\nThis is LockGuard's web filter. It checks the websites and apps this phone connects to and blocks the ones your parent's rules don't allow.\n\nAndroid shows the key icon at the top while it runs. It has to stay on; it can't be turned off from here.";
        } else {
            title = "LockGuard";
            String now = "Connected to your dashboard";
            try {
                org.json.JSONObject p = new org.json.JSONObject(Agent.prefs(this).getString("policy", "{}"));
                String t = com.familymdm.agent.sitepolicy.TimerText.describe(System.currentTimeMillis(),
                        p.optLong("internetOffUntil", 0), p.optLong("pauseUntil", 0), p.optLong("restrictionsOffUntil", 0));
                if (t != null) now = t;
            } catch (Exception ignored) {
            }
            msg = "Right now: " + now + ".\n\nThis keeps LockGuard running in the background, so it can check in with your parent's dashboard, get new rules, and send your requests and their answers.\n\nAndroid needs this notification to let it keep running. It has to stay on.";
        }
        Ui.alertDialog(this).setIcon(R.drawable.ic_shield).setTitle(title).setMessage(msg).setPositiveButton("OK", null).show();
    }

    @Override
    protected void onResume() {
        super.onResume();
        checkAppLock();
        if (locked) return;
        refresh();
        explainNotification();
        refreshHandler.removeCallbacks(refreshUpdating);
        refreshHandler.removeCallbacks(offEnds);
        refreshHandler.post(refreshUpdating);
        Agent.startServiceIfEnrolled(this);
        if (Agent.enrolled(this) || Agent.standalone(this)) checkUpdate(false);
        if (reshowFrp) {
            reshowFrp = false;
            askFrp();
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        refreshHandler.removeCallbacks(refreshUpdating);
        refreshHandler.removeCallbacks(offEnds);
        if (suppressNextLockReset) {
            suppressNextLockReset = false;
        } else {
            appLockPassed = false;
        }
    }

    /** Shows the lock screen if app lock is on and hasn't been passed since the last time this screen lost focus. */
    private void checkAppLock() {
        if (!locked && Agent.prefs(this).getBoolean("appLock", false) && !appLockPassed) {
            showLockScreen();
        }
    }

    // Held across the activity-result round trip to the photo picker, so the typed message isn't
    // lost while that's open.
    private String pendingMessageText;

    // A photo picked for the message being written (kept while the picker is open).
    private String pendingMessagePhoto;

    /**
     * "Message the administrator": a sheet from the bottom with quick picks, a real text box, an optional photo, and the
     * last messages sent. The message goes to the dashboard with the next check-in (it is also kept on the phone).
     */
    private void promptMessage() {
        final android.app.Dialog sheet = new android.app.Dialog(this);
        sheet.requestWindowFeature(android.view.Window.FEATURE_NO_TITLE);
        android.widget.ScrollView scroll = new android.widget.ScrollView(this);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        int pad = Ui.dp(this, 22);
        box.setPadding(pad, Ui.dp(this, 12), pad, pad);
        scroll.addView(box);
        // The little handle at the top of a sheet.
        View handle = new View(this);
        android.graphics.drawable.GradientDrawable hg = new android.graphics.drawable.GradientDrawable();
        hg.setColor(Ui.color(this, R.color.m3_outline));
        hg.setCornerRadius(Ui.dp(this, 3));
        handle.setBackground(hg);
        LinearLayout.LayoutParams hlp = new LinearLayout.LayoutParams(Ui.dp(this, 40), Ui.dp(this, 5));
        hlp.gravity = android.view.Gravity.CENTER_HORIZONTAL;
        hlp.bottomMargin = Ui.dp(this, 14);
        box.addView(handle, hlp);

        TextView title = Ui.titleText(this, "Message your parent");
        title.setTextSize(21);
        box.addView(title);
        Ui.add(box, Ui.body(this, "It shows on their dashboard the next time this phone checks in, usually within a minute.", true), 6);

        final EditText input = Ui.field(this, "Write your message…");
        input.setSingleLine(false);
        input.setMinLines(4);
        input.setMaxLines(8);
        input.setGravity(android.view.Gravity.TOP | android.view.Gravity.START);
        input.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_FLAG_MULTI_LINE
                | android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        input.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(500)});
        if (pendingMessageText != null) input.setText(pendingMessageText);

        // Quick picks: one tap writes the message.
        Ui.add(box, Ui.body(this, "Quick messages", false), 16);
        java.util.List<View> chips = new java.util.ArrayList<>();
        for (String q : new String[]{"Can I have more time?", "Please allow an app", "Please allow a website", "Please call me", "I'm OK"}) {
            TextView chip = Ui.chip(this, q);
            chip.setTextSize(14);
            chip.setTextColor(Ui.color(this, R.color.m3_on_surface));
            chip.setPadding(Ui.dp(this, 14), Ui.dp(this, 9), Ui.dp(this, 14), Ui.dp(this, 9));
            chip.setOnClickListener(v -> {
                input.setText(q);
                input.setSelection(q.length());
            });
            chips.add(chip);
        }
        Ui.add(box, Ui.wrapRow(this, chips), 8);
        Ui.add(box, input, 14);

        // The photo: attach, or show that one is attached.
        final TextView photoNote = Ui.body(this, pendingMessagePhoto == null ? "" : "✓ A photo is attached.", false);
        photoNote.setVisibility(pendingMessagePhoto == null ? View.GONE : View.VISIBLE);
        Ui.add(box, photoNote, 10);
        android.widget.Button photo = Ui.button(this, pendingMessagePhoto == null ? "Attach a photo" : "Remove the photo", Ui.OUTLINED, v -> {
            if (pendingMessagePhoto != null) {
                pendingMessagePhoto = null;
                photoNote.setVisibility(View.GONE);
                ((android.widget.Button) v).setText("Attach a photo");
                return;
            }
            pendingMessageText = input.getText().toString();
            sheet.dismiss();
            pickMessagePhoto();
        });
        Ui.add(box, photo, 10);

        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        android.widget.Button cancel = Ui.button(this, "Cancel", Ui.TONAL, v -> {
            pendingMessageText = null;
            pendingMessagePhoto = null;
            sheet.dismiss();
        });
        android.widget.Button send = Ui.button(this, "Send", Ui.FILLED, v -> {
            String text = input.getText().toString().trim();
            if (text.isEmpty() && pendingMessagePhoto == null) {
                toast("Write a message first.");
                return;
            }
            AdminMessages.add(this, text, pendingMessagePhoto);
            pendingMessageText = null;
            pendingMessagePhoto = null;
            sheet.dismiss();
            AgentService.requestSync(); // on its way now, not at the next regular check-in
            toast("Sent to the administrator.");
        });
        LinearLayout.LayoutParams half = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        row.addView(cancel, half);
        LinearLayout.LayoutParams half2 = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        half2.leftMargin = Ui.dp(this, 10);
        row.addView(send, half2);
        Ui.add(box, row, 18);

        // The last few messages, so they can see theirs went.
        org.json.JSONArray sent = AdminMessages.list(this);
        if (sent.length() > 0) {
            Ui.add(box, Ui.body(this, "Sent before", false), 22);
            for (int i = sent.length() - 1, shown = 0; i >= 0 && shown < 3; i--, shown++) {
                org.json.JSONObject m = sent.optJSONObject(i);
                if (m == null) continue;
                String when = android.text.format.DateUtils.getRelativeTimeSpanString(m.optLong("at"), System.currentTimeMillis(),
                        android.text.format.DateUtils.MINUTE_IN_MILLIS).toString();
                String t = m.optString("text", "");
                if (t.isEmpty()) t = "(a photo)";
                else if (!m.isNull("photo")) t += "  · with a photo";
                LinearLayout card = Ui.card(this, box);
                card.addView(Ui.body(this, t, false));
                Ui.add(card, Ui.body(this, when, true), 4);
            }
        }

        sheet.setContentView(scroll);
        android.view.Window w = sheet.getWindow();
        if (w != null) {
            android.graphics.drawable.GradientDrawable bg = new android.graphics.drawable.GradientDrawable();
            bg.setColor(Ui.color(this, R.color.m3_surface_container));
            float r = Ui.dp(this, 26);
            bg.setCornerRadii(new float[]{r, r, r, r, 0, 0, 0, 0});
            w.setBackgroundDrawable(bg);
            w.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            w.setGravity(android.view.Gravity.BOTTOM);
            w.setSoftInputMode(android.view.WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        }
        sheet.show();
    }

    private void pickMessagePhoto() {
        Intent i = new Intent(Intent.ACTION_GET_CONTENT);
        i.setType("image/*");
        try {
            startActivityForResult(i, PICK_MESSAGE_PHOTO);
        } catch (Exception e) {
            toast("No photo picker available on this phone.");
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQUEST_CODE_ENTRY) {
            if (resultCode == RESULT_OK && data != null) {
                String code = data.getStringExtra(CodeEntryActivity.EXTRA_CODE);
                CodeRedeem.redeem(this, pendingCodeType, code == null ? "" : code.trim(), err -> {
                    if (err != null) toast(err); else removeAgent();
                });
            }
            return;
        }
        if (requestCode == REQUEST_APP_PIN) {
            if (resultCode == RESULT_OK && data != null) {
                String err = AppPin.check(this, data.getStringExtra(CodeEntryActivity.EXTRA_CODE));
                if (err != null) {
                    toast(err);
                } else {
                    appLockPassed = true;
                    suppressNextLockReset = true;
                    recreate();
                }
            }
            return;
        }
        if (requestCode == REQUEST_MASTER_BYPASS) {
            if (resultCode == RESULT_OK && data != null) {
                final String code = data.getStringExtra(CodeEntryActivity.EXTRA_CODE);
                new Thread(() -> {
                    final String err = Master.check(this, code);
                    runOnUiThread(() -> {
                        if (err != null) {
                            toast(err);
                        } else {
                            Agent.addEvent(this, "local", "Administrator code used to bypass the app PIN");
                            appLockPassed = true;
                            suppressNextLockReset = true;
                            recreate();
                        }
                    });
                }).start();
            }
            return;
        }
        if (requestCode != PICK_MESSAGE_PHOTO) return;
        if (resultCode != RESULT_OK || data == null || data.getData() == null) { promptMessage(); return; } // picker closed: back to the message
        try (java.io.InputStream in = getContentResolver().openInputStream(data.getData())) {
            if (in == null) throw new Exception("could not open the photo");
            pendingMessagePhoto = AdminMessages.savePhoto(this, in);
        } catch (Exception e) {
            toast("Could not attach the photo: " + (e.getMessage() == null ? e.toString() : e.getMessage()));
        }
        promptMessage(); // back to the message, with the text kept and the photo attached
    }

    // ---------- app lock: fingerprint, face, or the phone's own PIN/pattern/password ----------
    private void showLockScreen() {
        locked = true;
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(android.view.Gravity.CENTER);
        int pad = Ui.dp(this, 24);
        box.setPadding(pad, pad, pad, pad);
        box.addView(Ui.headline(this, "Locked"));
        Ui.add(box, Ui.body(this, "Enter the app PIN to open LockGuard.", true), 8);
        Ui.add(box, Ui.button(this, "Unlock", Ui.FILLED, v -> promptAppPin()), 20);
        Ui.add(box, Ui.button(this, "Forgot it? Use the Administrator code", Ui.OUTLINED, v -> promptMasterBypass()), 8);
        setContentView(box);
        promptAppPin();
    }

    private void promptAppPin() {
        startActivityForResult(new Intent(this, CodeEntryActivity.class)
                .putExtra(CodeEntryActivity.EXTRA_TITLE, "Unlock LockGuard")
                .putExtra(CodeEntryActivity.EXTRA_SUBTITLE, "Enter the app PIN to continue.")
                .putExtra(CodeEntryActivity.EXTRA_BUTTON, "Unlock"), REQUEST_APP_PIN);
    }

    private void promptMasterBypass() {
        startActivityForResult(new Intent(this, CodeEntryActivity.class)
                .putExtra(CodeEntryActivity.EXTRA_TITLE, "Administrator")
                .putExtra(CodeEntryActivity.EXTRA_SUBTITLE, "Enter the master code to continue.")
                .putExtra(CodeEntryActivity.EXTRA_BUTTON, "Unlock"), REQUEST_MASTER_BYPASS);
    }

    /** Are the main ways around LockGuard closed? (The dashboard's Protection card lists every one; here the person sees only the words.) */
    private boolean coreLocksOn() {
        java.util.Set<String> on = Agent.getSet(this, "restrictions");
        for (String r : new String[] {"no_factory_reset", "no_safe_boot", "no_config_vpn", "disallow_config_private_dns", "no_config_date_time"}) if (!on.contains(r)) return false;
        return DnsFilterVpnService.filterRunning && Agent.accessibilityServiceOn(this);
    }

    private void refresh() {
        boolean owner = Agent.isOwner(this);
        boolean previewSkip = !owner && Agent.prefs(this).getBoolean("previewSkip", false);
        boolean pastStep1 = owner || previewSkip;
        boolean enrolled = Agent.enrolled(this);
        boolean standalone = Agent.standalone(this);
        boolean active = enrolled || standalone;
        boolean fresh = false;
        String title;
        String sub;
        long last = Agent.prefs(this).getLong("lastSync", 0);
        String lastText = last == 0 ? "not yet" : DateFormat.getTimeInstance(DateFormat.SHORT).format(new Date(last));
        if (enrolled) {
            fresh = last != 0 && System.currentTimeMillis() - last < 20 * 60 * 1000L;
            // "Protected" only when nobody can get around it: with factory reset, safe mode or another VPN still possible, only the filter is on.
            title = !fresh ? "Not checked in lately" : coreLocksOn() ? "You're protected" : FilterGuard.wanted(this) ? "Filter is on" : "Connected";
            sub = (FilterGuard.wanted(this) ? "Filter on · " : "") + "checked in " + lastText;
        } else if (standalone) {
            fresh = true;
            title = "You're protected";
            sub = "Offline mode (this phone only)";
        } else {
            title = "Not set up yet";
            sub = "Finish the steps below";
        }
        // Restrictions turned off (all of them, or the web filter paused) means this phone is NOT protected right now:
        // say so in red, and say when they come back on by themselves.
        long now = System.currentTimeMillis();
        long allOffUntil = active ? Agent.prefs(this).getLong("restrictionsOffUntil", 0) : 0;
        long filterOffUntil = active ? Agent.prefs(this).getLong("pauseUntil", 0) : 0;
        boolean off = allOffUntil > now || filterOffUntil > now;
        if (off) {
            boolean all = allOffUntil > now;
            long until = all ? allOffUntil : filterOffUntil;
            title = "You're not protected";
            sub = (all ? "All restrictions are off" : "The web filter is paused")
                    + "\nThey turn back on by themselves at " + whenText(until);
            refreshHandler.removeCallbacks(offEnds);
            refreshHandler.postDelayed(offEnds, Math.min(until - now + 1500, 6 * 3600 * 1000L));
        }
        sub += "\nBuild " + Updater.currentBuild(this) + (owner ? "" : previewSkip ? " · preview only, nothing is enforced" : " · not device owner yet");
        status.setText(title);
        updateText.setText(sub);
        boolean good = active && fresh && pastStep1 && !off;
        Theme look = Theme.get(this);
        statusIcon.setColorFilter(off ? look.error : good ? look.good : look.warn);
        status.setTextColor(off ? look.error : look.text);
        android.graphics.drawable.GradientDrawable ib = new android.graphics.drawable.GradientDrawable();
        ib.setColor(off ? look.dangerContainer : good ? look.goodContainer : look.warnContainer);
        ib.setCornerRadius(Ui.dp(this, 26));
        statusIconBox.setBackground(ib);
        fillQuick(enrolled);        refreshButton.setVisibility(enrolled ? View.VISIBLE : View.GONE);
        logoHolder.removeAllViews();
        android.widget.ImageView logo = Ui.logoView(this);
        if (logo != null) Ui.add(logoHolder, logo, 8);

        ownerBox.setVisibility(pastStep1 ? View.GONE : View.VISIBLE);
        modeBox.setVisibility(!active && pastStep1 && !showEnroll ? View.VISIBLE : View.GONE);
        enrollBox.setVisibility(!enrolled && showEnroll ? View.VISIBLE : View.GONE);
        actionsBox.setVisibility(active ? View.VISIBLE : View.GONE);
        switchBox.setVisibility(standalone && !showEnroll ? View.VISIBLE : View.GONE);
        if (navShown == null || navShown != active) {
            navShown = active;
            if (homeRoot.getParent() != null) ((ViewGroup) homeRoot.getParent()).removeView(homeRoot);
            if (active) Ui.setScreen(this, homeRoot, Ui.NAV_HOME);
            else {
                ScrollView scroll = new ScrollView(this);
                scroll.addView(homeRoot);
                setContentView(scroll);
            }
        }
    }

    /** The Quick cards on Home: what the person holding the phone uses most, each opening the Ask screen at that action. */
    private void fillQuick(boolean online) {
        quickGrid.removeAllViews();
        if (online && UserActivity.menuOn(this, "site")) Ui.addCard(quickGrid, Ui.actionCard(this, "Ask for a site", null, R.drawable.ic_browser_tile, true, v -> openAsk("site")));
        if (online && UserActivity.menuOn(this, "app")) Ui.addCard(quickGrid, Ui.actionCard(this, "Ask for an app", null, R.drawable.ic_apps_tile, true, v -> openAsk("app")));
        if (UnlockCode.isSet(this) || UnlockCode.siteCodesPossible(this)) Ui.addCard(quickGrid, Ui.actionCard(this, "I have a code", null, R.drawable.ic_lock_tile, false, v -> openAsk("code")));
        Ui.addCard(quickGrid, Ui.actionCard(this, "Apps and updates", null, R.drawable.ic_bag_tile, false,
                v -> startActivity(new Intent(this, UserActivity.class).putExtra(UserActivity.EXTRA_TAB, "apps"))));
        if (quickGrid.getChildCount() % 2 == 1) Ui.addCard(quickGrid, Ui.actionCard(this, "Administrator", null, R.drawable.ic_shield, false,
                v -> startActivity(new Intent(this, AdminCodeActivity.class))));
    }

    private void openAsk(String what) {
        startActivity(new Intent(this, UserActivity.class).putExtra(UserActivity.EXTRA_DO, what));
    }
    // ---------- offline mode setup ----------
    private void startStandaloneSetup() {
        if (!Agent.isOwner(this) && !Agent.prefs(this).getBoolean("previewSkip", false)) {
            toast("First make this app the device owner (step 1).");
            return;
        }
        final EditText one = Ui.field(this, "Master code (6 or more characters)");
        final EditText two = Ui.field(this, "Repeat it");
        one.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        two.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(Ui.dp(this, 20), Ui.dp(this, 8), Ui.dp(this, 20), 0);
        Ui.add(box, one, 8);
        Ui.add(box, two, 8);
        Ui.alertDialog(this)
                .setTitle("Choose a master code")
                .setMessage("This code opens every setting and every code prompt on this phone, even with no internet. "
                        + "There is no dashboard to reset it, so write it down. If you lose it while reset protection is on, wiping the phone will not get you out either.")
                .setView(box)
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Save", (d, w) -> {
                    final String a = one.getText().toString();
                    if (a.length() < 6 || !a.equals(two.getText().toString())) {
                        toast("Use at least 6 characters, typed the same twice.");
                        return;
                    }
                    new Thread(() -> {
                        String error = null;
                        try {
                            Master.setLocal(this, a);
                            LocalConfig.save(this, LocalConfig.load(this));
                            Agent.prefs(this).edit().putBoolean("standalone", true).apply();
                            Agent.startServiceIfEnrolled(this);
                        } catch (Exception e) {
                            error = e.getMessage();
                        }
                        final String err = error;
                        runOnUiThread(() -> {
                            refresh();
                            if (err != null) toast("Could not set up: " + err);
                            else askFrp();
                        });
                    }).start();
                })
                .show();
    }

    /** Step 3 of offline setup: the Google account that may set the phone up again after a reset. */
    private void askFrp() {
        final EditText id = Ui.field(this, "Google account ID (about 21 digits)");
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(Ui.dp(this, 20), Ui.dp(this, 8), Ui.dp(this, 20), 0);
        Ui.add(box, id, 8);
        Ui.alertDialog(this)
                .setTitle("Factory Reset Protection")
                .setMessage("After a factory reset from recovery mode, setup will demand this Google account, so the phone is useless to anyone else. "
                        + "No account has to be signed in on the phone (Android 11 or newer; keep the bootloader locked).\n\n"
                        + "To get the ID: open the Google People API page, tap \"Try it\", set resourceName to people/me and personFields to metadata, "
                        + "tap Execute, sign in with the account YOU control, and copy the long number next to \"id\".\n\n"
                        + "You can also do this later in Phone settings.")
                .setView(box)
                .setNegativeButton("Skip for now", (d, w) -> openLocalSettings())
                .setNeutralButton("Open People API page", (d, w) -> {
                    reshowFrp = true;
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://developers.google.com/people/api/rest/v1/people/get")));
                    } catch (Exception e) {
                        reshowFrp = false;
                        toast("No browser available. Open developers.google.com/people/api/rest/v1/people/get on another device.");
                        askFrp();
                    }
                })
                .setPositiveButton("Save", (d, w) -> {
                    String text = id.getText().toString().trim();
                    org.json.JSONArray entered = new org.json.JSONArray();
                    for (String part : text.split("[ ,\\n]+")) if (!part.isEmpty()) entered.put(part);
                    java.util.List<String> clean = LocalPolicy.normalizeAccounts(entered);
                    if (entered.length() > 0 && clean.size() != entered.length()) {
                        toast("That is not a Google account ID. It is a number of about 21 digits, not an email address.");
                        askFrp();
                        return;
                    }
                    try {
                        JSONObject cfg = LocalConfig.load(this);
                        cfg.put("frpAccounts", new org.json.JSONArray(clean));
                        LocalConfig.save(this, cfg);
                    } catch (Exception ignored) {
                    }
                    new Thread(() -> {
                        try {
                            LocalConfig.refresh(this);
                        } catch (Exception ignored) {
                        }
                    }).start();
                    openLocalSettings();
                })
                .show();
    }

    private void openLocalSettings() {
        Agent.prefs(this).edit().putLong("adminUntil", System.currentTimeMillis() + 10 * 60 * 1000).apply();
        startActivity(new Intent(this, LocalSettingsActivity.class));
    }

    // A fresh install/update check on literally every onResume would hit GitHub or the dashboard
    // far more than needed -- once every 10 minutes in the foreground is still effectively
    // "automatic" from the person's point of view, without hammering the update endpoint.
    private static final long AUTO_UPDATE_CHECK_MS = 10 * 60 * 1000;

    /** Checks for a newer build and installs it immediately if one exists -- a single step, not two. */
    private void checkUpdate(final boolean manual) {
        if (!manual && System.currentTimeMillis() - Agent.prefs(this).getLong("lastForegroundUpdateCheck", 0) < AUTO_UPDATE_CHECK_MS) {
            return;
        }
        Agent.prefs(this).edit().putLong("lastForegroundUpdateCheck", System.currentTimeMillis()).apply();
        if (manual) {
            toast("Checking for an update...");
            updateButton.setEnabled(false);
        }
        new Thread(() -> {
            String msg;
            try {
                msg = Updater.update(this, false);
            } catch (Exception e) {
                msg = Updater.tryLater("couldn't check for an update", e);
            }
            final String text = msg;
            runOnUiThread(() -> {
                // Keep the check-in line; add the update news under it only when there is some (not "already up to date").
                if (text != null && !text.contains("up to date") && !updateText.getText().toString().contains(text)) updateText.append("\n" + text);
                if (manual) {
                    toast(text);
                    updateButton.setEnabled(true);
                }
            });
        }).start();
    }

    private static volatile boolean selfUpdating;

    /**
     * The Update button: a screen that says which build is here and which is new, how big it is, and shows the download
     * as it goes (percent and MB), then "Installing". LockGuard closes and reopens by itself when Android installs it.
     */
    private void showUpdateScreen() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        final TextView line = Ui.body(this, "Looking for a new version…", false);
        box.addView(line);
        final android.widget.ProgressBar bar = new android.widget.ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        bar.setIndeterminate(true);
        bar.setMax(1000);
        bar.setProgressTintList(android.content.res.ColorStateList.valueOf(Ui.th(this).accent));
        bar.setIndeterminateTintList(android.content.res.ColorStateList.valueOf(Ui.th(this).accent));
        Ui.add(box, bar, 14);
        final TextView sub = Ui.body(this, "", true);
        sub.setTextSize(13);
        Ui.add(box, sub, 6);
        final Sheet sheet = Ui.alertDialog(this)
                .setIcon(R.drawable.ic_update_tile)
                .setTitle("Update LockGuard")
                .setView(box)
                .setPositiveButton("Close", null)
                .create();
        sheet.show();
        if (selfUpdating) {
            line.setText("An update is already downloading. It installs by itself when it's done.");
            return;
        }
        selfUpdating = true;
        final int mine = Updater.currentBuild(this);
        new Thread(() -> {
            String done;
            boolean ok = false;
            try {
                org.json.JSONObject latest = Updater.latest(this);
                int theirs = latest == null ? 0 : latest.optInt("versionCode");
                if (theirs <= mine) {
                    done = "You have the newest version (build " + mine + ").";
                    ok = true;
                } else {
                    runOnUiThread(() -> line.setText("Build " + mine + " → build " + theirs + ". Downloading…"));
                    Updater.update(this, false, (got, total) -> runOnUiThread(() -> {
                        if (total > 0) {
                            bar.setIndeterminate(false);
                            bar.setProgress((int) (got * 1000 / total));
                            sub.setText(Math.round(got * 100.0 / total) + "%  ·  " + mb(got) + " of " + mb(total) + " MB");
                        } else {
                            sub.setText(mb(got) + " MB");
                        }
                    }));
                    done = "Installing build " + theirs + "… LockGuard closes and opens again by itself in a few seconds.";
                    ok = true;
                }
            } catch (Exception e) {
                done = "The update didn't download: " + PlayUpdates.message(e) + ". Check the internet and try again.";
            }
            final String text = done;
            final boolean fine = ok;
            selfUpdating = false;
            runOnUiThread(() -> {
                line.setText(text);
                bar.setIndeterminate(false);
                bar.setProgress(fine ? 1000 : 0);
                if (!fine) line.setTextColor(Ui.th(this).error);
            });
        }).start();
    }

    private static String mb(long bytes) {
        return String.format(java.util.Locale.US, "%.1f", bytes / 1048576.0);
    }
    private void toast(String s) {
        Say.it(this, s, true);
    }

    // ---------- enrollment ----------
    private void enroll() {
        final String server = serverField.getText().toString().trim().replaceAll("/+$", "");
        final String code = codeField.getText().toString().trim();
        if (server.isEmpty() || code.isEmpty()) {
            status.setText("Enter the dashboard address and the enrollment code.");
            return;
        }
        enrollButton.setEnabled(false);
        status.setText("Enrolling...");
        new Thread(() -> {
            String error = null;
            try {
                Agent.enrollWith(this, server, code);
                showEnroll = false;
                Agent.startServiceIfEnrolled(this);
            } catch (Exception e) {
                error = e.getMessage();
            }
            final String err = error;
            runOnUiThread(() -> {
                enrollButton.setEnabled(true);
                refresh();
                if (err != null) status.setText("Enrollment failed: " + err);
            });
        }).start();
    }

    // ---------- code-protected actions ----------
    private void promptCode(final String type) {
        pendingCodeType = type;
        startActivityForResult(new Intent(this, CodeEntryActivity.class)
                .putExtra(CodeEntryActivity.EXTRA_TITLE, "Enter Code")
                .putExtra(CodeEntryActivity.EXTRA_SUBTITLE, "Ask the administrator for a code to remove this.")
                .putExtra(CodeEntryActivity.EXTRA_BUTTON, "Submit"), REQUEST_CODE_ENTRY);
    }


    private void removeAgent() {
        PolicyApplier.release(this);
        stopService(new Intent(this, AgentService.class));
        refresh();
        toast("Management removed. Confirm the uninstall on the next screen.");
        try {
            startActivity(new Intent(Intent.ACTION_DELETE, Uri.parse("package:" + getPackageName())));
        } catch (Exception e) {
            toast("You can now uninstall LockGuard from Settings.");
        }
    }
}
