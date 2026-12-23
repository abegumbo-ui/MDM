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
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

/**
 * Status and enrollment screen. Actions are locked behind codes the administrator controls: one-time
 * codes made in the dashboard (install an APK, remove the agent) or the offline master code.
 */
public class MainActivity extends Screen {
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

    private boolean showEnroll;
    private boolean reshowFrp;
    private EditText serverField;
    private EditText codeField;
    private android.widget.Button enrollButton;
    /** Why connecting to the dashboard did not work, under its button. */
    private TextView enrollNote;
    /** Home: "a new LockGuard is ready", and apps being installed right now (looked at every 2 seconds while Home is open). */
    private Ui.Col newsBox, updatingBox;
    private final Runnable refreshUpdating = new Runnable() {
        @Override
        public void run() {
            if (updatingBox != null) UpdateWatch.fill(MainActivity.this, updatingBox);
            refreshHandler.postDelayed(this, 2000);
        }
    };
    private final android.os.Handler refreshHandler = new android.os.Handler(android.os.Looper.getMainLooper());
    /** Redraws Home the moment restrictions turned off for a while come back on. */
    private final Runnable offEnds = this::refresh;

    /** "9:30 PM" today, or "Tue 9:30 PM" on another day. */
    private String whenText(long at) {
        String time = Ui.time(this, at);
        if (android.text.format.DateUtils.isToday(at)) return time;
        return new java.text.SimpleDateFormat("EEE", java.util.Locale.getDefault()).format(new java.util.Date(at)) + " " + time;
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
        String server = getIntent().getStringExtra("server");
        String code = getIntent().getStringExtra("code");
        if (server != null && code != null && !Agent.enrolled(this)) {
            showEnroll = true;
            refresh();
            if (serverField != null) {
                serverField.setText(server);
                codeField.setText(code);
                enroll();
            }
        }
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
        refreshHandler.removeCallbacks(refreshUpdating);
        refreshHandler.removeCallbacks(offEnds);
        refresh();
        explainNotification();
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
     * "Message your parent": quick picks, a real text box, an optional photo, and the last messages sent. With a dashboard the words go there at
     * once (they used to be kept on the phone only, while this said they were sent); they are also kept on the phone, with the photo.
     */
    private void promptMessage() {
        final boolean online = Agent.enrolled(this);
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        final EditText input = Ui.field(this, "Write your message");
        input.setSingleLine(false);
        input.setMinLines(3);
        input.setMaxLines(8);
        input.setGravity(android.view.Gravity.TOP | android.view.Gravity.START);
        input.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_FLAG_MULTI_LINE
                | android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        input.setFilters(new android.text.InputFilter[]{new android.text.InputFilter.LengthFilter(500)});
        if (pendingMessageText != null) input.setText(pendingMessageText);
        Ui.add(box, input, 0);

        // Quick picks: one tap writes the message.
        java.util.List<View> chips = new java.util.ArrayList<>();
        for (String q : new String[]{"Please call me", "I'm OK", "Can I have more time?", "I'm on my way"}) chips.add(Ui.chip(this, q, false, v -> {
            input.setText(q);
            input.setSelection(q.length());
        }));
        Ui.add(box, Ui.wrapRow(this, chips), 12);

        final TextView photoNote = Ui.note(this, "A photo is attached. It stays on this phone: your parent sees it here, under Parent.");
        photoNote.setVisibility(pendingMessagePhoto == null ? View.GONE : View.VISIBLE);
        final Sheet[] sheet = new Sheet[1];
        TextView photo = Ui.small(this, pendingMessagePhoto == null ? "Add a photo" : "Remove the photo", false, v -> {
            if (pendingMessagePhoto != null) {
                pendingMessagePhoto = null;
                photoNote.setVisibility(View.GONE);
                ((TextView) v).setText("Add a photo");
                return;
            }
            pendingMessageText = input.getText().toString();
            sheet[0].dismiss();
            pickMessagePhoto();
        });
        LinearLayout.LayoutParams pl = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        pl.topMargin = Ui.dp(this, 14);
        box.addView(photo, pl);
        Ui.add(box, photoNote, 8);

        // The last few messages, so they can see theirs went.
        org.json.JSONArray sent = AdminMessages.list(this);
        for (int i = sent.length() - 1, shown = 0; i >= 0 && shown < 3; i--) {
            org.json.JSONObject m = sent.optJSONObject(i);
            if (m == null) continue;
            if (shown++ == 0) Ui.add(box, Ui.sectionLabel(this, "Before"), 22);
            String s = m.optString("text", "");
            if (s.isEmpty()) s = "A photo";
            else if (!m.isNull("photo")) s += " (with a photo)";
            LinearLayout w = Ui.words(this, s, AskLog.when(m.optLong("at")));
            Ui.add(box, w, 12);
        }

        sheet[0] = Ui.alertDialog(this)
                .setTitle(online ? "Message your parent" : "Write a note")
                .setMessage(online ? "It goes to their dashboard right away." : "It stays on this phone, for whoever has the parent code.")
                .setView(box)
                .setAutoDismiss(false)
                .setNegativeButton("Cancel", (d, w) -> {
                    pendingMessageText = null;
                    pendingMessagePhoto = null;
                    d.dismiss();
                })
                .setPositiveButton(online ? "Send" : "Save", (d, w) -> {
                    String text = input.getText().toString().trim();
                    if (text.isEmpty() && pendingMessagePhoto == null) {
                        toast("Write a message first.");
                        return;
                    }
                    AdminMessages.add(this, text, pendingMessagePhoto);
                    if (online && !text.isEmpty()) Agent.addMessage(this, text);
                    pendingMessageText = null;
                    pendingMessagePhoto = null;
                    d.dismiss();
                    AgentService.requestSync(); // on its way now, not at the next regular check-in
                    toast(online ? "Sent to your parent." : "Saved.");
                })
                .show();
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
        Stage s = Stage.plain(this).icon(R.drawable.ic_lock_tile);
        s.title("LockGuard is locked");
        s.text("Enter the app PIN to open it.");
        s.main("Unlock", v -> promptAppPin());
        s.quiet("Use the parent code", v -> promptMasterBypass());
        s.show();
        promptAppPin();
    }

    private void promptAppPin() {
        startActivityForResult(new Intent(this, CodeEntryActivity.class)
                .putExtra(CodeEntryActivity.EXTRA_TITLE, "App PIN")
                .putExtra(CodeEntryActivity.EXTRA_SUBTITLE, "Opens LockGuard on this phone")
                .putExtra(CodeEntryActivity.EXTRA_BUTTON, "Unlock"), REQUEST_APP_PIN);
    }

    private void promptMasterBypass() {
        startActivityForResult(new Intent(this, CodeEntryActivity.class)
                .putExtra(CodeEntryActivity.EXTRA_TITLE, "Parent code")
                .putExtra(CodeEntryActivity.EXTRA_SUBTITLE, "Opens LockGuard without the app PIN")
                .putExtra(CodeEntryActivity.EXTRA_BUTTON, "Unlock"), REQUEST_MASTER_BYPASS);
    }

    /** Are the main ways around LockGuard closed? (The dashboard's Protection card lists every one; here the person sees only the words.) */
    private boolean coreLocksOn() {
        java.util.Set<String> on = Agent.getSet(this, "restrictions");
        for (String r : new String[] {"no_factory_reset", "no_safe_boot", "no_config_vpn", "disallow_config_private_dns", "no_config_date_time"}) if (!on.contains(r)) return false;
        return DnsFilterVpnService.filterRunning && Agent.accessibilityServiceOn(this);
    }

    /** Draws this screen as things are now: the phone's day once it is set up, the steps to set it up before that. */
    private void refresh() {
        if (locked) return;
        boolean owner = Agent.isOwner(this);
        boolean pastStep1 = owner || Agent.prefs(this).getBoolean("previewSkip", false);
        boolean enrolled = Agent.enrolled(this), standalone = Agent.standalone(this);
        if (enrolled) showEnroll = false;
        if ((enrolled || standalone) && !showEnroll) home(owner, pastStep1, enrolled);
        else setup(pastStep1, standalone);
    }

    private void home(boolean owner, boolean pastStep1, boolean enrolled) {
        long now = System.currentTimeMillis(), last = Agent.prefs(this).getLong("lastSync", 0);
        // Restrictions turned off (all of them, or the web filter paused) means this phone is NOT protected right now: Home turns red and says when
        // they come back on by themselves.
        long allOffUntil = Agent.prefs(this).getLong("restrictionsOffUntil", 0), filterOffUntil = Agent.prefs(this).getLong("pauseUntil", 0);
        DayView.Status st = new DayView.Status();
        st.online = enrolled;
        st.off = allOffUntil > now || filterOffUntil > now;
        st.stale = enrolled && (last == 0 || now - last >= 20 * 60 * 1000L);
        st.good = !st.off && !st.stale && pastStep1;
        st.checked = !enrolled ? null : last == 0 ? "never" : whenText(last);
        // "Protected" only when nobody can get around it: with factory reset, safe mode or another VPN still possible, only the filter is on.
        st.title = st.off ? "Not protected" : st.stale ? "Not checked in lately" : !enrolled || coreLocksOn() ? "You're protected"
                : FilterGuard.wanted(this) ? "Filter is on" : "Connected";
        if (st.off) {
            boolean all = allOffUntil > now;
            long until = all ? allOffUntil : filterOffUntil;
            st.offWhat = all ? "All restrictions are off" : "The web filter is paused";
            st.offUntil = "Back on by itself at " + whenText(until) + ".";
            refreshHandler.removeCallbacks(offEnds);
            refreshHandler.postDelayed(offEnds, Math.min(until - now + 1500, 6 * 3600 * 1000L));
        }

        Page page = new Page(this);
        DayView.hero(this, page, st, v -> moreMenu());
        if (!st.off) {
            page.put(statusRow(st), 0);
            page.put(Ui.rule(this), 0);
        }
        android.widget.ImageView logo = Ui.logoView(this);
        if (logo != null) page.put(logo, 16);
        newsBox = new Ui.Col(this);
        page.put(newsBox, 0);
        news();
        SelfUpdate.onChange(this::news);
        updatingBox = new Ui.Col(this);
        page.put(updatingBox, 0);
        UpdateWatch.fill(this, updatingBox);
        for (String part : Theme.get(this).look.home) { // the parts of Home, in the order chosen on the Customize page
            if ("most".equals(part)) DayView.mostUsed(this, page, 3);
            else if ("next".equals(part)) DayView.comingUp(this, page);
            else if ("ask".equals(part)) DayView.ask(this, page, enrolled);
            else if ("asked".equals(part)) DayView.requests(this, page, this::refresh);
        }
        if (!enrolled) {
            page.put(Ui.section(this, "Without a dashboard"), 18);
            page.put(Ui.note(this, "Everything on this phone is set here, with the parent code."), 2);
            java.util.List<View> tiles = new java.util.ArrayList<>();
            tiles.add(Ui.tile(this, "Write a note", R.drawable.ic_message_tile, null, v -> promptMessage()));
            tiles.add(Ui.tile(this, "Add a dashboard", R.drawable.ic_device_tile, null, v -> {
                showEnroll = true;
                refresh();
            }));
            page.put(Ui.tiles(this, tiles), 12);
        }
        if (!owner) page.put(Ui.note(this, "A preview: LockGuard does not manage this phone, so nothing is really blocked."), 24);
        page.nav(Ui.NAV_HOME).show();
    }

    /** One line under the block of color: is the phone protected, and when did it last hear from the dashboard. */
    private View statusRow(DayView.Status st) {
        Theme t = Theme.get(this);
        android.widget.ImageView sign = Ui.lead(this, st.good ? R.drawable.ic_check : R.drawable.ic_warn, "");
        sign.setColorFilter(st.good ? t.good : t.warn);
        View end = st.stale ? Ui.small(this, "Check in", true, v -> checkIn()) : Ui.end(this, st.checked == null ? "On this phone only" : "Checked " + st.checked);
        Ui.Row r = Ui.item(this, sign, st.title, st.stale ? "Last at " + st.checked : null, end, v -> aboutPhone());
        r.setMinimumHeight(Ui.dp(this, 54));
        return r;
    }

    /** "LockGuard 1550 is ready", when there is a newer one. */
    private void news() {
        if (newsBox == null) return;
        newsBox.removeAllViews();
        if (!SelfUpdate.ready()) return;
        Ui.put(newsBox, Ui.item(this, SelfUpdate.icon(this), "LockGuard " + SelfUpdate.newest(), "A new version is ready",
                Ui.small(this, "Update", true, v -> openUpdates()), v -> openUpdates()), 6);
    }

    /** Before the phone is set up: one step at a time. */
    private void setup(boolean pastStep1, boolean standalone) {
        String typedServer = serverField == null ? null : serverField.getText().toString(), typedCode = codeField == null ? null : codeField.getText().toString();
        serverField = codeField = null;
        newsBox = updatingBox = null;
        Page page = new Page(this);
        if (showEnroll) page.back();
        page.title(showEnroll ? "Connect to the dashboard" : "Set up LockGuard");
        if (!pastStep1) {
            page.put(Ui.section(this, "Let LockGuard manage this phone"), 6);
            page.put(Ui.note(this, "Connect the phone to a computer with USB debugging on and no accounts on the phone, then run this on the computer:"), 2);
            TextView command = Ui.text(this, "adb shell dpm set-device-owner com.familymdm.agent/.AdminReceiver", 14, false, Theme.get(this).text);
            command.setTextIsSelectable(true);
            command.setTypeface(android.graphics.Typeface.MONOSPACE);
            command.setLineSpacing(0f, 1.2f);
            int p = Ui.dp(this, 16);
            command.setPadding(p, p, p, p);
            command.setBackground(Ui.shape(Theme.get(this).surface, Ui.dp(this, Theme.get(this).buttonRadius), 0, 0));
            page.put(command, 14);
            page.put(Ui.note(this, "It should print \"Success\". This page goes on by itself."), 12);
            page.put(Ui.button(this, "Only look around", Ui.OUTLINED, v -> Ui.alertDialog(this)
                    .setTitle("Look around without setting up?")
                    .setMessage("Only for trying out the screens. LockGuard does not manage the phone then, so nothing is really hidden, locked or blocked, whatever the switches say.")
                    .setNegativeButton("Cancel", null)
                    .setPositiveButton("Look around", (d, w) -> {
                        Agent.prefs(this).edit().putBoolean("previewSkip", true).apply();
                        refresh();
                    })
                    .show()), 20);
        } else if (!showEnroll) {
            page.put(Ui.section(this, "Where do you want to control it from?"), 6);
            page.put(Ui.note(this, "A dashboard is a website you open on your own phone or computer. Without one, everything is set on this phone."), 2);
            page.put(Ui.button(this, "From a dashboard", Ui.FILLED, v -> {
                showEnroll = true;
                refresh();
            }), 18);
            page.put(Ui.button(this, "On this phone only", Ui.TONAL, v -> startStandaloneSetup()), 10);
        } else {
            page.put(Ui.note(this, "Make a code on the dashboard with \"Add a phone\" and type it here."), 0);
            serverField = Ui.field(this, "Dashboard address (https://...)");
            serverField.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
            String defaultServer = getString(R.string.default_server);
            serverField.setText(typedServer != null ? typedServer : defaultServer);
            boolean hideServer = !defaultServer.isEmpty() && (typedServer == null || typedServer.equals(defaultServer));
            serverField.setVisibility(hideServer ? View.GONE : View.VISIBLE);
            page.put(serverField, 16);
            codeField = Ui.field(this, "Code");
            if (typedCode != null) codeField.setText(typedCode);
            page.put(codeField, 10);
            enrollButton = Ui.button(this, "Connect", Ui.FILLED, v -> enroll());
            page.put(enrollButton, 16);
            enrollNote = Ui.note(this, "");
            page.put(enrollNote, 12);
            if (hideServer) page.put(Ui.button(this, "Use a different dashboard", Ui.OUTLINED, v -> {
                serverField.setVisibility(View.VISIBLE);
                v.setVisibility(View.GONE);
            }), 10);
        }
        page.show();
    }

    @Override
    public void onBackPressed() {
        if (showEnroll && !Agent.enrolled(this)) {
            showEnroll = false;
            refresh();
            return;
        }
        super.onBackPressed();
    }

    private void checkIn() {
        AgentService.requestSync();
        toast("Checking in with the dashboard…");
        refreshHandler.postDelayed(this::refresh, 2500);
    }

    /** The three dots: everything that is not about today. */
    private void moreMenu() {
        final java.util.List<String> labels = new java.util.ArrayList<>();
        final java.util.List<Integer> icons = new java.util.ArrayList<>();
        final java.util.List<Runnable> acts = new java.util.ArrayList<>();
        boolean online = Agent.enrolled(this);
        labels.add(online ? "Message your parent" : "Write a note");
        icons.add(R.drawable.ic_message_tile);
        acts.add(this::promptMessage);
        labels.add("Updates");
        icons.add(R.drawable.ic_update_tile);
        acts.add(this::openUpdates);
        labels.add("Customize");
        icons.add(R.drawable.ic_palette_tile);
        acts.add(() -> Page.open(this, new Intent(this, LookActivity.class)));
        if (online) {
            labels.add("Check in now");
            icons.add(R.drawable.ic_refresh);
            acts.add(this::checkIn);
        }
        if (FilterGuard.wanted(this)) {
            labels.add("Fix my internet");
            icons.add(R.drawable.ic_wifi_tile);
            acts.add(() -> {
                FilterGuard.restart(this);
                toast("Restarting the filter. Try again in a few seconds.");
            });
        }
        labels.add("About this phone");
        icons.add(R.drawable.ic_info);
        acts.add(this::aboutPhone);
        labels.add("Remove LockGuard");
        icons.add(R.drawable.ic_trash);
        acts.add(() -> promptCode("uninstall"));
        Ui.alertDialog(this).setItems(labels.toArray(new String[0]), (d, which) -> acts.get(which).run()).setItemIcons(icons).show();
    }

    private void aboutPhone() {
        long now = System.currentTimeMillis(), last = Agent.prefs(this).getLong("lastSync", 0);
        boolean online = Agent.enrolled(this);
        long all = Agent.prefs(this).getLong("restrictionsOffUntil", 0), paused = Math.max(all, Agent.prefs(this).getLong("pauseUntil", 0));
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        fact(box, "Web filter", paused > now ? "Off until " + whenText(paused) : FilterGuard.wanted(this) ? "On" : "Not used");
        fact(box, "Ways around LockGuard", all > now ? "Open until " + whenText(all) : coreLocksOn() ? "Closed" : "Some are open");
        if (online) fact(box, "Last check-in", last == 0 ? "Not yet" : whenText(last));
        fact(box, "Controlled from", online ? "The dashboard" : "This phone");
        fact(box, "Version", String.valueOf(Updater.currentBuild(this)));
        Sheet.Builder b = Ui.alertDialog(this).setTitle("About this phone").setView(box).setPositiveButton("OK", null);
        if (online) b.setNegativeButton("Check in now", (d, w) -> checkIn());
        b.show();
    }

    private void fact(LinearLayout box, String what, String answer) {
        LinearLayout r = new LinearLayout(this);
        r.setGravity(android.view.Gravity.CENTER_VERTICAL);
        r.setMinimumHeight(Ui.dp(this, 44));
        r.addView(Ui.text(this, what, 16, false, Theme.get(this).text), new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        TextView a = Ui.end(this, answer);
        a.setPadding(Ui.dp(this, 12), 0, 0, 0);
        r.addView(a);
        Ui.add(box, r, 0);
    }

    private void openUpdates() {
        Page.open(this, new Intent(this, UpdatesActivity.class));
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
        SelfUpdate.check(this, manual); // only looks; installing is the person's choice on the Updates page (or automatic updates, when they are on)
    }

    private void toast(String s) {
        Say.it(this, s, true);
    }

    // ---------- enrollment ----------
    private void enroll() {
        final String server = serverField.getText().toString().trim().replaceAll("/+$", "");
        final String code = codeField.getText().toString().trim();
        if (server.isEmpty() || code.isEmpty()) {
            enrollNote.setText("Type the dashboard's address and the code.");
            return;
        }
        enrollButton.setEnabled(false);
        enrollButton.setText("Connecting…");
        enrollNote.setText("");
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
                enrollButton.setText("Connect");
                if (err == null) {
                    refresh();
                    return;
                }
                enrollNote.setTextColor(Theme.get(this).error);
                enrollNote.setText("That didn't work: " + err);
            });
        }).start();
    }

    // ---------- code-protected actions ----------
    private void promptCode(final String type) {
        pendingCodeType = type;
        startActivityForResult(new Intent(this, CodeEntryActivity.class)
                .putExtra(CodeEntryActivity.EXTRA_TITLE, "Remove LockGuard")
                .putExtra(CodeEntryActivity.EXTRA_SUBTITLE, "Your parent can make a code for this on their dashboard")
                .putExtra(CodeEntryActivity.EXTRA_BUTTON, "Remove"), REQUEST_CODE_ENTRY);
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
