package com.familymdm.agent;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.InputStream;

/**
 * Everything the dashboard can do, on the phone itself, unlocked by the master code. Works offline.
 * MainActivity only opens this after the master code checked out; the unlock lasts 10 minutes.
 */
public class AdminActivity extends Screen {
    private static final int PICK_APK = 1;
    private static final int CONFIRM_CREDENTIAL = 2;
    private static final int REQUEST_ADD_ADMIN = 3;
    private android.content.ComponentName pendingTransferTarget;

    private LinearLayout root;
    private TextView status;
    // Apps section: whether the "Show / Hide Apps" picker is expanded below its row.
    private boolean showingAppsPicker;
    // Home screen mode section: whether the "Allowed Apps" picker is expanded below its row.
    private boolean showingKioskAllowedPicker;
    // Settings menu section: null = pick "Icon setup" or "Categories"; otherwise which one is open.
    private String settingsMenuSub;
    // Block Whole Network section: non-null = which blocked package's own per-app allow list is
    // open for editing (reached by tapping that package's row); null = the plain blocked-apps list.
    private String networkAllowlistPkg;
    // Shared by both apps pickers above (never shown at once, since only one section renders at a
    // time) -- the apps list and search text backing whichever picker is currently expanded, and
    // whether it was opened from the Home screen mode section (where Block offers to Hard Block
    // too) or the regular Apps section (where Block is just the one plain action).
    private JSONArray appsPickerPackages;
    private String appsPickerQuery = "";
    private boolean appsPickerKioskContext;
    // Updates section: results of the last "Check for updates" tap (null = not checked yet this visit).
    private java.util.List<PlayUpdates.UpdateInfo> updatesList;
    private String updatesError;
    private boolean updatesChecking;
    // System Apps section: apps with no launcher icon of their own -- not kept in sync
    // automatically, same as the dashboard's own equivalent scan; null = not scanned this visit.
    private JSONArray systemAppsCache;
    private String systemAppsQuery = "";
    private boolean systemAppsLoading;

