package com.familymdm.agent;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.widget.GridLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Toast;

import java.io.InputStream;

/**
 * Everything on the phone that doesn't need the master code -- installing an app with a one-time
 * code, and checking/applying app updates -- so whoever's holding the phone doesn't need to find
 * the administrator for either.
 */
public class UserActivity extends Activity {
    private static final int PICK_APK = 1;
    private static final int REQUEST_CODE_ENTRY = 2;
    private static final int REQUEST_STORE_CODE = 3;
    private static final int REQUEST_HELD_CODE = 4;
    private static final long PICK_WINDOW_MS = 5 * 60 * 1000;

    private boolean showingUpdates;
    private boolean updatesChecking;
    private String updatesError;
    private java.util.List<PlayUpdates.UpdateInfo> updatesList;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        build();
    }

    private void build() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        int pad = Ui.dp(this, 16);
        root.setPadding(pad, pad, pad, pad);
        Ui.add(root, Ui.banner(this, "User"), 0);

        if (showingUpdates) {
            buildUpdatesSection(root);
        } else {
            buildMenu(root);
            buildWhatParentSees(root);
        }

        ScrollView scroll = new ScrollView(this);
        scroll.addView(root);
        setContentView(scroll);
    }

    /** Whether the administrator left this button on (see the dashboard's "Phone menu" switches). Shown unless switched off. */
    private boolean menuOn(String key) {
        try {
            org.json.JSONObject menu = new org.json.JSONObject(Agent.prefs(this).getString("policy", "{}")).optJSONObject("userMenu");
            return menu == null || menu.optBoolean(key, true);
        } catch (Exception e) {
            return true;
        }
    }

    /**
     * "What your parent can see": every kind of monitoring that is on, in plain words, so nothing is
     * secret from the person holding the phone (read from the phone's own settings).
     */
    private void buildWhatParentSees(LinearLayout root) {
        java.util.List<String> lines = new java.util.ArrayList<>();
        android.content.SharedPreferences p = Agent.prefs(this);
        org.json.JSONObject pol;
        try {
            pol = new org.json.JSONObject(p.getString("policy", "{}"));
        } catch (Exception e) {
            pol = new org.json.JSONObject();
        }
        if (Monitor.on(this)) lines.add("Worrying words in chats (bullying, sexual, self-harm, drugs) are sent to your parent, with the sentence.");
        if (p.getBoolean("recordSearches", false)) lines.add("What you search for in Google, YouTube and browsers.");
        if (p.getBoolean("recordVideos", false)) lines.add("The names of the YouTube videos you watch.");
        if (p.getBoolean("nudityAlerts", false)) lines.add("That a new photo may show nudity, and when it was saved. Never the photo itself.");
        if (pol.optBoolean("recordSites", false)) lines.add("Which websites this phone opens.");
        if (pol.optInt("locationEvery", 0) > 0) lines.add("Where the phone is, every " + pol.optInt("locationEvery", 0) + " minutes.");
        if (p.getBoolean("callLog", false)) lines.add("Who you call and who calls you.");
        if (p.getBoolean("textLog", false)) lines.add(p.getBoolean("textContent", false) ? "Your text messages, with what they say." : "Who you text with (not what the texts say).");
        if (p.getBoolean("reportContacts", false)) lines.add("The contacts on this phone.");
        if (android.os.Build.VERSION.SDK_INT >= 30 && Agent.accessibilityServiceOn(this)) lines.add("A picture of the screen, if your parent asks for one (the phone tells you when it happens).");
        lines.add("Which apps are used, and for how long.");
        LinearLayout card = Ui.card(this, root);
        card.addView(Ui.titleText(this, "What your parent can see"));
        for (String l : lines) Ui.add(card, Ui.body(this, "•  " + l, false), 6);
    }

    /** The list of things the person holding the phone can do or ask for, without any code. */
    private void buildMenu(LinearLayout root) {
        boolean online = !Agent.standalone(this) && Agent.prefs(this).getString("token", null) != null;
        int n = 0;
        if (online && menuOn("sos")) {
            Ui.add(root, Ui.rowTile(this, "I need help", "Tell the administrator right away", R.drawable.ic_bell_tile, v -> Ui.alertDialog(this)
                    .setTitle("Ask for help?")
                    .setMessage("This tells the administrator right away and sends where the phone is. In an emergency, call the emergency number.")
                    .setNegativeButton("Cancel", null)
                    .setPositiveButton("Send", (d, w) -> {
                        Whereabouts.sos(this);
                        toast("Sent. Your location follows as soon as the phone finds it.");
                    })
                    .show()), n++ == 0 ? 16 : 8);
        }
        if (online && menuOn("checkin")) {
            Ui.add(root, Ui.rowTile(this, "Check in", "Tell them where I am", R.drawable.ic_pin_tile, v -> {
                Whereabouts.checkIn(this);
                toast("Checking in. Your location is on its way.");
            }), n++ == 0 ? 16 : 8);
        }
        if (online && menuOn("site")) {
            Ui.add(root, Ui.rowTile(this, "Request a site or video", "Ask to open a website or a video", R.drawable.ic_browser_tile, v -> promptSiteRequest()), n++ == 0 ? 16 : 8);
        }
        if (online && Chores.any(this)) {
            Ui.add(root, Ui.rowTile(this, "I did a chore", "Earn extra screen time", R.drawable.ic_apps_tile, v -> Chores.ask(this, false)), n++ == 0 ? 16 : 8);
        }
        if (online && menuOn("app")) {
            Ui.add(root, Ui.rowTile(this, "Request a blocked app", "Ask to use an app that is blocked", R.drawable.ic_apps_tile, v -> promptAppRequest()), n++ == 0 ? 16 : 8);
        }
        if (menuOn("store")) {
            String hint = "Ask to open it for a while";
            if (StoreAccess.open(this)) {
                int left = StoreAccess.minutesLeft(this);
                hint = left < 0 ? "Open for now" : "Open for " + left + " more min";
            }
            Ui.add(root, Ui.rowTile(this, "Open Google Play Store", hint, R.drawable.ic_bag_tile, v -> openStore(online)), n++ == 0 ? 16 : 8);
        }
        if (menuOn("message")) {
            Ui.add(root, Ui.rowTile(this, "Message the administrator", "Write to them", R.drawable.ic_message_tile, v -> promptMessage(online)), n++ == 0 ? 16 : 8);
        }
        if (menuOn("install")) {
            Ui.add(root, Ui.rowTile(this, "Install an app from a file", "Needs a code from the administrator", R.drawable.ic_device_tile, v -> promptInstallCode()), n++ == 0 ? 16 : 8);
        }
        // App files LockGuard caught when an app tried to install them: each one can be installed with a one-time code.
        int heldCount = HeldInstalls.list(this).length();
        if (heldCount > 0) {
            Ui.add(root, Ui.rowTile(this, "Apps waiting for a code", heldCount + (heldCount == 1 ? " app was" : " apps were") + " stopped from installing", R.drawable.ic_device_tile, v -> showHeld()), n++ == 0 ? 16 : 8);
        }
        if (menuOn("updates")) {
            Ui.add(root, Ui.rowTile(this, "App updates", "Update the apps on this phone", R.drawable.ic_update_tile, v -> {
                showingUpdates = true;
                build();
            }), n++ == 0 ? 16 : 8);
        }
        if (UnlockCode.isSet(this) && (UnlockCode.may(this, "apps") || UnlockCode.may(this, "store") || UnlockCode.may(this, "sites"))) {
            Ui.add(root, Ui.rowTile(this, "I have a code", "Open a blocked app, site or the Play Store for a while", R.drawable.ic_lock_tile, v -> codeMenu()), n++ == 0 ? 16 : 8);
        }        if (FilterGuard.wanted(this)) {
            Ui.add(root, Ui.rowTile(this, "Fix my internet", "Sites or apps not loading? Restart the filter", R.drawable.ic_wifi_tile, v -> {
                FilterGuard.restart(this);
                toast("Restarting the filter. Try again in a few seconds.");
            }), n++ == 0 ? 16 : 8);
        }
        if (online) {
            Ui.add(root, Ui.rowTile(this, "Refresh", "Check in with the dashboard now", R.drawable.ic_wifi_tile, v -> {
                AgentService.requestSync();
                toast("Checking in...");
            }), n++ == 0 ? 16 : 8);
        }
        if (n == 0) {
            LinearLayout card = Ui.card(this, root);
            card.addView(Ui.body(this, "Nothing to do here right now.", true));
        }
    }

    /** "I have a code" (the user code, not the administrator's): what to open, then how long, then the code. */
    private void codeMenu() {
        java.util.List<String> labels = new java.util.ArrayList<>();
        java.util.List<Runnable> acts = new java.util.ArrayList<>();
        if (UnlockCode.may(this, "apps")) {
            labels.add("A blocked app");
            acts.add(this::codeApp);
        }
        if (UnlockCode.may(this, "sites")) {
            labels.add("A website");
            acts.add(this::codeSite);
        }
        if (UnlockCode.may(this, "store") && StoreAccess.hidden(this) && !StoreAccess.open(this)) {
            labels.add("The Google Play Store");
            acts.add(() -> UnlockCode.ask(this, "Open the Play Store", (code, minutes) -> UnlockCode.openStore(this, code, minutes), this::build));
        }
        if (labels.isEmpty()) {
            toast("Nothing to open with a code right now.");
            return;
        }
        Ui.alertDialog(this)
                .setTitle("Open with a code")
                .setItems(labels.toArray(new String[0]), (d, which) -> acts.get(which).run())
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void codeSite() {
        final android.widget.EditText input = Ui.field(this, "Site address");
        Ui.alertDialog(this)
                .setTitle("Which website?")
                .setView(input)
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Next", (d, w) -> {
                    String site = input.getText().toString().trim();
                    if (site.isEmpty() || site.contains(" ") || !site.contains(".")) {
                        toast("That does not look like a site address.");
                        return;
                    }
                    String url = site.contains("://") ? site : "https://" + site;
                    String why = UnlockCode.siteRefusal(this, url);
                    if (why != null) {
                        toast(why);
                        return;
                    }
                    UnlockCode.ask(this, "Open " + com.familymdm.agent.sitepolicy.SitePolicy.hostOf(url), (code, minutes) -> UnlockCode.openSite(this, code, url, "domain", minutes), null);
                })
                .show();
    }

    private void codeApp() {
        final java.util.List<String> pkgs = new java.util.ArrayList<>();
        final java.util.List<String> labels = new java.util.ArrayList<>();
        android.content.pm.PackageManager pm = getPackageManager();
        for (String pkg : new java.util.TreeSet<>(Agent.getSet(this, "hidden"))) {
            String label = pkg;
            try {
                label = pm.getApplicationInfo(pkg, android.content.pm.PackageManager.MATCH_UNINSTALLED_PACKAGES).loadLabel(pm).toString();
            } catch (Exception ignored) {
            }
            if (label.equals(pkg) || pkg.equals(StoreAccess.PKG)) continue;
            pkgs.add(pkg);
            labels.add(label);
        }
        if (pkgs.isEmpty()) {
            toast("No apps are blocked on this phone.");
            return;
        }
        Ui.alertDialog(this)
                .setTitle("Which app?")
                .setItems(labels.toArray(new String[0]), (d, which) -> UnlockCode.ask(this, "Open " + labels.get(which),
                        (code, minutes) -> UnlockCode.openApp(this, code, pkgs.get(which), minutes), this::build))
                .setNegativeButton("Cancel", null)
                .show();
    }
    private void promptSiteRequest() {
        final android.widget.EditText input = Ui.field(this, "Site or YouTube link");
        Ui.alertDialog(this)
                .setTitle("Request a site or video")
                .setMessage("Type the site you would like. The administrator sees your request and decides.")
                .setView(input)
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Send", (d, w) -> {
                    String site = input.getText().toString().trim();
                    if (site.isEmpty() || site.contains(" ") || !site.contains(".")) {
                        toast("That does not look like a site address.");
                        return;
                    }
                    Requests.pickTime(this, site, minutes -> {
                        Agent.addSiteRequest(this, site.contains("://") ? site : "https://" + site, null, minutes);
                        AgentService.requestSync();
                        toast("Sent" + (minutes > 0 ? " (for " + Requests.words(minutes) + ")" : "") + ". You get a notification when your parent answers.");
                    });
                })
                .show();
    }

    /** The apps on this phone that are blocked right now, as a grid of their icons and names. */
    private void promptAppRequest() {
        final java.util.List<String> pkgs = new java.util.ArrayList<>();
        final java.util.List<String> labels = new java.util.ArrayList<>();
        final java.util.List<android.graphics.drawable.Drawable> icons = new java.util.ArrayList<>();
        android.content.pm.PackageManager pm = getPackageManager();
        for (String pkg : new java.util.TreeSet<>(Agent.getSet(this, "hidden"))) {
            String label = pkg;
            android.graphics.drawable.Drawable icon = null;
            try {
                android.content.pm.ApplicationInfo ai = pm.getApplicationInfo(pkg, android.content.pm.PackageManager.MATCH_UNINSTALLED_PACKAGES);
                label = ai.loadLabel(pm).toString();
                icon = ai.loadIcon(pm);
            } catch (Exception ignored) {
            }
            if (label.equals(pkg) && !pkg.equals(StoreAccess.PKG)) continue; // a nameless system part: not something to ask for
            pkgs.add(pkg);
            labels.add(label);
            icons.add(icon);
        }
        if (pkgs.isEmpty()) {
            toast("No apps are blocked on this phone.");
            return;
        }
        final android.app.AlertDialog[] dialog = new android.app.AlertDialog[1];
        android.widget.GridLayout grid = Ui.tileGrid(this);
        grid.setColumnCount(3);
        for (int i = 0; i < pkgs.size(); i++) {
            final int which = i;
            Ui.addTile(grid, Ui.appTile(this, labels.get(i), icons.get(i), 64, v -> {
                dialog[0].dismiss();
                Requests.pickTime(this, labels.get(which), minutes -> {
                    Agent.addAppRequest(this, "app", pkgs.get(which), labels.get(which), minutes);
                    AgentService.requestSync();
                    toast("Sent" + (minutes > 0 ? " (for " + Requests.words(minutes) + ")" : "") + ". " + labels.get(which) + " appears once it is approved; you get a notification.");
                });
            }));
        }
        android.widget.ScrollView scroll = new android.widget.ScrollView(this);
        scroll.setPadding(Ui.dp(this, 12), 0, Ui.dp(this, 12), Ui.dp(this, 8));
        scroll.addView(grid);
        dialog[0] = Ui.alertDialog(this)
                .setTitle("Which app would you like?")
                .setView(scroll)
                .setNegativeButton("Cancel", null)
                .create();
        dialog[0].show();
    }

    private void openStore(boolean online) {
        if (StoreAccess.open(this) || !StoreAccess.hidden(this)) {
            if (!StoreAccess.launch(this)) toast("The Play Store is not available on this phone.");
            return;
        }
        android.app.AlertDialog.Builder b = Ui.alertDialog(this)
                .setTitle("The Play Store is closed")
                .setMessage(online ? "Ask the administrator to open it for a while, or enter a code if you were given one." : "Enter the code to open it for a while.")
                .setNegativeButton("Cancel", null)
                .setPositiveButton("I have a code", (d, w) -> startActivityForResult(new Intent(this, CodeEntryActivity.class)
                        .putExtra(CodeEntryActivity.EXTRA_TITLE, "Open the Play Store")
                        .putExtra(CodeEntryActivity.EXTRA_SUBTITLE, "Enter the code you were given.")
                        .putExtra(CodeEntryActivity.EXTRA_BUTTON, "Open"), REQUEST_STORE_CODE));
        if (online) {
            b.setNeutralButton("Ask", (d, w) -> {
                Agent.addAppRequest(this, "store", null, null);
                AgentService.requestSync();
                toast("Sent. It opens once the administrator approves.");
            });
        }
        b.show();
    }

    private void promptMessage(final boolean online) {
        final android.widget.EditText input = Ui.field(this, "Message");
        Ui.alertDialog(this)
                .setTitle("Message the administrator")
                .setView(input)
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Send", (d, w) -> {
                    String text = input.getText().toString().trim();
                    if (text.isEmpty()) return;
                    AdminMessages.add(this, text, null); // kept on the phone for the Administrator screen
                    if (online) {
                        Agent.addMessage(this, text); // and sent to the dashboard
                        AgentService.requestSync();
                    }
                    toast(online ? "Sent." : "Saved for the administrator.");
                })
                .show();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (!showingUpdates) build(); // the Play Store row shows the time left
    }

    private void buildUpdatesSection(LinearLayout root) {
        Ui.add(root, Ui.rowTile(this, "Back", R.drawable.ic_apps_tile, v -> {
            showingUpdates = false;
            build();
        }), 0);

        LinearLayout card = Ui.card(this, root);
        card.addView(Ui.titleText(this, "Updates"));
        card.addView(Ui.body(this, "Checks only the apps already on this phone that aren't blocked, "
                + "plus whatever Waze, Google Maps, and Android Auto need to keep working -- never "
                + "the whole Play Store. Nothing else becomes installable.", true));
        if (updatesError != null) card.addView(Ui.body(this, updatesError, true));

        Ui.add(card, Ui.button(this, updatesChecking ? "Checking..." : "Check for updates", Ui.TONAL, v -> {
            if (updatesChecking) return;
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
        }), 8);

        if (updatesList != null) {
            if (updatesList.isEmpty()) card.addView(Ui.body(this, "Everything checked is already up to date.", true));
            for (PlayUpdates.UpdateInfo u : updatesList) {
                final String pkg = u.getPkg();
                final String label = u.getLabel();
                Ui.add(root, Ui.rowTile(this, label + "\nbuild " + u.getInstalledVersion() + " -> " + u.getAvailableVersion(),
                        R.drawable.ic_update_tile, v -> {
                            toast("Updating " + label + "...");
                            PlayUpdates.updateOne(this, pkg, (msg, error) -> runOnUiThread(() -> {
                                if (error != null) {
                                    toast(Updater.tryLater("couldn't update " + label, error));
                                    return;
                                }
                                Agent.addEvent(this, "local", msg);
                                toast(msg);
                                updatesList = null;
                                build();
                            }));
                        }), 8);
            }
        }
    }

    private void toast(String s) {
        Toast.makeText(this, s, Toast.LENGTH_LONG).show();
    }

    private String heldPicked;

    /** Every app file that was stopped from installing: pick one, then enter a one-time install code (or remove it). */
    private void showHeld() {
        final org.json.JSONArray l = HeldInstalls.list(this);
        if (l.length() == 0) {
            toast("No apps are waiting.");
            return;
        }
        String[] items = new String[l.length()];
        for (int i = 0; i < l.length(); i++) items[i] = HeldInstalls.describe(l.optJSONObject(i));
        new android.app.AlertDialog.Builder(this)
                .setTitle("Apps waiting for a code")
                .setItems(items, (d, which) -> {
                    final org.json.JSONObject o = l.optJSONObject(which);
                    new android.app.AlertDialog.Builder(this)
                            .setTitle(o.optString("label"))
                            .setMessage(HeldInstalls.describe(o) + "\n\nYour parent was asked and can approve it from their dashboard. Or enter a one-time install code from a parent or the administrator.")
                            .setPositiveButton("Enter code", (d2, w) -> {
                                heldPicked = o.optString("id");
                                startActivityForResult(new Intent(this, CodeEntryActivity.class)
                                        .putExtra(CodeEntryActivity.EXTRA_TITLE, "Install " + o.optString("label"))
                                        .putExtra(CodeEntryActivity.EXTRA_SUBTITLE, "Enter the one-time install code you were given.")
                                        .putExtra(CodeEntryActivity.EXTRA_BUTTON, "Install"), REQUEST_HELD_CODE);
                            })
                            .setNeutralButton("Remove", (d2, w) -> {
                                HeldInstalls.drop(this, o.optString("id"));
                                toast("Removed.");
                                build();
                            })
                            .setNegativeButton("Cancel", null)
                            .show();
                })
                .setNegativeButton("Close", null)
                .show();
    }

    private void promptInstallCode() {
        startActivityForResult(new Intent(this, CodeEntryActivity.class)
                .putExtra(CodeEntryActivity.EXTRA_TITLE, "Install an App")
                .putExtra(CodeEntryActivity.EXTRA_SUBTITLE, Agent.standalone(this)
                        ? "Enter the code, then pick the APK file from this phone."
                        : "Ask the administrator for a code to install this, then pick the APK file from this phone.")
                .putExtra(CodeEntryActivity.EXTRA_BUTTON, "Submit"), REQUEST_CODE_ENTRY);
    }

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
        if (requestCode == REQUEST_STORE_CODE) {
            if (resultCode == RESULT_OK && data != null) {
                String code = data.getStringExtra(CodeEntryActivity.EXTRA_CODE);
                CodeRedeem.redeemTimed(this, "playstore", code == null ? "" : code.trim(), (err, minutes) -> {
                    if (err != null) {
                        toast(err);
                        return;
                    }
                    final int mins = minutes;
                    new Thread(() -> {
                        StoreAccess.start(this, mins, "a code on the phone");
                        runOnUiThread(() -> {
                            toast("The Play Store is open for " + mins + " minutes.");
                            build();
                            StoreAccess.launch(this);
                        });
                    }).start();
                });
            }
            return;
        }
        if (requestCode == REQUEST_HELD_CODE) {
            if (resultCode == RESULT_OK && data != null && heldPicked != null) {
                final String id = heldPicked;
                String code = data.getStringExtra(CodeEntryActivity.EXTRA_CODE);
                CodeRedeem.redeem(this, "install", code == null ? "" : code.trim(), err -> {
                    if (err != null) {
                        toast(err);
                        return;
                    }
                    toast("Installing...");
                    new Thread(() -> {
                        String msg;
                        try {
                            msg = HeldInstalls.install(this, id);
                        } catch (Exception e) {
                            msg = "Install failed: " + e.getMessage();
                        }
                        final String shown = msg;
                        runOnUiThread(() -> {
                            toast(shown);
                            build();
                        });
                    }).start();
                });
            }
            return;
        }
        if (requestCode == REQUEST_CODE_ENTRY) {
            if (resultCode == RESULT_OK && data != null) {
                String code = data.getStringExtra(CodeEntryActivity.EXTRA_CODE);
                CodeRedeem.redeem(this, "install", code == null ? "" : code.trim(), err -> {
                    if (err != null) {
                        toast(err);
                    } else {
                        Agent.prefs(this).edit().putLong("installUntil", System.currentTimeMillis() + PICK_WINDOW_MS).apply();
                        pickApk();
                    }
                });
            }
            return;
        }
        if (requestCode != PICK_APK || resultCode != RESULT_OK || data == null || data.getData() == null) return;
        if (System.currentTimeMillis() > Agent.prefs(this).getLong("installUntil", 0)) {
            toast("The install code window has expired. Ask for a new code.");
            return;
        }
        final android.net.Uri uri = data.getData();
        toast("Installing...");
        new Thread(() -> {
            String error = null;
            try (InputStream in = getContentResolver().openInputStream(uri)) {
                if (in == null) throw new Exception("could not open the file");
                Installer.installFromStream(this, in);
                Agent.prefs(this).edit().putLong("installUntil", 0).apply();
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