    // The Administrator screen has 5 groups (same ones as the dashboard's device page), each with a
    // few tabs. `group` is the open group, `subOf` remembers which tab each group was last on.
    private static final String[] GROUPS = {"overview", "rules", "apps", "internet", "security", "device"};
    private static final String[] GROUP_LABELS = {"Overview", "Rules", "Apps", "Internet", "Security", "Device"};
    private static final String[][] SUBS = {
            {"status", "messages"},
            PhoneRules.SUBS,
            {"regular", "kiosk", "blocked", "system", "browser"},
            {"wifi", "filter", "cutoff", "traffic"},
            {"lock", "applock", "restrictions", "access"},
            {"menu", "updates", "controls"}};
    private static final String[][] SUB_LABELS = {
            {"Status", "Messages"},
            PhoneRules.SUB_LABELS,
            {"Apps", "Home screen", "Blocked", "System apps", "Add-ons"},
            {"Wi-Fi", "Website filter", "Network cutoff", "Traffic log"},
            {"Screen lock", "App lock", "Restrictions", "App access"},
            {"Settings menu", "Updates", "Controls"}};
    private String group = "overview";
    private final java.util.Map<String, String> subOf = new java.util.HashMap<>();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (Agent.phoneAdminLocked(this) || System.currentTimeMillis() > Agent.prefs(this).getLong("adminUntil", 0)) {
            finish();
            return;
        }
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        int pad = Ui.dp(this, 16);
        root.setPadding(pad, pad, pad, pad);
        ScrollView scroll = new ScrollView(this);
        scroll.addView(root);
        setContentView(scroll);
        build();
    }

    /** One level at a time: out of a sub-screen (Settings menu / Blocking's own two-deep nav) back
     * to its section's top, or out of a section back to the Administrator home -- never both at
     * once, which is what showed as two separate "< Back" rows stacked on top of each other. */
    @Override
    public void onBackPressed() {
        if (networkAllowlistPkg != null) {
            // One blocked package's own per-app allow list. Pop just that, stay on the Network cutoff list.
            networkAllowlistPkg = null;
            build();
        } else if (settingsMenuSub != null) {
            // Settings menu's own "Icon setup" vs "Categories" picker. Pop just that.
            settingsMenuSub = null;
            build();
        } else {
            super.onBackPressed();
        }
    }

    /** Clears every section's own nested-navigation state, so leaving a section and coming back to
     * a different one never shows it still mid-way through something from last time. */
    private void resetSubState() {
        showingAppsPicker = false;
        showingKioskAllowedPicker = false;
        settingsMenuSub = null;
        networkAllowlistPkg = null;
    }

    @Override
    protected void onResume() {
        super.onResume();
        checkPendingLocalLearn();
    }

    /**
     * Picks up where a "Learn" tap left off: it sent the person into Settings and recorded which
     * category they were after, so coming back here (swipe up / recents, not re-launching this
     * activity) is what finishes the capture -- no server round trip, no dashboard involved. What
     * gets captured becomes the Settings menu icon's direct link for a category with no
     * android-wide link at all (see SettingsMenu).
     */
    private void checkPendingLocalLearn() {
        String category = Agent.prefs(this).getString("pendingLocalLearnCategory", null);
        if (category == null) return;
        long expires = Agent.prefs(this).getLong("pendingLocalLearnExpiresAt", 0);
        if (System.currentTimeMillis() > expires) {
            Agent.prefs(this).edit().remove("pendingLocalLearnCategory").remove("pendingLocalLearnExpiresAt").apply();
            return;
        }
        String component = SettingsMenu.captureNow(this);
        if (component == null) return; // still waiting -- came back too soon, or never got to a settings-ish screen
        Agent.prefs(this).edit().remove("pendingLocalLearnCategory").remove("pendingLocalLearnExpiresAt").apply();
        String label = SettingsMenu.label(category);
        Ui.alertDialog(this)
                .setTitle("Learned \"" + label + "\"?")
                .setMessage("Right after Settings opened, this is what was on screen:\n\n" + component
                        + "\n\nUse it as the Settings menu's direct link for \"" + label + "\"?")
                .setPositiveButton("Use it", (d, w) -> {
                    SettingsMenu.setLearnedTarget(this, category, component);
                    Agent.addEvent(this, "local", "Master code on phone: learned the Settings menu link for \"" + label + "\"");
                    toast("Saved. The Settings menu icon opens straight to it now.");
                    build();
                })
                .setNegativeButton("Discard", null)
                .show();
    }

    private void startLocalLearn(String category, String label) {
        if (!unlocked()) return;
        Agent.prefs(this).edit()
                .putString("pendingLocalLearnCategory", category)
                .putLong("pendingLocalLearnExpiresAt", System.currentTimeMillis() + 10 * 60 * 1000)
                .apply();
        toast("Opening Settings -- go into \"" + label + "\", then come back here.");
        startActivity(new Intent(android.provider.Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }

    private boolean unlocked() {
        if (Agent.phoneAdminLocked(this)) { // switched off on the dashboard, maybe while it was open here
            finish();
            return false;
        }
        if (System.currentTimeMillis() > Agent.prefs(this).getLong("adminUntil", 0)) {
            toast("Admin session expired. Enter the master code again.");
            finish();
            return false;
        }
        return true;
    }

    private void toast(String s) {
        Say.it(this, s, true);
    }

    private boolean isPackageInstalled(String pkg) {
        try {
            getPackageManager().getPackageInfo(pkg, 0);
            return true;
        } catch (android.content.pm.PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    /** Button that refuses to act once the 10-minute admin session has run out. */
    private android.widget.Button action(LinearLayout box, String label, int style, final View.OnClickListener l) {
        android.widget.Button b = Ui.button(this, label, style, v -> {
            if (unlocked()) l.onClick(v);
        });
        Ui.add(box, b, 8);
        return b;
    }

    private int groupIndex() {
        for (int i = 0; i < GROUPS.length; i++) if (GROUPS[i].equals(group)) return i;
        return 0;
    }

    private int subIndex(int g) {
        String cur = subOf.get(GROUPS[g]);
        for (int i = 0; i < SUBS[g].length; i++) if (SUBS[g][i].equals(cur)) return i;
        return 0;
    }

    private void build() {
        root.removeAllViews();
        Ui.add(root, Ui.banner(this, "Parent"), 0);
        buildSearch(root);
        final int g = groupIndex();
        Ui.add(root, Ui.tabs(this, GROUP_LABELS, g, false, i -> {
            group = GROUPS[i];
            resetSubState();
            build();
        }), 4);
        final int s = subIndex(g);
        if (SUBS[g].length > 1) {
            Ui.add(root, Ui.tabs(this, SUB_LABELS[g], s, true, i -> {
                subOf.put(GROUPS[g], SUBS[g][i]);
                resetSubState();
                build();
            }), 8);
        }
        String sub = SUBS[g][s];
        switch (group) {
            case "overview":
                if ("messages".equals(sub)) buildMessagesSection(root);
                else buildStatusSection(root);
                break;
            case "rules":
                // The dashboard's settings, on the phone (see PhoneRules).
                PhoneRules.build(this, root, sub, () -> { if (unlocked()) build(); });
                break;
            case "apps":
                if ("kiosk".equals(sub)) buildKioskSection(root);
                else if ("blocked".equals(sub)) { PhoneRules.tapToBlock(this, root, () -> { if (unlocked()) build(); }); buildBlockedComponentsSection(root); buildBlockedWholeAppsSection(root); }
                else if ("system".equals(sub)) buildSystemAppsSection(root);
                else if ("browser".equals(sub)) buildAddonsSection(root);
                else buildAppsSection(root);
                break;
            case "internet":
                if ("filter".equals(sub)) { buildDnsBlocklistSection(root); buildDnsAllowlistSection(root); }
                else if ("cutoff".equals(sub)) buildNetworkBlocklistSection(root);
                else if ("traffic".equals(sub)) buildTrafficLogSection(root);
                else buildNetworkSection(root);
                break;
            case "security":
                if ("applock".equals(sub)) buildAppLockSection(root);
                else if ("restrictions".equals(sub)) buildRestrictionsCard(root);
                else if ("access".equals(sub)) buildAppAccessSection(root);
                else { buildLockSection(root); refreshStatus(); }
                break;
            default:
                if ("updates".equals(sub)) buildUpdatesSection(root);
                else if ("controls".equals(sub)) buildDeviceSection(root);
                else buildSettingsMenuSection(root);
        }
    }

    // ---------- search every setting ----------

    private String searchText = "";

    /** Every tab, plus the things people look for by name, each leading to its tab. */
    private java.util.List<String[]> searchIndex() {
        java.util.List<String[]> out = new java.util.ArrayList<>();
        for (int g = 0; g < GROUPS.length; g++)
            for (int s = 0; s < SUBS[g].length; s++) out.add(new String[]{GROUP_LABELS[g] + " › " + SUB_LABELS[g][s], GROUPS[g], SUBS[g][s]});
        String[][] extra = {
                {"Add-ons: Browser add-on, YouTube icon, Browser app (put in or take out)", "apps", "browser"},
                {"YouTube icon on the phone (put in or take out)", "apps", "browser"},
                {"Install or remove the Browser app", "apps", "browser"},
                {"Uninstall an app", "apps", "regular"},
                {"Show or hide apps: allow, block, schedule", "apps", "regular"},
                {"Install an APK file", "apps", "regular"},
                {"Tap to block part of an app (Shorts, Reels)", "apps", "blocked"},
                {"Block a whole app (hard block)", "apps", "blocked"},
                {"Home screen mode", "apps", "kiosk"},
                {"SafeSearch, filter level, blocked words, block ads", "rules", "web"},
                {"YouTube: only what I allow, restricted, off", "rules", "web"},
                {"Screen time: daily limit, bedtime, school time", "rules", "time"},
                {"Who can call, texts", "rules", "calls"},
                {"Ready-made setups (Young child, Teen...)", "rules", "setups"},
                {"Health check, message alerts", "rules", "safety"},
                {"Block or allow websites (website filter)", "internet", "filter"},
                {"No internet for one app (network cutoff)", "internet", "cutoff"},
                {"Lock the screen, PIN", "security", "lock"},
                {"PIN control: activate it (lets the dashboard set or remove the screen lock)", "security", "lock"},
                {"Set a PIN, remove the screen lock, pattern, password", "security", "lock"},
                {"Restrictions: factory reset, USB debugging, adding accounts", "security", "restrictions"},
                {"Restart the phone, sync with the dashboard", "device", "controls"},
                {"Recovery code", "overview", "status"}};
        java.util.Collections.addAll(out, extra);
        return out;
    }

    private void buildSearch(LinearLayout root) {
        final EditText field = Ui.field(this, "Search every setting…");
        field.setSingleLine(true);
        field.setText(searchText);
        final LinearLayout results = new LinearLayout(this);
        results.setOrientation(LinearLayout.VERTICAL);
        Ui.add(root, field, 4);
        Ui.add(root, results, 4);
        field.addTextChangedListener(new android.text.TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) {}
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) {}
            @Override public void afterTextChanged(android.text.Editable s) {
                searchText = s.toString();
                showSearchResults(results);
            }
        });
        showSearchResults(results);
    }

    private void showSearchResults(LinearLayout results) {
        results.removeAllViews();
        String q = searchText.trim();
        if (q.isEmpty()) return;
        // Similar is enough (Fuzzy: other forms of a word, typos, words that mean the same), best matches first.
        java.util.List<Object[]> scored = new java.util.ArrayList<>();
        for (String[] e : searchIndex()) {
            double sc = Fuzzy.score(q, e[0]);
            if (sc >= 0.6) scored.add(new Object[]{sc, e});
        }
        java.util.Collections.sort(scored, (a, b) -> Double.compare((Double) b[0], (Double) a[0]));
        int n = 0;
        for (Object[] x : scored) {
            final String[] e = (String[]) x[1];
            Ui.add(results, Ui.rowTile(this, e[0], R.drawable.ic_shield, v -> {
                if (!unlocked()) return;
                searchText = "";
                group = e[1];
                subOf.put(e[1], e[2]);
                resetSubState();
                build();
            }), 4);
            if (++n >= 8) break;
        }
        if (n == 0) results.addView(Ui.body(this, "Nothing like that. Try another word.", true));
    }

    /** Overview > Status: this phone's details, its recovery code, and the sync / phone-settings button. */
    private void buildStatusSection(LinearLayout root) {
        PhoneRules.whatsOn(this, root);
        buildOverviewCard(root);
        LinearLayout statusCard = new LinearLayout(this);
        statusCard.setOrientation(LinearLayout.VERTICAL);
        Ui.add(root, statusCard, 12);
        if (Agent.standalone(this)) {
            action(statusCard, "Phone settings (apps, restrictions, schedules, reset protection)", Ui.FILLED,
                    v -> startActivity(new Intent(this, LocalSettingsActivity.class)));
        } else {
            action(statusCard, "Sync with dashboard now", Ui.TONAL, v -> {
                AgentService.requestSync();
                toast("Checking in...");
            });
        }
    }

    /** Everything the dashboard's own device card shows, in one place -- entirely from data this
     * phone already has locally, so it works offline too. */
    /** Are the main ways around LockGuard closed? (The dashboard's Protection card lists every one.) */
    private boolean coreLocksOn() {
        java.util.Set<String> on = Agent.getSet(this, "restrictions");
        for (String r : new String[] {"no_factory_reset", "no_safe_boot", "no_config_vpn", "disallow_config_private_dns", "no_config_date_time"}) if (!on.contains(r)) return false;
        return DnsFilterVpnService.filterRunning && Agent.accessibilityServiceOn(this);
    }

    private void buildOverviewCard(LinearLayout root) {
        Ui.add(root, Ui.sectionLabel(this, "This phone"), 20);
        fact(root, "Managed by LockGuard", Agent.isOwner(this) ? "Yes" : "No");
        fact(root, "Controlled from", Agent.standalone(this) ? "This phone only" : "The dashboard");
        long nowAt = System.currentTimeMillis(), allOff = Agent.prefs(this).getLong("restrictionsOffUntil", 0), filterOff = Math.max(allOff, Agent.prefs(this).getLong("pauseUntil", 0));
        fact(root, "Web filter", filterOff > nowAt ? "Off until " + Ui.time(this, filterOff) : FilterGuard.wanted(this) ? "On" : "Not used");
        fact(root, "Ways around LockGuard", allOff > nowAt ? "Open until " + Ui.time(this, allOff) : coreLocksOn() ? "Closed" : "Some are open");
        if (!Agent.standalone(this)) {
            long last = Agent.prefs(this).getLong("lastSync", 0);
            fact(root, "Last check-in", last == 0 ? "Not yet" : java.text.DateFormat.getTimeInstance(java.text.DateFormat.SHORT).format(new java.util.Date(last)));
        }
        try {
            JSONObject battery = Telemetry.battery(this);
            if (battery != null) fact(root, "Battery", battery.optInt("pct", -1) + "%" + (battery.optBoolean("charging") ? ", charging" : ""));
        } catch (Exception ignored) {
        }
        fact(root, "Home screen mode", Kiosk.active(this) ? "On" : "Off");
        fact(root, "App lock", Agent.prefs(this).getBoolean("appLock", false) ? "On" : "Off");
        fact(root, "LockGuard version", String.valueOf(Updater.currentBuild(this)));
        fact(root, "Android", android.os.Build.VERSION.RELEASE);
        fact(root, "Phone", android.os.Build.MANUFACTURER.substring(0, 1).toUpperCase(java.util.Locale.ROOT) + android.os.Build.MANUFACTURER.substring(1) + " " + android.os.Build.MODEL);
        Ui.add(root, Ui.sectionLabel(this, "Recovery code"), 28);
        fact(root, "Works wherever a code is asked for, also with no internet", Agent.fallbackCode(this));
    }

    /** One line of facts: what on the left, the answer on the right. */
    private void fact(LinearLayout root, String what, String answer) {
        Ui.Row r = Ui.row(this, null);
        r.setMinimumHeight(Ui.dp(this, 52));
        TextView w = Ui.body(this, what, false);
        w.setTextSize(15);
        r.addView(w, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        TextView a = Ui.body(this, answer, true);
        a.setTextSize(15);
        a.setTextIsSelectable(true);
        a.setPadding(Ui.dp(this, 14), 0, 0, 0);
        a.setMaxWidth(Ui.dp(this, 200));
        a.setGravity(android.view.Gravity.END);
        r.addView(a);
        Ui.add(root, r, 10);
    }

    private void buildMessagesSection(LinearLayout root) {
        LinearLayout messagesCard = Ui.card(this, root);
        messagesCard.addView(Ui.titleText(this, "Messages"));
        JSONArray adminMessages = AdminMessages.list(this);
        if (adminMessages.length() == 0) {
            messagesCard.addView(Ui.body(this, "Nothing sent from \"Message the Administrator\" yet.", true));
        }
        for (int i = adminMessages.length() - 1; i >= 0; i--) {
            JSONObject m = adminMessages.optJSONObject(i);
            if (m == null) continue;
            final int index = i;
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.VERTICAL);
            long at = m.optLong("at", 0);
            TextView when = Ui.body(this, at == 0 ? "" : java.text.DateFormat.getDateTimeInstance(
                    java.text.DateFormat.SHORT, java.text.DateFormat.SHORT).format(new java.util.Date(at)), true);
            when.setTextSize(11);
            row.addView(when);
            String text = m.optString("text", "");
            row.addView(Ui.body(this, text.isEmpty() ? "(no text)" : text, false));
            String photo = m.isNull("photo") ? null : m.optString("photo", null);
            if (photo != null) {
                android.graphics.Bitmap bmp = android.graphics.BitmapFactory.decodeFile(photo);
                if (bmp != null) {
                    android.widget.ImageView iv = new android.widget.ImageView(this);
                    iv.setImageBitmap(bmp);
                    iv.setAdjustViewBounds(true);
                    iv.setMaxHeight(Ui.dp(this, 160));
                    iv.setScaleType(android.widget.ImageView.ScaleType.FIT_CENTER);
                    Ui.add(row, iv, 8);
                }
            }
            row.addView(Ui.button(this, "Delete", Ui.OUTLINED, v -> {
                if (!unlocked()) return;
                AdminMessages.removeAt(this, index);
                build();
            }));
            Ui.add(messagesCard, row, 12);
        }
    }

    private void buildLockSection(LinearLayout root) {
        status = Ui.body(this, "", false);
        LinearLayout statusBox = Ui.card(this, root);
        statusBox.addView(status);

        Ui.add(root, Ui.rowTile(this, "Lock Now", R.drawable.ic_lock_tile,
                v -> { if (unlocked()) run(() -> Actions.lock(this, 0, "")); }), 12);
        Ui.add(root, Ui.rowTile(this, "Lock With a Message and Time", R.drawable.ic_lock_tile,
                v -> { if (unlocked()) askLock(); }), 8);
        if (Agent.prefs(this).getLong("lockUntil", 0) > System.currentTimeMillis()) {
            Ui.add(root, Ui.rowTile(this, "Unlock Now", R.drawable.ic_lock_tile,
                    v -> { if (unlocked()) run(() -> Actions.unlock(this)); }), 8);
        }
        Ui.add(root, Ui.rowTile(this, "Set Lock PIN", R.drawable.ic_lock_tile,
                v -> { if (unlocked()) askPin(); }), 8);
        Ui.add(root, Ui.rowTile(this, "Remove Lock Screen", R.drawable.ic_remove_tile,
                v -> { if (unlocked()) run(() -> Actions.clearPin(this)); }), 8);
        if (Actions.hasScreenLock(this) && !Actions.pinControlActive(this)) {
            Ui.add(root, Ui.rowTile(this, "Activate PIN Control", R.drawable.ic_lock_tile,
                    v -> { if (unlocked()) activatePinControl(); }), 8);
        }
    }

    private void buildAppsSection(LinearLayout root) {
        boolean kioskOn = Kiosk.active(this);
        if (kioskOn) {
            LinearLayout note = Ui.card(this, root);
            note.addView(Ui.body(this, "Home screen mode is on. Apps can only be allowed or blocked from the "
                    + "\"Allowed Apps\" row in the Home screen mode section while it's on.", true));
            Ui.add(root, Ui.rowTile(this, "Install an APK File", R.drawable.ic_apps_tile,
                    v -> { if (unlocked()) pickApk(); }), 16);
            return;
        }
        Ui.add(root, Ui.rowTile(this, "Install an APK File", R.drawable.ic_apps_tile,
                v -> { if (unlocked()) pickApk(); }), 12);
        if (!Agent.standalone(this)) {
            Ui.add(root, Ui.rowTile(this, "Show / Hide Apps", R.drawable.ic_apps_tile, v -> {
                if (!unlocked()) return;
                showingAppsPicker = !showingAppsPicker;
                build();
            }), 8);
        }
        LinearLayout appsPickerHolder = new LinearLayout(this);
        appsPickerHolder.setOrientation(LinearLayout.VERTICAL);
        Ui.add(root, appsPickerHolder, 8);
        if (showingAppsPicker) showAppsPicker(appsPickerHolder, false);
    }

    /** Apps with no launcher icon of their own -- not what "Regular Apps" shows. Scanning reads
     * straight from the phone (can run to a few hundred entries, so it only happens on tap, not on
     * every visit), the same scope the dashboard's own "System apps" scan already covers; this is
     * the on-phone equivalent of that, previously missing here entirely. Hiding/showing one reuses
     * WholeAppBlocklist, the same OS-level hide "Hard Block" already uses elsewhere. */
    private void buildSystemAppsSection(LinearLayout root) {
        LinearLayout card = Ui.card(this, root);
        card.addView(Ui.titleText(this, "System Apps"));
        card.addView(Ui.body(this, "Blocking one of these needs real care -- it can break a part of "
                + "the phone if it's something Android depends on.", true));
        action(card, systemAppsLoading ? "Scanning..." : (systemAppsCache == null ? "Scan for system apps" : "Scan again"), Ui.TONAL, v -> {
            if (systemAppsLoading) return;
            systemAppsLoading = true;
            build();
            new Thread(() -> {
                JSONArray result;
                try {
                    result = PolicyApplier.collectSystemPackages(this);
                } catch (Exception e) {
                    result = new JSONArray();
                }
                final JSONArray found = result;
                runOnUiThread(() -> {
                    systemAppsLoading = false;
                    systemAppsCache = found;
                    build();
                });
            }).start();
        });

        if (systemAppsCache == null) return;
        final EditText search = Ui.field(this, "Search system apps");
        search.setText(systemAppsQuery);
        Ui.add(root, search, 8);
        LinearLayout listHolder = new LinearLayout(this);
        listHolder.setOrientation(LinearLayout.VERTICAL);
        Ui.add(root, listHolder, 8);
        search.addTextChangedListener(new android.text.TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int start, int count, int after) {}

            @Override
            public void onTextChanged(CharSequence s, int start, int before, int count) {}

            @Override
            public void afterTextChanged(android.text.Editable s) {
                systemAppsQuery = s.toString();
                renderSystemAppsGrid(listHolder);
            }
        });
        renderSystemAppsGrid(listHolder);
    }

    private void renderSystemAppsGrid(LinearLayout holder) {
        holder.removeAllViews();
        android.content.pm.PackageManager pm = getPackageManager();
        java.util.Set<String> hardBlocked = WholeAppBlocklist.list(this);
        String needle = systemAppsQuery.trim().toLowerCase();
        android.widget.GridLayout grid = Ui.tileGrid(this);
        for (int i = 0; i < systemAppsCache.length(); i++) {
            JSONObject a = systemAppsCache.optJSONObject(i);
            if (a == null) continue;
            final String pkg = a.optString("p", "");
            final String label = a.optString("l", pkg);
            if (!Fuzzy.hit(needle, label + " " + pkg.replace('.', ' '))) continue; // similar names count too
            final boolean hidden = hardBlocked.contains(pkg) || a.optBoolean("h");
            Ui.addTile(grid, Ui.appTile(this, label + "\n(" + (hidden ? "hidden" : "visible") + ")", appIcon(pm, pkg), 72,
                    v -> promptSystemAppToggle(holder, pkg, label, hidden)));
        }
        Ui.add(holder, grid, 4);
        if (grid.getChildCount() == 0) Ui.add(holder, Ui.body(this, "No system apps match.", true), 8);
    }

    private void promptSystemAppToggle(LinearLayout holder, String pkg, String label, boolean hidden) {
        if (!unlocked()) return;
        Ui.alertDialog(this)
                .setTitle(label)
                .setMessage(hidden ? "Show this system app again?"
                        : "Hide this system app? Only do this if you're sure what it is -- hiding the wrong one can break a part of the phone.")
                .setNegativeButton("Cancel", null)
                .setPositiveButton(hidden ? "Show" : "Hide", (d, w) -> {
                    if (hidden) WholeAppBlocklist.remove(this, pkg);
                    else WholeAppBlocklist.add(this, pkg);
                    Agent.addEvent(this, "local", "Master code on phone: " + (hidden ? "showed" : "hid") + " the system app \"" + pkg + "\"");
                    renderSystemAppsGrid(holder);
                })
                .show();
    }

    /** Not the whole Play Store -- just the installed, not-blocked apps on this phone (plus
     * whatever Waze/Maps/Android Auto actually need, since those often aren't in the allow/block
     * list at all), checked against Google Play anonymously, or F-Droid (see PlayUpdates). Nothing
     * else ever becomes installable from this. */
    private void buildUpdatesSection(LinearLayout root) {
        LinearLayout card = Ui.card(this, root);
        card.addView(Ui.titleText(this, "Updates"));
        card.addView(Ui.body(this, "Checks only the apps already on this phone that aren't blocked, "
                + "plus whatever Waze, Google Maps, and Android Auto need to keep working -- never "
                + "the whole Play Store. Nothing else becomes installable.", true));
        if (updatesError != null) card.addView(Ui.body(this, updatesError, true));
        Ui.add(card, Ui.body(this, "Updates come straight from Google Play (or F-Droid for open-source apps), "
                + "with no Google account needed.", false), 10);

        action(card, updatesChecking ? "Checking..." : "Check for updates", Ui.TONAL, v -> {
            if (!unlocked() || updatesChecking) return;
            updatesChecking = true;
            updatesError = null;
            updatesList = null;
            build();
            java.util.List<String> eligible;
            try {
                eligible = PolicyApplier.eligiblePackagesForUpdates(this);
            } catch (Exception e) {
                eligible = PlayUpdates.CANDIDATE_PACKAGES;
            }
            PlayUpdates.checkForUpdates(this, eligible, (result, error) -> runOnUiThread(() -> {
                updatesChecking = false;
                updatesError = error == null ? null : Updater.tryLater("couldn't check for updates", error);
                updatesList = result;
                build();
            }));
        });

        if (updatesList != null) {
            if (updatesList.isEmpty()) card.addView(Ui.body(this, "Everything checked is already up to date.", true));
            for (PlayUpdates.UpdateInfo u : updatesList) {
                final String pkg = u.getPkg();
                final String label = u.getLabel();
                Ui.add(root, Ui.rowTile(this, label + "\nbuild " + u.getInstalledVersion() + " -> " + u.getAvailableVersion(),
                        R.drawable.ic_update_tile, v -> {
                            if (!unlocked()) return;
                            UpdateQueue.add(this, pkg, label);
                            toast("Updating " + label + " in the background; progress is in your notifications.");
                        }), 8);
            }
        }
    }


    /** Things that live inside this same app rather than as their own separate install -- so far
     * just the Browser add-on, but named "Add-ons" (not "Browser") so more can join it later
     * without yet another top-level tile. The separate, full-featured standalone Browser app
     * below is untouched by this -- turning the add-on on or off never installs, removes, or
     * migrates anything about that separate app; an administrator has to act on each on its own. */
    private void buildAddonsSection(LinearLayout root) {
        // YouTube, built into this app: its own icon, following the dashboard's YouTube settings.
        LinearLayout yt = Ui.card(this, root);
        yt.addView(Ui.titleText(this, "YouTube"));
        final boolean ytOn = YoutubeAddon.isEnabled(this);
        yt.addView(Ui.body(this, ytOn
                ? "On: a YouTube icon on this phone, built into this app. It follows the YouTube settings (only what you allow, restricted, or off)."
                : "Off. Turning it on puts a YouTube icon on this phone, built into this app, so YouTube works even when browsers are blocked.", true));
        action(yt, ytOn ? "Take out YouTube" : "Put in YouTube", ytOn ? Ui.OUTLINED : Ui.TONAL, v -> {
            try {
                boolean on = !ytOn;
                YoutubeAddon.setEnabled(this, on);
                JSONObject policy = new JSONObject(Agent.prefs(this).getString("policy", "{}"));
                policy.put("youtubeAddon", on);
                Agent.prefs(this).edit().putString("policy", policy.toString()).apply();
                PhoneRules.set(this, new JSONObject().put("youtubeAddon", on), "YouTube icon " + (on ? "put in" : "taken out"));
                toast(on ? "YouTube is on this phone now." : "YouTube is taken out.");
            } catch (Exception e) {
                toast("Could not change it: " + e.getMessage());
            }
            build();
        });
        if (ytOn) action(yt, "Open YouTube", Ui.TONAL, v -> startActivity(new Intent(this, YoutubeAddonActivity.class)));

        // YouTube Music: the same, with its own icon.
        LinearLayout ym = Ui.card(this, root);
        ym.addView(Ui.titleText(this, "YouTube Music"));
        final boolean ymOn = YoutubeMusicAddon.isEnabled(this);
        ym.addView(Ui.body(this, ymOn
                ? "On: a YouTube Music icon on this phone, built into this app. It follows the YouTube settings (only what you allow, restricted, or off)."
                : "Off. Turning it on puts a YouTube Music icon on this phone, built into this app, under the same rules as YouTube.", true));
        action(ym, ymOn ? "Take out YouTube Music" : "Put in YouTube Music", ymOn ? Ui.OUTLINED : Ui.TONAL, v -> {
            try {
                boolean on = !ymOn;
                YoutubeMusicAddon.setEnabled(this, on);
                JSONObject policy = new JSONObject(Agent.prefs(this).getString("policy", "{}"));
                policy.put("youtubeMusicAddon", on);
                Agent.prefs(this).edit().putString("policy", policy.toString()).apply();
                PhoneRules.set(this, new JSONObject().put("youtubeMusicAddon", on), "YouTube Music icon " + (on ? "put in" : "taken out"));
                toast(on ? "YouTube Music is on this phone now." : "YouTube Music is taken out.");
            } catch (Exception e) {
                toast("Could not change it: " + e.getMessage());
            }
            build();
        });
        if (ymOn) action(ym, "Open YouTube Music", Ui.TONAL, v -> startActivity(new Intent(this, YoutubeMusicActivity.class)));

        LinearLayout addon = Ui.card(this, root);
        addon.addView(Ui.titleText(this, "Browser"));
        boolean addonOn = BrowserAddon.isEnabled(this);
        addon.addView(Ui.body(this, addonOn
                ? "On: the Browser has its own icon on this phone, built into this app (tabs, favorites, history). It follows every rule set here and on the dashboard."
                : "The full Browser, built into this app (no separate install). Turning it on adds its own icon to this phone.", true));
        action(addon, addonOn ? "Take out the Browser" : "Put in the Browser", addonOn ? Ui.OUTLINED : Ui.TONAL, v -> {
            if (!unlocked()) return;
            try {
                boolean newValue = !addonOn;
                BrowserAddon.setEnabled(this, newValue);
                String stored = Agent.prefs(this).getString("policy", "{}");
                JSONObject policy = new JSONObject(stored);
                policy.put("browserAddonEnabled", newValue);
                long rev = System.currentTimeMillis();
                Agent.prefs(this).edit()
                        .putString("policy", policy.toString())
                        .putLong("browserAddonRev", rev)
                        .putBoolean("browserAddonValue", newValue)
                        .apply();
                Agent.addEvent(this, "local", "Master code on phone: turned the Browser add-on " + (newValue ? "on" : "off"));
                AgentService.requestSync();
            } catch (Exception e) {
                toast("Could not change it: " + e.getMessage());
            }
            build();
            toast(addonOn ? "The Browser is taken out." : "The Browser is on this phone now.");
        });
        if (addonOn) {
            action(addon, "Open the Browser", Ui.TONAL, v -> startActivity(new Intent(this, org.lineageos.jelly.MainActivity.class)));
        }
    }

    /** Apps that can really be removed (not system apps, not this app). */
    private boolean canUninstall(String pkg) {
        if (pkg.equals(getPackageName())) return false;
        try {
            android.content.pm.ApplicationInfo ai = getPackageManager().getApplicationInfo(pkg, 0);
            return (ai.flags & android.content.pm.ApplicationInfo.FLAG_SYSTEM) == 0 || (ai.flags & android.content.pm.ApplicationInfo.FLAG_UPDATED_SYSTEM_APP) != 0;
        } catch (Exception e) {
            return false;
        }
    }

    private void confirmUninstall(final LinearLayout gridHolder, final String pkg, final String label) {
        Ui.alertDialog(this)
                .setTitle("Uninstall " + label + "?")
                .setMessage("Removes the app and its data from this phone. It can be installed again later.")
                .setPositiveButton("Uninstall", (d, w) -> {
                    if (!unlocked()) return;
                    new Thread(() -> {
                        String msg;
                        try {
                            Installer.uninstall(this, pkg);
                            Agent.addEvent(this, "local", "Master code on phone: uninstalled \"" + pkg + "\"");
                            msg = label + " is being uninstalled.";
                        } catch (Exception e) {
                            msg = "Could not uninstall " + label + ": " + e.getMessage();
                        }
                        final String text = msg;
                        runOnUiThread(() -> {
                            toast(text);
                            if (gridHolder != null) root.postDelayed(() -> renderAppsGrid(gridHolder), 2500);
                            else root.postDelayed(this::build, 2500);
                        });
                    }).start();
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void buildKioskSection(LinearLayout root) {
        LinearLayout home = Ui.card(this, root);
        home.addView(Ui.titleText(this, "Home screen mode"));
        JSONArray storedAllowed = null;
        try {
            String stored = Agent.prefs(this).getString("policy", null);
            if (stored != null) storedAllowed = new JSONObject(stored).optJSONArray("allowed");
        } catch (Exception ignored) {
        }
        boolean canTurnOnHere = storedAllowed != null && storedAllowed.length() > 0;
        boolean active = Kiosk.active(this);
        home.addView(Ui.body(this, active ? "On: only allowed apps can be opened."
                : canTurnOnHere ? "Off."
                : "Off. Allow some apps below first (Allowed Apps) — otherwise there'd be nothing to open here.", true));
        if (active) {
            action(home, "Turn off home screen mode", Ui.OUTLINED, v -> {
                if (!unlocked()) return;
                setHomeScreen(false);
                try {
                    stopLockTask();
                } catch (Exception ignored) {
                }
                build();
                toast("Off. The phone works normally now.");
            });
        } else if (canTurnOnHere) {
            action(home, "Turn on home screen mode", Ui.TONAL, v -> {
                if (!unlocked()) return;
                setHomeScreen(true);
                build();
                toast("Home screen mode on. The phone switches right away.");
            });
        }

        final boolean adminHidden = isKioskAdminHidden();
        action(home, adminHidden ? "Show Administrator button in home screen mode" : "Hide Administrator button in home screen mode",
                adminHidden ? Ui.OUTLINED : Ui.TONAL, v -> {
                    if (!unlocked()) return;
                    try {
                        String stored = Agent.prefs(this).getString("policy", "{}");
                        JSONObject policy = new JSONObject(stored);
                        boolean newValue = !adminHidden;
                        policy.put("hideKioskAdmin", newValue);
                        long rev = System.currentTimeMillis();
                        Agent.prefs(this).edit()
                                .putString("policy", policy.toString())
                                .putLong("hideKioskAdminRev", rev)
                                .putBoolean("hideKioskAdminValue", newValue)
                                .apply();
                        Agent.addEvent(this, "local", "Master code on phone: " + (newValue ? "hid" : "showed") + " the home screen mode Administrator button");
                        PolicyApplier.applyStored(this);
                        AgentService.requestSync();
                        build();
                        toast(newValue ? "Hidden. Dial *#*#636#*#* to bring the app icon back if you also hid that." : "Visible again.");
                    } catch (Exception e) {
                        toast("Could not change it: " + e.getMessage());
                    }
                });

        // Always here, whether on or off -- this is the same allow/block list the regular Apps
        // section uses (PolicyApplier feeds it straight into Kiosk's own allowed-apps set), just
        // reachable without having to leave this section to get at it.
        Ui.add(root, Ui.rowTile(this, "Allowed Apps", R.drawable.ic_apps_tile, v -> {
            if (!unlocked()) return;
            showingKioskAllowedPicker = !showingKioskAllowedPicker;
            build();
        }), 16);
        LinearLayout appsPickerHolder = new LinearLayout(this);
        appsPickerHolder.setOrientation(LinearLayout.VERTICAL);
        Ui.add(root, appsPickerHolder, 8);
        if (showingKioskAllowedPicker) showAppsPicker(appsPickerHolder, true);
    }

    private void buildAppLockSection(LinearLayout root) {
        boolean appLockOn = Agent.prefs(this).getBoolean("appLock", false);
        LinearLayout statusBox = Ui.card(this, root);
        statusBox.addView(Ui.body(this, appLockOn
                ? "On: opening LockGuard needs its own PIN, separate from the phone's screen lock."
                : "Off: anyone who opens this app can see it with no extra check.", true));
        if (appLockOn) {
            Ui.add(root, Ui.rowTile(this, "Change App PIN", R.drawable.ic_lock_tile,
                    v -> { if (unlocked()) promptNewAppPin(false); }), 12);
            Ui.add(root, Ui.rowTile(this, "Turn Off App Lock", R.drawable.ic_remove_tile, v -> {
                if (!unlocked()) return;
                AppPin.clear(this);
                Agent.prefs(this).edit().putBoolean("appLock", false).apply();
                Agent.addEvent(this, "local", "Master code on phone: turned off app lock");
                build();
            }), 8);
        } else {
            Ui.add(root, Ui.rowTile(this, "Turn On App Lock", R.drawable.ic_lock_tile,
                    v -> { if (unlocked()) promptNewAppPin(true); }), 12);
        }
    }

    private void buildSettingsMenuSection(LinearLayout root) {
        if (settingsMenuSub == null) {
            Ui.add(root, Ui.rowTile(this, "Settings Menu Icon Setup", R.drawable.ic_apps_tile,
                    v -> { settingsMenuSub = "iconsetup"; build(); }), 12);
            Ui.add(root, Ui.rowTile(this, "Settings Menu Categories", R.drawable.ic_apps_tile,
                    v -> { settingsMenuSub = "categories"; build(); }), 8);
            return;
        }
        if ("iconsetup".equals(settingsMenuSub)) buildSettingsIconSetup(root);
        else buildSettingsCategories(root);
    }

    private void buildSettingsIconSetup(LinearLayout root) {
        LinearLayout menuCard = Ui.card(this, root);
        menuCard.addView(Ui.titleText(this, "Settings menu icon setup"));
        menuCard.addView(Ui.body(this, "The \"Settings\" icon this phone shows has no Android-wide link for a few "
                + "categories -- Motorola made these up itself, with no name any app can use. Learn them here the "
                + "same way: tap Learn, go into that category for real, then come back to this screen.", true));
        for (String category : SettingsMenu.NEEDS_LEARN) {
            String label = category.equals("connected") ? "Connected devices (Connection preferences)" : SettingsMenu.label(category);
            String learned = SettingsMenu.learnedTarget(this, category);
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(android.view.Gravity.CENTER_VERTICAL);
            TextView rowLabel = Ui.body(this, label, false);
            rowLabel.setLayoutParams(new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
            row.addView(rowLabel);
            row.addView(Ui.button(this, learned != null ? "Re-learn" : "Learn", Ui.OUTLINED,
                    v -> startLocalLearn(category, label)));
            row.addView(Ui.button(this, "Add", Ui.OUTLINED, v -> promptAddLearnedTarget(category, label)));
            Ui.add(menuCard, row, 4);
            if (learned != null) {
                LinearLayout learnedRow = new LinearLayout(this);
                learnedRow.setOrientation(LinearLayout.HORIZONTAL);
                learnedRow.setGravity(android.view.Gravity.CENTER_VERTICAL);
                TextView learnedText = Ui.body(this, "Set to: " + learned, true);
                learnedText.setTextSize(12);
                learnedText.setLayoutParams(new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
                learnedRow.addView(learnedText);
                learnedRow.addView(Ui.button(this, "Clear", Ui.OUTLINED, v -> {
                    if (!unlocked()) return;
                    SettingsMenu.clearLearnedTarget(this, category);
                    build();
                }));
                Ui.add(menuCard, learnedRow, 8);
            }
        }
    }

    private void buildSettingsCategories(LinearLayout root) {
        LinearLayout categoriesCard = Ui.card(this, root);
        categoriesCard.addView(Ui.titleText(this, "Settings menu categories"));
        categoriesCard.addView(Ui.body(this, "Which rows show up on the fake Settings icon. Remove one if it's not "
                + "needed; Replace brings it back.", true));
        java.util.Set<String> hiddenCategories = SettingsMenu.hiddenCategories(this);
        for (String category : SettingsMenu.ORDER) {
            boolean hidden = hiddenCategories.contains(category);
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(android.view.Gravity.CENTER_VERTICAL);
            TextView t = Ui.body(this, SettingsMenu.label(category) + (hidden ? "  (removed)" : ""), hidden);
            t.setLayoutParams(new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
            row.addView(t);
            row.addView(Ui.button(this, hidden ? "Replace" : "Remove", Ui.OUTLINED, v -> {
                if (!unlocked()) return;
                SettingsMenu.setHidden(this, category, !hidden);
                Agent.addEvent(this, "local", "Master code on phone: " + (!hidden ? "removed" : "replaced")
                        + " \"" + SettingsMenu.label(category) + "\" on the Settings menu");
                build();
            }));
            Ui.add(categoriesCard, row, 4);
        }
    }

    private void buildBlockedComponentsSection(LinearLayout root) {
        // Plain list, nothing fancy: exact components to watch for and bounce away from the
        // instant they're in the foreground. Never touches a dashboard -- stored on this phone
        // only. Whatever is typed in has to be the full "package/ClassName" component (the part
        // after the slash is a fully-qualified class name, same as UsageEvents reports it).
        LinearLayout blockCard = Ui.card(this, root);
        blockCard.addView(Ui.titleText(this, "Blocked apps/screens"));
        for (String comp : AppBlocklist.list(this)) {
            boolean paused = AppBlocklist.isPaused(this, comp);
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(android.view.Gravity.CENTER_VERTICAL);
            TextView t = Ui.body(this, comp + (paused ? "  (paused)" : ""), false);
            t.setTextSize(12);
            t.setLayoutParams(new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
            row.addView(t);
            row.addView(Ui.button(this, paused ? "Resume" : "Pause", Ui.OUTLINED, v -> {
                if (!unlocked()) return;
                AppBlocklist.setPaused(this, comp, !paused);
                build();
            }));
            row.addView(Ui.button(this, "Remove", Ui.OUTLINED, v -> {
                if (!unlocked()) return;
                AppBlocklist.remove(this, comp);
                build();
            }));
            Ui.add(blockCard, row, 4);
        }
        action(blockCard, "Add App", Ui.TONAL, v -> promptAddBlockedComponent());
    }

    private void buildBlockedWholeAppsSection(LinearLayout root) {
        // A whole different kind of block from the component list above -- an OS-level hide via
        // setApplicationHidden(), not a reactive bounce. The app just can't launch or run at all
        // while hidden, instantly, with no flash. Phone-only, same as the component list.
        LinearLayout wholeAppCard = Ui.card(this, root);
        wholeAppCard.addView(Ui.titleText(this, "Block whole app"));
        wholeAppCard.addView(Ui.body(this, "Hides an entire app at the Android level -- it can't open "
                + "or run at all, not just one screen inside it. Can hide something the phone or other "
                + "apps depend on, so each one asks to confirm first.", true));
        android.content.pm.PackageManager wholeAppPm = getPackageManager();
        for (String pkg : WholeAppBlocklist.list(this)) {
            boolean paused = WholeAppBlocklist.isPaused(this, pkg);
            String label = appLabel(wholeAppPm, pkg);
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(android.view.Gravity.CENTER_VERTICAL);
            TextView t = Ui.body(this, label + " (" + pkg + ")" + (paused ? "  (paused)" : ""), false);
            t.setTextSize(12);
            t.setLayoutParams(new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
            row.addView(t);
            row.addView(Ui.button(this, paused ? "Resume" : "Pause", Ui.OUTLINED, v -> {
                if (!unlocked()) return;
                WholeAppBlocklist.setPaused(this, pkg, !paused);
                Agent.addEvent(this, "local", "Master code on phone: " + (!paused ? "paused" : "resumed")
                        + " the whole-app block on \"" + pkg + "\"");
                AgentService.requestSync();
                build();
            }));
            row.addView(Ui.button(this, "Remove", Ui.OUTLINED, v -> {
                if (!unlocked()) return;
                WholeAppBlocklist.remove(this, pkg);
                Agent.addEvent(this, "local", "Master code on phone: removed the whole-app block on \"" + pkg + "\"");
                AgentService.requestSync();
                build();
            }));
            Ui.add(wholeAppCard, row, 4);
        }
        action(wholeAppCard, "Add App", Ui.TONAL, v -> promptAddWholeApp());
    }

    /** Device-wide hostname blocking (DnsFilterVpnService) -- a second way to reach the same list
     * the dashboard's own "DNS Hostname Block" box edits, directly on the phone. A bulk textarea
     * rather than one-at-a-time add/remove rows like the sections above, since this list is
     * normally managed by pasting a whole blocklist in at once, not typing one host at a time. */
    private void buildDnsBlocklistSection(LinearLayout root) {
        LinearLayout dnsCard = Ui.card(this, root);
        dnsCard.addView(Ui.titleText(this, "DNS Hostname Block"));
        dnsCard.addView(Ui.body(this, "Blocks these hostnames for the whole phone at the network level -- "
                + "each one also blocks every subdomain of it. One per line; AdBlock-style \"||host^\" lines, "
                + "full URLs and \"*.\" wildcards are fine too, anything else is dropped. Saves here immediately "
                + "and applies live; the dashboard picks up the change on the phone's next check-in.", true));
        android.widget.EditText dnsBox = new android.widget.EditText(this);
        dnsBox.setMinLines(8);
        dnsBox.setGravity(android.view.Gravity.TOP | android.view.Gravity.START);
        dnsBox.setTypeface(android.graphics.Typeface.MONOSPACE);
        dnsBox.setTextSize(12);
        StringBuilder dnsText = new StringBuilder();
        for (String h : DnsBlocklist.list(this)) {
            if (dnsText.length() > 0) dnsText.append('\n');
            dnsText.append(h);
        }
        dnsBox.setText(dnsText.toString());
        Ui.add(dnsCard, dnsBox, 8);
        action(dnsCard, "Save", Ui.TONAL, v -> {
            if (!unlocked()) return;
            java.util.Set<String> typed = new java.util.LinkedHashSet<>();
            for (String line : dnsBox.getText().toString().split("\n")) {
                String t = line.trim();
                if (!t.isEmpty()) typed.add(t);
            }
            java.util.Set<String> accepted = DnsBlocklist.sanitize(typed);
            DnsBlocklist.setLocal(this, accepted);
            Agent.addEvent(this, "local", "Master code on phone: DNS Hostname Block list updated ("
                    + accepted.size() + " host(s))");
            AgentService.requestSync();
            if (!typed.isEmpty() && accepted.size() < typed.size()) {
                toast("Only " + accepted.size() + " of " + typed.size() + " line(s) looked like plain hostnames and were kept.");
            } else {
                toast("Saved.");
            }
            build();
        });
    }

    /** Overrides DNS Hostname Block for whatever's listed here -- for when a block entry is
     * deliberately broad (a whole CDN domain) but one specific subdomain under it is still
     * needed. Same bulk-textarea shape as the block list for the same reason -- pasted in, not
     * typed one at a time. */
    private void buildDnsAllowlistSection(LinearLayout root) {
        LinearLayout card = Ui.card(this, root);
        card.addView(Ui.titleText(this, "DNS Hostname Allow"));
        card.addView(Ui.body(this, "Overrides DNS Hostname Block for whatever's listed here -- a hostname "
                + "(or any subdomain of one) that matches both this list and the block list is let through. "
                + "Use this when a block entry is deliberately broad but one specific host under it is still "
                + "needed. Same format as the block list: one hostname per line. Saves here immediately and "
                + "applies live; the dashboard picks up the change on the phone's next check-in.", true));
        android.widget.EditText box = new android.widget.EditText(this);
        box.setMinLines(6);
        box.setGravity(android.view.Gravity.TOP | android.view.Gravity.START);
        box.setTypeface(android.graphics.Typeface.MONOSPACE);
        box.setTextSize(12);
        StringBuilder text = new StringBuilder();
        for (String h : DnsAllowlist.list(this)) {
            if (text.length() > 0) text.append('\n');
            text.append(h);
        }
        box.setText(text.toString());
        Ui.add(card, box, 8);
        action(card, "Save", Ui.TONAL, v -> {
            if (!unlocked()) return;
            java.util.Set<String> typed = new java.util.LinkedHashSet<>();
            for (String line : box.getText().toString().split("\n")) {
                String t = line.trim();
                if (!t.isEmpty()) typed.add(t);
            }
            java.util.Set<String> accepted = DnsAllowlist.sanitize(typed);
            DnsAllowlist.setLocal(this, accepted);
            Agent.addEvent(this, "local", "Master code on phone: DNS Hostname Allow list updated ("
                    + accepted.size() + " host(s))");
            AgentService.requestSync();
            if (!typed.isEmpty() && accepted.size() < typed.size()) {
                toast("Only " + accepted.size() + " of " + typed.size() + " line(s) looked like plain hostnames and were kept.");
            } else {
                toast("Saved.");
            }
            build();
        });
    }

    /** A different thing from Block Whole Apps above: that one stops an app running at all; this
     * one lets it run completely normally, it just gets no network access -- enforced the same
     * way DNS Hostname Block is, by DnsFilterVpnService checking every query/connection's owning
     * app against this list. Tapping a blocked app's own "Allow list" button opens
     * buildPerAppAllowlistSection for it -- the only way through: specific hostnames just for
     * that one app, never the device-wide DNS Hostname Allow list (see PerAppDnsAllowlist's own
     * doc for why). */
    private void buildNetworkBlocklistSection(LinearLayout root) {
        if (networkAllowlistPkg != null) {
            buildPerAppAllowlistSection(root, networkAllowlistPkg);
            return;
        }
        LinearLayout card = Ui.card(this, root);
        card.addView(Ui.titleText(this, "Block Whole Network"));
        card.addView(Ui.body(this, "Cuts an app's network off entirely -- it still opens and runs "
                + "completely normally, it just can't reach anything, DNS included. A different thing "
                + "from Block Whole Apps, which stops the app running at all. Each blocked app's own "
                + "\"Allow list\" lets specific hostnames through just for that app -- the device-wide "
                + "DNS Hostname Allow list does NOT apply to a network-blocked app.", true));
        android.content.pm.PackageManager pm = getPackageManager();
        for (String pkg : NetworkBlocklist.list(this)) {
            boolean paused = NetworkBlocklist.isPaused(this, pkg);
            String label = appLabel(pm, pkg);
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.VERTICAL);
            TextView t = Ui.body(this, label + " (" + pkg + ")" + (paused ? "  (paused)" : ""), false);
            t.setTextSize(12);
            row.addView(t);
            LinearLayout buttons = new LinearLayout(this);
            buttons.setOrientation(LinearLayout.HORIZONTAL);
            buttons.addView(Ui.button(this, "Allow list", Ui.OUTLINED, v -> {
                if (!unlocked()) return;
                networkAllowlistPkg = pkg;
                build();
            }));
            buttons.addView(Ui.button(this, paused ? "Resume" : "Pause", Ui.OUTLINED, v -> {
                if (!unlocked()) return;
                NetworkBlocklist.setPaused(this, pkg, !paused);
                Agent.addEvent(this, "local", "Master code on phone: " + (!paused ? "paused" : "resumed")
                        + " the network block on \"" + pkg + "\"");
                AgentService.requestSync();
                build();
            }));
            buttons.addView(Ui.button(this, "Remove", Ui.OUTLINED, v -> {
                if (!unlocked()) return;
                NetworkBlocklist.remove(this, pkg);
                Agent.addEvent(this, "local", "Master code on phone: removed the network block on \"" + pkg + "\"");
                AgentService.requestSync();
                build();
            }));
            row.addView(buttons);
            Ui.add(card, row, 10);
        }
        action(card, "Add App", Ui.TONAL, v -> promptAddNetworkBlock());
    }

    private void promptAddNetworkBlock() {
        if (!unlocked()) return;
        final android.content.pm.PackageManager pm = getPackageManager();
        final java.util.Map<String, String> byDisplay = new java.util.LinkedHashMap<>();
        for (android.content.pm.ApplicationInfo ai : pm.getInstalledApplications(0)) {
            if (ai.packageName.equals(getPackageName())) continue;
            byDisplay.put(appLabel(pm, ai.packageName) + " (" + ai.packageName + ")", ai.packageName);
        }
        final java.util.List<String> suggestions = new java.util.ArrayList<>(byDisplay.keySet());
        java.util.Collections.sort(suggestions);
        final android.widget.AutoCompleteTextView input = autoCompleteOver("App name or package", suggestions);
        Ui.alertDialog(this)
                .setTitle("Cut off an app's network")
                .setMessage("Pick an installed app from the list, or type its exact package name.")
                .setView(input)
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Next", (d, w) -> {
                    String typed = input.getText().toString().trim();
                    String pkg = byDisplay.get(typed);
                    if (pkg == null) {
                        for (String p : byDisplay.values()) {
                            if (p.equalsIgnoreCase(typed)) {
                                pkg = p;
                                break;
                            }
                        }
                    }
                    if (pkg == null) {
                        for (java.util.Map.Entry<String, String> e : byDisplay.entrySet()) {
                            if (e.getKey().equalsIgnoreCase(typed)) {
                                pkg = e.getValue();
                                break;
                            }
                        }
                    }
                    if (pkg == null && !typed.isEmpty()) {
                        String needle = typed.toLowerCase();
                        String onlyMatch = null;
                        int matchCount = 0;
                        for (java.util.Map.Entry<String, String> e : byDisplay.entrySet()) {
                            if (e.getKey().toLowerCase().contains(needle)) {
                                matchCount++;
                                onlyMatch = e.getValue();
                            }
                        }
                        if (matchCount == 1) pkg = onlyMatch;
                    }
                    if (pkg == null) {
                        toast("Pick a real installed app from the list, or type its exact package name.");
                        return;
                    }
                    final String finalPkg = pkg;
                    final String label = appLabel(pm, finalPkg);
                    Ui.alertDialog(this)
                            .setTitle("Cut off \"" + label + "\"'s network entirely?")
                            .setMessage("The app keeps running and opening normally -- it just can't reach "
                                    + "anything, DNS included, until you add hostnames to its own allow list, "
                                    + "Pause it, or Remove it here.")
                            .setNegativeButton("Cancel", null)
                            .setPositiveButton("Block its network", (d2, w2) -> {
                                NetworkBlocklist.add(this, finalPkg);
                                Agent.addEvent(this, "local", "Master code on phone: cut off \"" + finalPkg + "\"'s network");
                                AgentService.requestSync();
                                build();
                            })
                            .show();
                })
                .show();
    }

    /** One blocked package's own hostname allow list -- the only exception to its network being
     * cut off entirely. Same bulk-textarea shape as DNS Hostname Allow, scoped to this one
     * package instead of the whole device. */
    private void buildPerAppAllowlistSection(LinearLayout root, String pkg) {
        String label = appLabel(getPackageManager(), pkg);
        LinearLayout card = Ui.card(this, root);
        card.addView(Ui.titleText(this, "Allow list for " + label));
        card.addView(Ui.body(this, pkg + " is network-blocked. Hostnames listed here (or any "
                + "subdomain of one) are let through just for this app -- nothing else on the device "
                + "is affected, and the device-wide DNS Hostname Allow list does NOT apply here. One "
                + "hostname per line. Saves here immediately and applies live.", true));
        android.widget.EditText box = new android.widget.EditText(this);
        box.setMinLines(6);
        box.setGravity(android.view.Gravity.TOP | android.view.Gravity.START);
        box.setTypeface(android.graphics.Typeface.MONOSPACE);
        box.setTextSize(12);
        StringBuilder text = new StringBuilder();
        for (String h : PerAppDnsAllowlist.get(this, pkg)) {
            if (text.length() > 0) text.append('\n');
            text.append(h);
        }
        box.setText(text.toString());
        Ui.add(card, box, 8);
        action(card, "Save", Ui.TONAL, v -> {
            if (!unlocked()) return;
            java.util.Set<String> typed = new java.util.LinkedHashSet<>();
            for (String line : box.getText().toString().split("\n")) {
                String t = line.trim();
                if (!t.isEmpty()) typed.add(t);
            }
            java.util.Set<String> accepted = DnsAllowlist.sanitize(typed);
            PerAppDnsAllowlist.setLocalFor(this, pkg, accepted);
            Agent.addEvent(this, "local", "Master code on phone: allow list for \"" + pkg + "\" updated ("
                    + accepted.size() + " host(s))");
            AgentService.requestSync();
            if (!typed.isEmpty() && accepted.size() < typed.size()) {
                toast("Only " + accepted.size() + " of " + typed.size() + " line(s) looked like plain hostnames and were kept.");
            } else {
                toast("Saved.");
            }
            build();
        });
    }

    /** Every DNS query and every TLS SNI hostname DnsFilterVpnService has actually seen, newest
     * first -- which app made it (by UID), whether it was blocked, and when. Read-only other than
     * Clear and Refresh; the log itself is written by the filter service as traffic happens, not
     * by anything here. */
    private void buildTrafficLogSection(LinearLayout root) {
        LinearLayout logCard = Ui.card(this, root);
        logCard.addView(Ui.titleText(this, "Traffic Log"));
        logCard.addView(Ui.body(this, "Every DNS lookup and every HTTPS connection's hostname the DNS "
                + "filter has seen, newest first, with the app that made it and whether it was blocked. "
                + "Only fills in while the DNS Hostname Block list is non-empty (that's what keeps the "
                + "filter running at all). A connection with no SNI line shown either wasn't HTTPS, or its "
                + "hostname couldn't be read from its first packet.", true));
        java.util.List<JSONObject> entries = TrafficLog.list(this);
        if (entries.isEmpty()) {
            logCard.addView(Ui.body(this, "Nothing logged yet.", true));
        }
        int shown = 0;
        for (JSONObject entry : entries) {
            if (shown >= 200) break;
            shown++;
            long time = entry.optLong("time", 0);
            String kind = entry.optString("kind", "");
            String host = entry.optString("host", "");
            String app = entry.optString("app", "");
            boolean blocked = entry.optBoolean("blocked", false);
            String when = android.text.format.DateFormat.format("MM/dd h:mm:ss a", time).toString();
            String kindLabel = TrafficLog.KIND_DNS.equals(kind) ? "DNS" : TrafficLog.KIND_NET.equals(kind) ? "NET" : "TLS";
            TextView t = Ui.body(this, when + "  [" + kindLabel + "]  " + (blocked ? "BLOCKED" : "allowed")
                    + "\n" + host + "\n" + app, false);
            t.setTextSize(12);
            if (blocked) t.setTextColor(Ui.th(this).error);
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.VERTICAL);
            row.addView(t);
            Ui.add(logCard, row, 10);
        }
        if (entries.size() > shown) {
            logCard.addView(Ui.body(this, "Showing the newest " + shown + " of " + entries.size() + ".", true));
        }
        action(logCard, "Refresh", Ui.OUTLINED, v -> build());
        action(logCard, "Clear log", Ui.OUTLINED, v -> {
            TrafficLog.clear(this);
            build();
        });
    }

    /** Every special/runtime permission this agent actually uses, with its current status and a way
     * to open the right Settings screen when it's off. */
    private void buildAppAccessSection(LinearLayout root) {
        LinearLayout accessCard = Ui.card(this, root);
        accessCard.addView(Ui.titleText(this, "Accessibility service"));
        boolean accessOn = Agent.accessibilityServiceOn(this);
        accessCard.addView(Ui.body(this, "Backs out of a blocked screen instantly, and doesn't leave it "
                + "sitting in recents the way the plain bounce does. "
                + (accessOn ? "Currently on. To stop it being turned off from Settings without going through "
                + "here, add Settings' own Accessibility screen to the blocked list (Blocking > Block "
                + "Apps/Screens), then use its Pause button whenever you need to get in and change something "
                + "yourself."
                : "Currently off -- turn it on under Settings > Accessibility, then come back here."), true));
        if (!accessOn) {
            action(accessCard, "Open Accessibility settings", Ui.OUTLINED, v -> {
                try {
                    startActivity(new Intent(android.provider.Settings.ACTION_ACCESSIBILITY_SETTINGS)
                            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                } catch (Exception e) {
                    // Some OEM builds don't resolve the specific Accessibility screen -- the plain
                    // Settings app always exists, so fall back to that rather than doing nothing.
                    try {
                        startActivity(new Intent(android.provider.Settings.ACTION_SETTINGS)
                                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                        toast("Opened Settings -- go to Accessibility from there.");
                    } catch (Exception e2) {
                        toast("Could not open Settings on this phone.");
                    }
                }
            });
        }

        LinearLayout usageCard = Ui.card(this, root);
        usageCard.addView(Ui.titleText(this, "Usage access"));
        boolean usageOn = Agent.usageAccessOn(this);
        usageCard.addView(Ui.body(this, usageOn
                ? "Currently on. Used by the blocklist's fallback detection and by the Settings menu's "
                + "\"Learn\" feature to see what screen was last open."
                : "Currently off -- turn it on under Settings > Apps > Special access > Usage access, then "
                + "come back here.", true));
        if (!usageOn) {
            action(usageCard, "Open Usage access settings", Ui.OUTLINED, v -> {
                try {
                    startActivity(new Intent(android.provider.Settings.ACTION_USAGE_ACCESS_SETTINGS)
                            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                } catch (Exception e) {
                    toast("Not available on this phone.");
                }
            });
        }

        buildMakerCard(root);
        LinearLayout batteryCard = Ui.card(this, root);
        batteryCard.addView(Ui.titleText(this, "Battery optimization"));
        android.os.PowerManager powerManager = (android.os.PowerManager) getSystemService(POWER_SERVICE);
        boolean batteryOk = powerManager != null && powerManager.isIgnoringBatteryOptimizations(getPackageName());
        batteryCard.addView(Ui.body(this, batteryOk
                ? "Currently exempt. The background check-in loop can keep running normally even with the screen off."
                : "Currently not exempt -- the phone's own battery manager could slow down check-ins. Exempt "
                + "this app for reliable background syncing.", true));
        if (!batteryOk) {
            action(batteryCard, "Request exemption", Ui.OUTLINED, v -> {
                try {
                    startActivity(new Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                            Uri.parse("package:" + getPackageName())));
                } catch (Exception e) {
                    toast("Not available on this phone.");
                }
            });
        }
    }

    /** Phones whose maker has an autostart list of its own (Xiaomi, Oppo, Vivo, OnePlus, Huawei, Asus). */
    private void buildMakerCard(LinearLayout root) {
        final Intent page = StayAlive.page(this);
        if (page == null) return;
        LinearLayout card = Ui.card(this, root);
        card.addView(Ui.titleText(this, "Keep LockGuard running"));
        card.addView(Ui.body(this, "This phone stops apps in the background. Switch LockGuard on in its autostart list.", true));
        action(card, "Open the list", Ui.OUTLINED, v -> {
            try {
                startActivity(page);
            } catch (Exception e) {
                toast("Not available on this phone.");
            }
        });
    }

    /** The full restrictions list, same ones the dashboard's own Permissions card has -- live
     * toggles here too (applyRestrictionOverride + requestSync), not read-only: a change here
     * reaches the dashboard on the next sync, same mirroring as the Apps list. Its own top-level
     * tile now (see buildSettingsHub), split out from the on-device access grants that used to
     * share a "Permissions" tile with it. A standalone phone's own equivalent is Overview ->
     * Phone settings -> Restrictions. */
    private void buildRestrictionsCard(LinearLayout root) {
        LinearLayout card = Ui.card(this, root);
        card.addView(Ui.titleText(this, "Restrictions"));
        if (Agent.standalone(this)) {
            card.addView(Ui.body(this, "Set from Overview -> Phone settings -> Restrictions on this phone.", true));
            return;
        }
        card.addView(Ui.body(this, "Locks on the phone's own settings, with the same names as on the dashboard. "
                + "A change here works at once and reaches the dashboard within a minute.", true));
        java.util.Set<String> active = Agent.getSet(this, "restrictions");
        java.util.Set<String> known = new java.util.HashSet<>(PolicyApplier.allRestrictionKeys());
        String[] titles = {"Recommended", "More", "Advanced (rarely needed)"};
        for (int g = 1; g <= (showAllRestrictions ? 3 : 2); g++) {
            LinearLayout groupCard = Ui.card(this, root);
            groupCard.addView(Ui.titleText(this, titles[g - 1]));
            for (String[] r : com.familymdm.agent.sitepolicy.RestrictionInfo.ALL) {
                if (Integer.parseInt(r[3]) != g || !known.contains(r[0])) continue;
                final String key = r[0];
                restrictionRow(groupCard, r[1], r[2], active.contains(key), on -> {
                    String err = PolicyApplier.applyRestrictionOverride(this, key, on);
                    if (err != null) toast(err);
                    else AgentService.requestSync();
                    build();
                });
            }
        }
        LinearLayout more = Ui.card(this, root);
        Ui.add(more, Ui.button(this, showAllRestrictions ? "Show fewer" : "Show all (advanced)", Ui.OUTLINED, v -> {
            showAllRestrictions = !showAllRestrictions;
            build();
        }), 0);
    }

    private boolean showAllRestrictions;

    /** A restriction: its name, one line on why it matters, and its switch. */
    private void restrictionRow(LinearLayout parent, String label, String why, boolean on, final java.util.function.Consumer<Boolean> change) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(android.view.Gravity.CENTER_VERTICAL);
        row.setPadding(0, Ui.dp(this, 8), 0, Ui.dp(this, 8));
        LinearLayout text = new LinearLayout(this);
        text.setOrientation(LinearLayout.VERTICAL);
        TextView t = Ui.titleText(this, label);
        t.setTextSize(15);
        text.addView(t);
        if (why != null && !why.isEmpty()) {
            TextView w = Ui.body(this, why, true);
            w.setTextSize(13);
            text.addView(w);
        }
        row.addView(text, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        Switch sw = Ui.toggle(this);
        sw.setChecked(on);
        sw.setOnCheckedChangeListener((b, checked) -> {
            if (checked != on && unlocked()) change.accept(checked);
        });
        row.addView(sw);
        Ui.add(parent, row, 0);
    }

    /** A labeled on/off row, same shape as LocalSettingsActivity's own toggle() helper. */
    private LinearLayout toggle(LinearLayout parent, String label, boolean on, final java.util.function.Consumer<Boolean> change) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setPadding(0, Ui.dp(this, 8), 0, Ui.dp(this, 8));
        TextView text = Ui.titleText(this, label);
        text.setTextSize(15);
        row.addView(text, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        Switch sw = Ui.toggle(this);
        sw.setChecked(on);
        sw.setOnCheckedChangeListener((b, checked) -> {
            if (checked != on && unlocked()) change.accept(checked);
        });
        row.addView(sw);
        Ui.add(parent, row, 0);
        return row;
    }

    /** "no_camera" -> "Block camera"; matches the same key format the dashboard's own Restrictions
     * card uses, just turned back into words here instead of carrying ~77 hand-written labels over
     * from there too. */
    private String humanizeRestriction(String key) {
        String s = key.startsWith("no_") ? key.substring(3) : key.startsWith("disallow_") ? key.substring(9) : key;
        String[] words = s.split("_");
        StringBuilder sb = new StringBuilder("Block ");
        for (int i = 0; i < words.length; i++) {
            if (words[i].isEmpty()) continue;
            if (i > 0) sb.append(' ');
            sb.append(Character.toUpperCase(words[i].charAt(0))).append(words[i].substring(1));
        }
        return sb.toString();
    }

    private void buildNetworkSection(LinearLayout root) {
        if (!Agent.standalone(this)) {
            LinearLayout syncCard = Ui.card(this, root);
            syncCard.addView(Ui.titleText(this, "Dashboard connection"));
            boolean syncPaused = Agent.syncPaused(this);
            syncCard.addView(Ui.body(this, syncPaused
                    ? "Paused: this phone stopped checking in with the dashboard to save battery. The settings it already had keep being enforced. The dashboard shows it as not connected, on purpose."
                    : "On: this phone checks in with the dashboard regularly.", true));
            if (syncPaused) {
                action(syncCard, "Resume dashboard connection", Ui.FILLED, v -> {
                    if (!unlocked()) return;
                    Agent.prefs(this).edit().putBoolean("syncPaused", false).apply();
                    Agent.addEvent(this, "local", "Master code on phone: resumed the dashboard connection");
                    AgentService.requestSync();
                    build();
                    toast("Resuming. Checking in with the dashboard now.");
                });
            } else {
                action(syncCard, "Pause dashboard connection", Ui.OUTLINED, v -> {
                    if (!unlocked()) return;
                    toast("Pausing...");
                    new Thread(() -> {
                        // One last call so the dashboard knows this was paused on purpose,
                        // before this phone stops checking in at all.
                        try {
                            JSONObject body = new JSONObject();
                            body.put("syncPaused", true);
                            Api.post(Agent.prefs(this).getString("server", "") + "/agent/sync", body,
                                    Agent.prefs(this).getString("token", ""));
                        } catch (Exception ignored) {
                        }
                        Agent.prefs(this).edit().putBoolean("syncPaused", true).apply();
                        Agent.addEvent(this, "local", "Master code on phone: paused the dashboard connection");
                        runOnUiThread(() -> {
                            build();
                            toast("Paused. This phone won't check in again until you resume it here.");
                        });
                    }).start();
                });
            }
        }

        LinearLayout net = Ui.card(this, root);
        net.addView(Ui.titleText(this, "Wi-Fi"));
        action(net, "Add a Wi-Fi network…", Ui.TONAL, v -> askWifi());
    }

    private void buildDeviceSection(LinearLayout root) {
        LinearLayout master = Ui.card(this, root);
        master.addView(Ui.titleText(this, "Master code"));
        master.addView(Ui.body(this, "Opens this screen and every other code prompt. Works here with no internet"
                + (Agent.standalone(this) ? "." : ", and reaches the dashboard on the next sync, same as from there.")
                + " Status: " + (Master.isSet(this) ? "set" : "not set") + ".", true));
        action(master, Master.isSet(this) ? "Change master code" : "Set master code", Ui.TONAL, v -> changeMaster());

        final boolean hidden = isAppIconHidden();
        LinearLayout icon = Ui.card(this, root);
        icon.addView(Ui.titleText(this, "App icon"));
        icon.addView(Ui.body(this, hidden
                ? "Hidden. Dial *#*#636#*#* on this phone to bring it back, or turn it back on here or from the dashboard."
                : "Visible, like any other app. Hiding it doesn't stop anything -- this phone keeps syncing with the dashboard and applying policy exactly the same either way.", true));
        action(icon, hidden ? "Show app icon" : "Hide app icon", hidden ? Ui.OUTLINED : Ui.TONAL, v -> {
            if (!unlocked()) return;
            try {
                String stored = Agent.prefs(this).getString("policy", "{}");
                JSONObject policy = new JSONObject(stored);
                boolean newValue = !hidden;
                policy.put("hideAppIcon", newValue);
                long rev = System.currentTimeMillis();
                Agent.prefs(this).edit()
                        .putString("policy", policy.toString())
                        .putLong("hideAppIconRev", rev)
                        .putBoolean("hideAppIconValue", newValue)
                        .apply();
                Agent.addEvent(this, "local", "Master code on phone: " + (newValue ? "hid" : "showed") + " the app icon");
                PolicyApplier.applyStored(this);
                AgentService.requestSync();
                build();
                toast(newValue ? "Hidden. Dial *#*#636#*#* to bring it back." : "Visible again.");
            } catch (Exception e) {
                toast("Could not change it: " + e.getMessage());
            }
        });

        LinearLayout device = Ui.card(this, root);
        device.addView(Ui.titleText(this, "Device"));
        action(device, "Reboot", Ui.TONAL, v -> confirm("Reboot the phone?", () -> run(() -> {
            Agent.dpm(this).reboot(Agent.admin(this));
            return "rebooting";
        })));
        // RULE: a phone with a dashboard is let go, or erased, from there only. No code typed on the phone does it: whoever finds out a short code would
        // be rid of LockGuard. A phone without a dashboard has no other place for it.
        if (Agent.standalone(this)) {
            action(device, "Stop managing (release)", Ui.OUTLINED, v -> confirm(
                    "Release this phone? All restrictions are removed.", () -> release(false)));
            action(device, "Stop managing and remove this app", Ui.OUTLINED, v -> confirm(
                    "Release this phone and uninstall the agent?", () -> release(true)));
            action(device, "Transfer device owner...", Ui.OUTLINED, v -> promptTransferOwner());
            action(device, "Erase everything (factory reset)", Ui.DANGER, v -> promptWipe());
        }

        LinearLayout emergency = Ui.card(this, root);
        emergency.addView(Ui.titleText(this, "Emergency unlock"));
        boolean euConfigured = EmergencyUnlock.isConfigured(this);
        emergency.addView(Ui.body(this, euConfigured
                ? "Set up: a file named \"" + EmergencyUnlock.fileName(this) + "\" with the right content, "
                        + "placed at " + emergencyUnlockDir() + ", clears every restriction while this app "
                        + "stays device owner -- nothing is lost, and everything reapplies the moment the "
                        + "file is removed again."
                : "Not set up. A phone-local escape hatch for when the dashboard and every on-phone control "
                        + "are both stuck: pick a file name and what it must say, and placing that file on "
                        + "the phone clears every restriction while this app stays device owner.", true));
        action(emergency, euConfigured ? "Change" : "Set up", Ui.TONAL, v -> askEmergencyUnlock());
        if (euConfigured) {
            action(emergency, "Remove", Ui.OUTLINED, v -> confirm("Remove the emergency unlock setup?", () -> {
                EmergencyUnlock.clear(this);
                Agent.addEvent(this, "local", "Master code on phone: removed the emergency unlock setup");
                build();
            }));
        }

        LinearLayout notif = Ui.card(this, root);
        notif.addView(Ui.titleText(this, "Notification text"));
        String notifTitle = Agent.prefs(this).getString("dnsFilterNotifTitle", "LockGuard filter");
        String notifText = Agent.prefs(this).getString("dnsFilterNotifText", "Keeping you safe");
        notif.addView(Ui.body(this, "The DNS filter's notification (required by Android for any running "
                + "foreground service -- it can't be hidden entirely) currently reads \"" + notifTitle + " / "
                + notifText + "\". Change the wording to whatever's wanted.", true));
        action(notif, "Change", Ui.TONAL, v -> askNotificationText());
    }

    private void askNotificationText() {
        final EditText title = Ui.field(this, "Title");
        title.setText(Agent.prefs(this).getString("dnsFilterNotifTitle", "LockGuard filter"));
        final EditText text = Ui.field(this, "Text");
        text.setText(Agent.prefs(this).getString("dnsFilterNotifText", "Keeping you safe"));
        Ui.alertDialog(this)
                .setTitle("Notification text")
                .setView(form(title, text))
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Save", (d, w) -> {
                    String t = title.getText().toString().trim();
                    String x = text.getText().toString().trim();
                    if (t.isEmpty() || x.isEmpty()) {
                        toast("Fill in both fields.");
                        return;
                    }
                    if (!unlocked()) return;
                    try {
                        String stored = Agent.prefs(this).getString("policy", "{}");
                        JSONObject policy = new JSONObject(stored);
                        policy.put("dnsFilterNotifTitle", t);
                        policy.put("dnsFilterNotifText", x);
                        long rev = System.currentTimeMillis();
                        Agent.prefs(this).edit()
                                .putString("policy", policy.toString())
                                .putLong("dnsFilterNotifTitleRev", rev)
                                .putString("dnsFilterNotifTitleValue", t)
                                .putLong("dnsFilterNotifTextRev", rev)
                                .putString("dnsFilterNotifTextValue", x)
                                .apply();
                        Agent.addEvent(this, "local", "Master code on phone: changed the DNS filter notification text");
                        PolicyApplier.applyStored(this);
                        build();
                        toast("Saved.");
                    } catch (Exception e) {
                        toast("Could not save: " + e.getMessage());
                    }
                })
                .show();
    }

    private String emergencyUnlockDir() {
        java.io.File dir = EmergencyUnlock.directory(this);
        return dir == null ? "this app's external files folder" : dir.getAbsolutePath();
    }

    private void askEmergencyUnlock() {
        final EditText name = Ui.field(this, "File name (e.g. unlock.txt)");
        final EditText content = Ui.field(this, "What the file must say");
        Ui.alertDialog(this)
                .setTitle("Emergency unlock")
                .setMessage("Saved as a one-way hash, not in plain text -- this screen can't show it back to "
                        + "you later. File goes at: " + emergencyUnlockDir())
                .setView(form(name, content))
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Save", (d, w) -> {
                    String n = name.getText().toString().trim();
                    String ct = content.getText().toString();
                    if (n.isEmpty() || ct.trim().isEmpty()) {
                        toast("Fill in both fields.");
                    } else if (unlocked()) {
                        EmergencyUnlock.configure(this, n, ct);
                        Agent.addEvent(this, "local", "Master code on phone: set up the emergency unlock");
                        build();
                        toast("Saved. Place the file at: " + emergencyUnlockDir());
                    }
                })
                .show();
    }

    /** Hands device-owner status to another admin app already installed on this phone --
     * e.g. the Lockdown app -- without a factory reset. Android's DevicePolicyManager supports
     * this directly (transferOwnership()); it only works between two apps that both declare
     * support for it, which is why Lockdown's device_admin.xml carries the same
     * &lt;support-transfer-ownership /&gt; tag this app's own does. */
    private void promptTransferOwner() {
        java.util.List<android.content.ComponentName> targets = new java.util.ArrayList<>();
        java.util.List<String> labels = new java.util.ArrayList<>();
        android.content.Intent probe = new android.content.Intent("android.app.action.DEVICE_ADMIN_ENABLED");
        for (android.content.pm.ResolveInfo ri : getPackageManager().queryBroadcastReceivers(probe, 0)) {
            String pkg = ri.activityInfo.packageName;
            if (pkg.equals(getPackageName())) continue;
            targets.add(new android.content.ComponentName(pkg, ri.activityInfo.name));
            labels.add(ri.loadLabel(getPackageManager()) + " (" + pkg + ")");
        }
        if (targets.isEmpty()) {
            toast("No other device admin app found on this phone.");
            return;
        }
        Ui.alertDialog(this)
                .setTitle("Transfer device owner to...")
                .setItems(labels.toArray(new String[0]), (d, which) -> confirmTransferOwner(targets.get(which), labels.get(which)))
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void confirmTransferOwner(android.content.ComponentName target, String label) {
        confirm("Make " + label + " the device owner instead of this app? This app loses device-owner control right away.", () -> {
            android.app.admin.DevicePolicyManager dpm = Agent.dpm(this);
            if (dpm.isAdminActive(target)) {
                doTransferOwnership(target);
                return;
            }
            pendingTransferTarget = target;
            android.content.Intent i = new android.content.Intent(android.app.admin.DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN);
            i.putExtra(android.app.admin.DevicePolicyManager.EXTRA_DEVICE_ADMIN, target);
            i.putExtra(android.app.admin.DevicePolicyManager.EXTRA_ADD_EXPLANATION,
                    "Needed before device owner can be transferred to " + target.getPackageName() + ".");
            try {
                startActivityForResult(i, REQUEST_ADD_ADMIN);
            } catch (Exception e) {
                pendingTransferTarget = null;
                toast("Could not open the activation screen: " + e.getMessage());
            }
        });
    }

    private void doTransferOwnership(android.content.ComponentName target) {
        run(() -> {
            PolicyApplier.transferOwnershipTo(this, target);
            build();
            return "transferred device owner to " + target.getPackageName();
        });
    }

    /** On or off, nothing in between -- see AdminActivity's buildKioskSection() callers. Same
     * homeScreenRev single-value tug-of-war as everything else on this screen: becomes the real
     * dashboard setting on the next sync, not a phone-local state the dashboard can't see. */
    private void setHomeScreen(boolean on) {
        try {
            String stored = Agent.prefs(this).getString("policy", "{}");
            JSONObject policy = new JSONObject(stored);
            policy.put("homeScreen", on);
            Agent.prefs(this).edit().putString("policy", policy.toString()).apply();
            Agent.prefs(this).edit()
                    .putLong("homeScreenRev", System.currentTimeMillis())
                    .putBoolean("homeScreenValue", on)
                    .apply();
            Agent.addEvent(this, "local", "Master code on phone: turned " + (on ? "on" : "off") + " home screen mode");
            PolicyApplier.applyStored(this);
            AgentService.requestSync();
        } catch (Exception e) {
            toast("Could not change it: " + e.getMessage());
        }
    }

    private boolean isAppIconHidden() {
        try {
            return new JSONObject(Agent.prefs(this).getString("policy", "{}")).optBoolean("hideAppIcon", false);
        } catch (Exception e) {
            return false;
        }
    }

    private boolean isKioskAdminHidden() {
        try {
            return new JSONObject(Agent.prefs(this).getString("policy", "{}")).optBoolean("hideKioskAdmin", false);
        } catch (Exception e) {
            return false;
        }
    }

    private void changeMaster() {
        final EditText input = Ui.field(this, "New master code (6 or more characters)");
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        LinearLayout box = form(input);
        Sheet dialog = Ui.alertDialog(this)
                .setTitle("Change master code")
                .setView(box)
                .create();
        Ui.add(box, Ui.button(this, "Save", Ui.FILLED, v -> {
            if (!unlocked()) return;
            String code = input.getText().toString();
            if (code.length() < 6) {
                toast("Must be at least 6 characters.");
                return;
            }
            try {
                Master.setLocal(this, code);
                // Marks this as the newer value so the dashboard adopts it on the next sync,
                // same single-value tug-of-war already used for Home screen mode and the app icon.
                Agent.prefs(this).edit().putLong("masterRev", System.currentTimeMillis()).apply();
                dialog.dismiss();
                if (!Agent.standalone(this)) AgentService.requestSync();
                build();
                toast("Master code changed.");
            } catch (Exception e) {
                toast("Could not change it: " + e.getMessage());
            }
        }), 16);
        Ui.add(box, Ui.button(this, "Cancel", Ui.OUTLINED, v -> dialog.dismiss()), 8);
        dialog.show();
    }

    private void refreshStatus() {
        long until = Agent.prefs(this).getLong("lockUntil", 0);
        status.setText("Screen lock: " + (Actions.hasScreenLock(this) ? "set" : "NOT set")
                + "\nPIN control: " + (Actions.pinControlActive(this) ? "ready" : "not active")
                + (until > System.currentTimeMillis() ? "\nTimed lock active" : "")
                + "\nChanges made here are sent to the dashboard when the phone is online.");
    }

    // ---------- helpers ----------
    private interface Job {
        String run() throws Exception;
    }

    private void run(final Job job) {
        try {
            String msg = job.run();
            Agent.addEvent(this, "local", "Master code on phone: " + msg);
            toast(msg);
        } catch (Exception e) {
            String m = e.getMessage() == null ? e.toString() : e.getMessage();
            Agent.addEvent(this, "error", "Master code on phone failed: " + m);
            toast("Failed: " + m);
        }
        refreshStatus();
    }

    private void confirm(String message, final Runnable ok) {
        Ui.alertDialog(this)
                .setMessage(message)
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Yes", (d, w) -> {
                    if (unlocked()) ok.run();
                })
                .show();
    }

    private LinearLayout form(EditText... fields) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        int pad = Ui.dp(this, 20);
        box.setPadding(pad, Ui.dp(this, 8), pad, 0);
        for (EditText f : fields) Ui.add(box, f, 8);
        return box;
    }

    private void askLock() {
        final EditText message = Ui.field(this, "Message shown on the phone (optional)");
        final EditText minutes = Ui.field(this, "Minutes (0 = just lock the screen)");
        minutes.setInputType(InputType.TYPE_CLASS_NUMBER);
        Ui.alertDialog(this)
                .setTitle("Lock with a message")
                .setView(form(message, minutes))
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Lock", (d, w) -> {
                    int m = 0;
                    try {
                        m = Math.min(480, Integer.parseInt(minutes.getText().toString().trim()));
                    } catch (NumberFormatException ignored) {
                    }
                    final int mins = m;
                    final String msg = message.getText().toString();
                    if (unlocked()) run(() -> Actions.lock(this, mins, msg));
                })
                .show();
    }

    private void askFreebrowse() {
        final EditText minutes = Ui.field(this, "Minutes");
        minutes.setInputType(InputType.TYPE_CLASS_NUMBER);
        minutes.setText("60");
        Ui.alertDialog(this)
                .setTitle("Browse freely for a while")
                .setMessage("Opens any site for a chosen time. Every new site visited is then held for approval, just like a newly installed app.")
                .setView(minutes)
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Start", (d, w) -> {
                    int m = 60;
                    try {
                        m = Math.max(5, Math.min(240, Integer.parseInt(minutes.getText().toString().trim())));
                    } catch (NumberFormatException ignored) {
                    }
                    final int mins = m;
                    if (unlocked()) {
                        PolicyApplier.startBrowseWindow(this, mins);
                        Agent.addEvent(this, "local", "Master code on phone: started free browsing for " + mins + " minutes");
                        toast("Browser can open any site for " + mins + " minutes.");
                    }
                })
                .show();
    }

    /** An AutoCompleteTextView that narrows `suggestions` by substring match anywhere, not just a prefix. */
    private android.widget.AutoCompleteTextView autoCompleteOver(String hint, final java.util.List<String> suggestions) {
        final android.widget.AutoCompleteTextView input = Ui.autoCompleteField(this, hint);
        input.setAdapter(new android.widget.ArrayAdapter<String>(this, android.R.layout.simple_dropdown_item_1line, suggestions) {
            @Override
            public android.widget.Filter getFilter() {
                return new android.widget.Filter() {
                    @Override
                    protected FilterResults performFiltering(CharSequence constraint) {
                        java.util.List<String> matches = new java.util.ArrayList<>();
                        String needle = constraint == null ? "" : constraint.toString().toLowerCase();
                        for (String s : suggestions) {
                            if (needle.isEmpty() || s.toLowerCase().contains(needle)) matches.add(s);
                        }
                        FilterResults results = new FilterResults();
                        results.values = matches;
                        results.count = matches.size();
                        return results;
                    }

                    @Override
                    @SuppressWarnings("unchecked")
                    protected void publishResults(CharSequence constraint, FilterResults results) {
                        clear();
                        if (results.values != null) addAll((java.util.List<String>) results.values);
                        notifyDataSetChanged();
                    }
                };
            }
        });
        return input;
    }

    private String appLabel(android.content.pm.PackageManager pm, String pkg) {
        try {
            return pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString();
        } catch (Exception e) {
            return pkg;
        }
    }

    private void promptAddBlockedComponent() {
        if (!unlocked()) return;
        final java.util.List<String> suggestions = new java.util.ArrayList<>(AppBlocklist.seen(this));
        java.util.Collections.sort(suggestions);
        final android.widget.AutoCompleteTextView input = autoCompleteOver("package/ClassName", suggestions);
        Ui.alertDialog(this)
                .setTitle("Add app/screen to block")
                .setMessage("The exact component, written as package/ClassName -- for example:\n\n"
                        + "com.google.android.gms/com.google.android.gms.googlesettings.ui.GoogleSettingsActivity")
                .setView(input)
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Add", (d, w) -> {
                    String v = input.getText().toString().trim();
                    if (!v.contains("/")) {
                        toast("Needs a package and class name, separated by /");
                        return;
                    }
                    AppBlocklist.add(this, v);
                    Agent.addEvent(this, "local", "Master code on phone: added \"" + v + "\" to the blocked list");
                    build();
                })
                .show();
    }

    private void promptAddWholeApp() {
        if (!unlocked()) return;
        final android.content.pm.PackageManager pm = getPackageManager();
        final java.util.Map<String, String> byDisplay = new java.util.LinkedHashMap<>();
        for (android.content.pm.ApplicationInfo ai : pm.getInstalledApplications(0)) {
            if (ai.packageName.equals(getPackageName())) continue;
            byDisplay.put(appLabel(pm, ai.packageName) + " (" + ai.packageName + ")", ai.packageName);
        }
        final java.util.List<String> suggestions = new java.util.ArrayList<>(byDisplay.keySet());
        java.util.Collections.sort(suggestions);
        final android.widget.AutoCompleteTextView input = autoCompleteOver("App name or package", suggestions);
        Ui.alertDialog(this)
                .setTitle("Block a whole app")
                .setMessage("Pick an installed app from the list, or type its exact package name.")
                .setView(input)
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Next", (d, w) -> {
                    // Matching is deliberately lenient here -- requiring the exact "Label (pkg)"
                    // suggestion string, with exact case and spacing, was rejecting real apps the
                    // person had clearly picked or typed correctly in every way that mattered.
                    String typed = input.getText().toString().trim();
                    String pkg = byDisplay.get(typed);
                    if (pkg == null) {
                        for (String p : byDisplay.values()) {
                            if (p.equalsIgnoreCase(typed)) {
                                pkg = p;
                                break;
                            }
                        }
                    }
                    if (pkg == null) {
                        for (java.util.Map.Entry<String, String> e : byDisplay.entrySet()) {
                            if (e.getKey().equalsIgnoreCase(typed)) {
                                pkg = e.getValue();
                                break;
                            }
                        }
                    }
                    if (pkg == null && !typed.isEmpty()) {
                        String needle = typed.toLowerCase();
                        String onlyMatch = null;
                        int matchCount = 0;
                        for (java.util.Map.Entry<String, String> e : byDisplay.entrySet()) {
                            if (e.getKey().toLowerCase().contains(needle)) {
                                matchCount++;
                                onlyMatch = e.getValue();
                            }
                        }
                        if (matchCount == 1) pkg = onlyMatch;
                    }
                    if (pkg == null) {
                        toast("Pick a real installed app from the list, or type its exact package name.");
                        return;
                    }
                    final String finalPkg = pkg;
                    final String label = appLabel(pm, finalPkg);
                    Ui.alertDialog(this)
                            .setTitle("Block \"" + label + "\" entirely?")
                            .setMessage("This hides the whole app at the Android level -- it won't open or run "
                                    + "at all until you Pause or Remove it here. If the phone or other apps "
                                    + "depend on it, parts of the phone could stop working until then.\n\n" + finalPkg)
                            .setNegativeButton("Cancel", null)
                            .setPositiveButton("Block it", (d2, w2) -> {
                                WholeAppBlocklist.add(this, finalPkg);
                                Agent.addEvent(this, "local", "Master code on phone: blocked the whole app \"" + finalPkg + "\"");
                                AgentService.requestSync();
                                toast("\"" + label + "\" is hidden now.");
                                build();
                            })
                            .show();
                })
                .show();
    }

    private void promptAddLearnedTarget(String category, String label) {
        if (!unlocked()) return;
        final java.util.List<String> suggestions = new java.util.ArrayList<>(AppBlocklist.seen(this));
        java.util.Collections.sort(suggestions);
        final android.widget.AutoCompleteTextView input = autoCompleteOver("package/ClassName", suggestions);
        Ui.alertDialog(this)
                .setTitle("Add the link for \"" + label + "\"")
                .setMessage("The exact component, written as package/ClassName.")
                .setView(input)
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Check", (d, w) -> {
                    String v = input.getText().toString().trim();
                    if (!v.contains("/")) {
                        toast("Needs a package and class name, separated by /");
                        return;
                    }
                    String pkg = v.substring(0, v.indexOf('/'));
                    String cls = v.substring(v.indexOf('/') + 1);
                    boolean exists;
                    try {
                        getPackageManager().getActivityInfo(new android.content.ComponentName(pkg, cls), 0);
                        exists = true;
                    } catch (Exception e) {
                        exists = false;
                    }
                    String msg = (exists
                            ? "Found it -- this screen exists on this phone.\n\n"
                            : "Android doesn't recognize this as an existing screen on this phone -- it could "
                            + "still work if it's just not exported, or it could be wrong.\n\n") + v;
                    Ui.alertDialog(this)
                            .setTitle(exists ? "Found it" : "Not found")
                            .setMessage(msg + "\n\nUse it as the link for \"" + label + "\" anyway?")
                            .setNegativeButton("Cancel", null)
                            .setPositiveButton("Save", (d2, w2) -> {
                                SettingsMenu.setLearnedTarget(this, category, v);
                                Agent.addEvent(this, "local", "Master code on phone: set the Settings menu link for \"" + label + "\" by hand");
                                toast("Saved. The Settings menu icon opens straight to it now.");
                                build();
                            })
                            .show();
                })
                .show();
    }

    private void promptNewAppPin(boolean turningOn) {
        final EditText one = Ui.field(this, "App PIN or password (4+ characters)");
        final EditText two = Ui.field(this, "Repeat it");
        one.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        two.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        Ui.alertDialog(this)
                .setTitle(turningOn ? "Choose an app PIN" : "Change the app PIN")
                .setMessage("This only locks LockGuard's own screen. It has nothing to do with the phone's own screen lock, and works even if the phone has none set.")
                .setView(form(one, two))
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Save", (d, w) -> {
                    final String a = one.getText().toString();
                    if (a.length() < 4 || !a.equals(two.getText().toString())) {
                        toast("Use at least 4 characters, typed the same twice.");
                        return;
                    }
                    try {
                        AppPin.set(this, a);
                        Agent.prefs(this).edit().putBoolean("appLock", true).apply();
                        Agent.addEvent(this, "local", "Master code on phone: " + (turningOn ? "turned on app lock" : "changed the app PIN"));
                        toast(turningOn ? "App lock on. It applies the next time LockGuard is opened." : "App PIN changed.");
                        build();
                    } catch (Exception e) {
                        toast("Could not save the PIN: " + e.getMessage());
                    }
                })
                .show();
    }

    private void askWifi() {
        final EditText ssid = Ui.field(this, "Network name");
        final EditText pass = Ui.field(this, "Password (empty for an open network)");
        Ui.alertDialog(this)
                .setTitle("Add a Wi-Fi network")
                .setView(form(ssid, pass))
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Add", (d, w) -> {
                    final String s = ssid.getText().toString().trim();
                    final String p = pass.getText().toString();
                    if (s.isEmpty()) {
                        toast("Enter the network name.");
                    } else if (unlocked()) {
                        run(() -> Actions.addWifi(this, s, p));
                    }
                })
                .show();
    }

    private void askPin() {
        final EditText input = Ui.field(this, "New PIN (4 to 16 digits)");
        input.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        Ui.alertDialog(this)
                .setTitle("Set screen lock PIN")
                .setView(form(input))
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Set", (d, w) -> {
                    final String pin = input.getText().toString().trim();
                    if (unlocked()) run(() -> Actions.setPin(this, pin));
                })
                .show();
    }

    private void activatePinControl() {
        KeyguardManager km = getSystemService(KeyguardManager.class);
        Intent i = km.createConfirmDeviceCredentialIntent("Activate PIN control", "Confirm the current screen lock once");
        if (i == null) {
            toast("Nothing to confirm.");
            return;
        }
        startActivityForResult(i, CONFIRM_CREDENTIAL);
    }

    private void promptWipe() {
        final EditText input = Ui.field(this, "Type ERASE to confirm");
        LinearLayout box = form(input);
        Sheet dialog = Ui.alertDialog(this)
                .setTitle("Erase everything?")
                .setMessage("This factory-resets the phone and cannot be undone.")
                .setView(box)
                .create();
        Ui.add(box, Ui.button(this, "Erase", Ui.DANGER, v -> {
            if (unlocked() && input.getText().toString().trim().equals("ERASE")) {
                dialog.dismiss();
                Agent.addEvent(this, "local", "Master code on phone: erasing the device");
                Agent.dpm(this).wipeData(0);
            } else {
                toast("Not erased. You must type ERASE.");
            }
        }), 16);
        Ui.add(box, Ui.button(this, "Cancel", Ui.OUTLINED, v -> dialog.dismiss()), 8);
        dialog.show();
    }

    private void release(boolean uninstall) {
        Agent.addEvent(this, "local", "Master code on phone: " + (uninstall ? "released and removing the agent" : "released"));
        stopService(new Intent(this, AgentService.class)); // first: a check-in after the release would look like a phone that is still managed
        AgentService.tellReleased(this);
        PolicyApplier.release(this);
        toast("Management removed.");
        if (uninstall) {
            try {
                startActivity(new Intent(Intent.ACTION_DELETE, Uri.parse("package:" + getPackageName())));
            } catch (Exception e) {
                toast("You can now uninstall LockGuard from Settings.");
            }
        }
        finish();
    }

    // ---------- apps: allow / block, remembered as overrides and sent to the dashboard ----------
    // Shared by both the Apps section's "Show / Hide Apps" and the Home screen mode section's
    // "Allowed Apps" -- same underlying override list (PolicyApplier feeds it into Kiosk's own
    // allowed set too), just two different doors into it.
    private void showAppsPicker(LinearLayout box, boolean kioskContext) {
        appsPickerKioskContext = kioskContext;
        try {
            appsPickerPackages = PolicyApplier.collectPackages(this);
        } catch (Exception e) {
            toast("Could not list apps: " + e.getMessage());
            return;
        }
        box.removeAllViews();
        final EditText search = Ui.field(this, "Search apps");
        search.setText(appsPickerQuery);
        Ui.add(box, search, 8);
        LinearLayout gridHolder = new LinearLayout(this);
        gridHolder.setOrientation(LinearLayout.VERTICAL);
        Ui.add(box, gridHolder, 8);
        search.addTextChangedListener(new android.text.TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int start, int count, int after) {}

            @Override
            public void onTextChanged(CharSequence s, int start, int before, int count) {}

            @Override
            public void afterTextChanged(android.text.Editable s) {
                appsPickerQuery = s.toString();
                renderAppsGrid(gridHolder);
            }
        });
        renderAppsGrid(gridHolder);
    }

    /** Three separate buckets -- Allowed, Blocked, Scheduled -- instead of one flat list with the
     * state buried in each tile's own small label underneath. */
    private void renderAppsGrid(LinearLayout gridHolder) {
        gridHolder.removeAllViews();
        android.content.pm.PackageManager pm = getPackageManager();
        JSONObject overrides = Agent.getOverrides(this);
        java.util.Set<String> hardBlocked = WholeAppBlocklist.list(this);
        JSONObject schedules = null;
        try {
            schedules = new JSONObject(Agent.prefs(this).getString("policy", "{}")).optJSONObject("schedules");
        } catch (Exception ignored) {
        }
        String needle = appsPickerQuery.trim().toLowerCase();

        android.widget.GridLayout allowedGrid = Ui.tileGrid(this);
        android.widget.GridLayout blockedGrid = Ui.tileGrid(this);
        android.widget.GridLayout scheduledGrid = Ui.tileGrid(this);

        for (int i = 0; i < appsPickerPackages.length(); i++) {
            JSONObject a = appsPickerPackages.optJSONObject(i);
            if (a == null) continue;
            final String pkg = a.optString("p", "");
            if (pkg.equals(getPackageName())) continue; // never offer to allow/block the agent itself here
            final String label = a.optString("l", pkg);
            if (!Fuzzy.hit(needle, label + " " + pkg.replace('.', ' '))) continue; // similar names count too

            // Outside Home screen mode, "allowed" just means "not blocked" -- true for almost
            // everything by default, which is correct there (nothing is hidden unless you hide it).
            // Inside Home screen mode's own "Allowed Apps" picker, that same default was wrong: an
            // app only ever shows up on the actual kiosk launcher if it's explicitly in the allowed
            // set, so defaulting everything else to "allowed" here showed apps as allowed that the
            // real home screen would never display, and vice versa -- exactly the "allowed apps
            // aren't on the screen, blocked ones are" confusion. Reflect Kiosk's real allowed set
            // instead, in this context only.
            String state;
            if (a.optBoolean("h")) state = "hidden";
            else if (appsPickerKioskContext) state = Kiosk.allowedNow(this).contains(pkg) ? "allowed" : "blocked";
            else state = overrides.has(pkg) && overrides.optString(pkg).equals("block") ? "blocked" : "allowed";
            if (hardBlocked.contains(pkg)) state = "hard blocked";
            boolean scheduled = schedules != null && schedules.has(pkg);
            final String finalState = state;

            android.widget.GridLayout target = scheduled ? scheduledGrid
                    : (state.equals("blocked") || state.equals("hard blocked") || state.equals("hidden")) ? blockedGrid
                    : allowedGrid;
            Ui.addTile(target, Ui.appTile(this, label + "\n(" + state + ")", appIcon(pm, pkg), 72,
                    v -> promptAppMode(gridHolder, pkg, label, finalState)));
        }

        addAppsBucket(gridHolder, "Allowed Apps", allowedGrid);
        addAppsBucket(gridHolder, "Blocked Apps", blockedGrid);
        addAppsBucket(gridHolder, "Scheduled Apps", scheduledGrid);
    }

    private void addAppsBucket(LinearLayout gridHolder, String title, android.widget.GridLayout grid) {
        if (grid.getChildCount() == 0) return;
        Ui.add(gridHolder, Ui.titleText(this, title), 12);
        Ui.add(gridHolder, grid, 4);
    }

    /** pm.getApplicationIcon() alone throws for an app this agent has hidden (setApplicationHidden) --
     * it's still really installed, just excluded from PackageManager's default, visible-apps-only
     * queries, so the icon still has to be fetched by looking it up with MATCH_UNINSTALLED_PACKAGES
     * first. Being hidden elsewhere is no reason for its icon to disappear from this picker too. */
    private android.graphics.drawable.Drawable appIcon(android.content.pm.PackageManager pm, String pkg) {
        try {
            return pm.getApplicationIcon(pkg);
        } catch (Exception e) {
            try {
                android.content.pm.ApplicationInfo ai = pm.getApplicationInfo(pkg, android.content.pm.PackageManager.MATCH_UNINSTALLED_PACKAGES);
                return pm.getApplicationIcon(ai);
            } catch (Exception e2) {
                return null;
            }
        }
    }

    /** A row-tile list, like the Lock section's own, instead of a plain AlertDialog item list --
     * besides looking consistent, this sidesteps the OEM's own (unthemed) list-item text color
     * that a plain setItems() list used instead of this app's own colors. Allow is left out when
     * the app is already allowed -- re-offering the state it's already in was just confusing. */
    private void promptAppMode(LinearLayout gridHolder, String pkg, String label, String state) {
        if (!unlocked()) return;
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        int sidePad = Ui.dp(this, 4);
        box.setPadding(sidePad, Ui.dp(this, 8), sidePad, 0);

        Sheet dialog = Ui.alertDialog(this)
                .setTitle(label)
                .setMessage(pkg)
                .setView(box)
                .create();

        boolean alreadyAllowed = state.equals("allowed");
        boolean hardBlocked = state.equals("hard blocked");
        if (!alreadyAllowed) {
            Ui.add(box, Ui.rowTile(this, "Allow", R.drawable.ic_apps_tile, v -> {
                dialog.dismiss();
                // A hard-blocked app is hidden at the Android level (WholeAppBlocklist), a
                // completely different, global mechanism from the regular allow/block override --
                // setting the override alone (what this used to do unconditionally) left the app
                // still hidden with no visible reason why. Un-hiding it is available from either
                // context now, same as hiding it in the first place only ever required Home screen
                // mode: that asymmetry was the actual bug, not a missing confirmation step.
                if (hardBlocked) WholeAppBlocklist.remove(this, pkg);
                Requests.clearLocal(this, pkg);
                setApp(gridHolder, pkg, "allow");
            }), 0);
            // Allowed for a while, then blocked again by the phone itself (Requests.checkAppsUntil), even with no internet.
            Ui.add(box, Ui.rowTile(this, "Allow for a while", R.drawable.ic_schedule_tile, v -> {
                dialog.dismiss();
                Requests.pickTimeNoAlways(this, minutes -> {
                    if (hardBlocked) WholeAppBlocklist.remove(this, pkg);
                    setApp(gridHolder, pkg, "allow");
                    Requests.allowLocallyFor(this, pkg, minutes);
                    toast("\"" + label + "\" is allowed for " + Requests.words(minutes) + ", then blocked again.");
                });
            }), 8);
        }
        Ui.add(box, Ui.rowTile(this, "Block", R.drawable.ic_remove_tile, v -> {
            dialog.dismiss();
            // The plain (soft) block always happens -- still installed, can keep running in the
            // background. Home screen mode is the only context where going further (hiding the
            // whole app so it can't run at all) is worth asking about separately.
            Requests.clearLocal(this, pkg);
            setApp(gridHolder, pkg, "block");
            if (appsPickerKioskContext) promptHardBlockUpgrade(gridHolder, pkg, label);
        }), alreadyAllowed ? 0 : 8);
        Ui.add(box, Ui.rowTile(this, "Schedule", R.drawable.ic_schedule_tile, v -> {
            dialog.dismiss();
            promptSchedule(gridHolder, pkg, label);
        }), 8);
        if (canUninstall(pkg)) {
            Ui.add(box, Ui.rowTile(this, "Uninstall", R.drawable.ic_remove_tile, v -> {
                dialog.dismiss();
                confirmUninstall(gridHolder, pkg, label);
            }), 8);
        }
        Ui.add(box, Ui.button(this, "Cancel", Ui.OUTLINED, v -> dialog.dismiss()), 16);

        dialog.show();
    }

    /** Only reached from Home screen mode's "Allowed Apps" picker, right after the plain block
     * above already applied -- offers to go one step further: the same OS-level hide as "Block
     * whole app", so it can't run at all instead of just staying out of Home screen mode. */
    private void promptHardBlockUpgrade(LinearLayout gridHolder, String pkg, String label) {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        int sidePad = Ui.dp(this, 4);
        box.setPadding(sidePad, Ui.dp(this, 8), sidePad, 0);

        Sheet dialog = Ui.alertDialog(this)
                .setTitle("Hard block \"" + label + "\" too?")
                .setMessage("It's already blocked from Home screen mode and can still run in the background, like "
                        + "any other not-allowed app. Hard Block goes further: hides the whole app at the Android "
                        + "level so it can't run at all, until it's paused or removed from Blocking > Block Whole Apps.")
                .setView(box)
                .create();

        final boolean noNet = NetworkBlocklist.list(this).contains(pkg);
        Ui.add(box, Ui.rowTile(this, noNet ? "Give it internet again" : "No internet (it opens, but cannot go online)", R.drawable.ic_wifi_tile, v -> {
            dialog.dismiss();
            if (noNet) NetworkBlocklist.remove(this, pkg); else NetworkBlocklist.add(this, pkg);
            Agent.addEvent(this, "local", "Master code on phone: " + (noNet ? "internet back for " : "no internet for ") + pkg);
            AgentService.requestSync();
            toast("\"" + label + "\" " + (noNet ? "can use the internet again." : "has no internet now."));
            renderAppsGrid(gridHolder);
        }), 0);
        Ui.add(box, Ui.rowTile(this, "Hard Block", R.drawable.ic_remove_tile, v -> {
            dialog.dismiss();
            WholeAppBlocklist.add(this, pkg);
            Agent.addEvent(this, "local", "Master code on phone: blocked the whole app \"" + pkg + "\" (hard block, from the apps picker)");
            toast("\"" + label + "\" is hidden now.");
            renderAppsGrid(gridHolder);
        }), 0);
        Ui.add(box, Ui.button(this, "Cancel", Ui.OUTLINED, v -> dialog.dismiss()), 16);

        dialog.show();
    }

    private boolean validTime(String s) {
        if (!s.matches("\\d{1,2}:\\d{2}")) return false;
        try {
            String[] p = s.split(":");
            int h = Integer.parseInt(p[0]), m = Integer.parseInt(p[1]);
            return h >= 0 && h < 24 && m >= 0 && m < 60;
        } catch (Exception e) {
            return false;
        }
    }

    /** A simple every-day time window, stored the same way the dashboard's own per-app schedules
     * are (policy.schedules[pkg] = {days, from, to} -- see PolicyApplier.withinSchedule()), just
     * mutated locally and re-applied right away the same way turning on Home screen mode here does. */
    private void promptSchedule(LinearLayout gridHolder, String pkg, String label) {
        if (!unlocked()) return;
        final EditText from = Ui.field(this, "Allowed from (HH:MM, 24h)");
        final EditText to = Ui.field(this, "Allowed until (HH:MM, 24h)");
        LinearLayout box = form(from, to);
        Sheet dialog = Ui.alertDialog(this)
                .setTitle("Schedule \"" + label + "\"")
                .setMessage("Only allowed to open during this window, every day. Outside it, this behaves the same as a plain block.")
                .setView(box)
                .create();
        Ui.add(box, Ui.button(this, "Save", Ui.FILLED, v -> {
            String f = from.getText().toString().trim();
            String t = to.getText().toString().trim();
            if (!validTime(f) || !validTime(t)) {
                toast("Use HH:MM, 24-hour, for both times.");
                return;
            }
            try {
                JSONObject policy = new JSONObject(Agent.prefs(this).getString("policy", "{}"));
                JSONObject schedules = policy.optJSONObject("schedules");
                if (schedules == null) {
                    schedules = new JSONObject();
                    policy.put("schedules", schedules);
                }
                JSONObject sched = new JSONObject();
                sched.put("from", f);
                sched.put("to", t);
                JSONArray days = new JSONArray();
                for (int day = 0; day < 7; day++) days.put(day);
                sched.put("days", days);
                schedules.put(pkg, sched);
                Agent.prefs(this).edit().putString("policy", policy.toString()).apply();
                Agent.addEvent(this, "local", "Master code on phone: scheduled \"" + pkg + "\" for " + f + "-" + t + " every day");
                PolicyApplier.applyStored(this);
                AgentService.requestSync();
                toast("Scheduled. Allowed " + f + "-" + t + " every day.");
                dialog.dismiss();
                renderAppsGrid(gridHolder);
            } catch (Exception e) {
                toast("Could not save the schedule: " + e.getMessage());
            }
        }), 16);
        Ui.add(box, Ui.button(this, "Cancel", Ui.OUTLINED, v -> dialog.dismiss()), 8);
        dialog.show();
    }

    private void setApp(LinearLayout gridHolder, String pkg, String mode) {
        String err = PolicyApplier.applyOverride(this, pkg, mode);
        if (err != null) toast(err);
        else AgentService.requestSync();
        try {
            appsPickerPackages = PolicyApplier.collectPackages(this);
        } catch (Exception ignored) {
        }
        renderAppsGrid(gridHolder);
    }

    // ---------- APK install ----------
    private void pickApk() {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType("*/*");
        i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/vnd.android.package-archive", "application/octet-stream"});
        try {
            startActivityForResult(i, PICK_APK);
        } catch (Exception e) {
            toast("No file picker available on this phone.");
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == CONFIRM_CREDENTIAL) {
            toast(resultCode == RESULT_OK ? "PIN control activated." : "Not confirmed.");
            refreshStatus();
            return;
        }
        if (requestCode == REQUEST_ADD_ADMIN) {
            android.content.ComponentName target = pendingTransferTarget;
            pendingTransferTarget = null;
            if (resultCode == RESULT_OK && target != null) {
                doTransferOwnership(target);
            } else {
                toast("Activation was not completed.");
            }
            return;
        }
        if (requestCode != PICK_APK || resultCode != RESULT_OK || data == null || data.getData() == null) return;
        final Uri uri = data.getData();
        toast("Installing...");
        new Thread(() -> {
            String error = null;
            try (InputStream in = getContentResolver().openInputStream(uri)) {
                if (in == null) throw new Exception("could not open the file");
                Installer.installFromStream(this, in);
                Agent.addEvent(this, "local", "Master code on phone: installing an APK");
            } catch (Exception e) {
                error = e.toString();
            }
            final String err = error;
            runOnUiThread(() -> {
                if (err != null) toast("Install failed: " + err);
            });
        }).start();
    }
}
