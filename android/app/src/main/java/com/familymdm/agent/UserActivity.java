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
    /** The Updates page (its own row under Apps, and the button on Home): LockGuard itself, then every app with a newer version. */
    private boolean updatesPage;
    private boolean updatesChecking;
    private String updatesError;
    private java.util.List<PlayUpdates.UpdateInfo> updatesList;

    static final String EXTRA_TAB = "tab";
    static final String EXTRA_DO = "do";
    /** "ask" (requests and help) or "apps" (updates and installing). */
    private String tab = "ask";
    /** Apps this screen started updating (shown with a moving bar until done). */

    /** "Updating now" (any app being installed, with its icon), refreshed every 2 seconds while the Apps screen is open. */
    private LinearLayout updatingBox;
    private final android.os.Handler tick = new android.os.Handler(android.os.Looper.getMainLooper());
    private final Runnable refreshUpdating = new Runnable() {
        @Override
        public void run() {
            if (updatingBox != null) UpdateWatch.fill(UserActivity.this, updatingBox);
            tick.postDelayed(this, 2000);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if ("apps".equals(getIntent().getStringExtra(EXTRA_TAB))) { // the Apps screen is its own
            startActivity(MyAppsActivity.open(this));
            overridePendingTransition(0, 0);
            finish();
            return;
        }
        if ("updates".equals(getIntent().getStringExtra(EXTRA_DO))) {
            tab = "apps";
            showingUpdates = true;
            updatesPage = true;
        }
        build();
        // Started from a card on the Home screen: go straight to that action.
        String act = getIntent().getStringExtra(EXTRA_DO);
        if ("time".equals(act)) askTime();
        else if ("site".equals(act)) promptSiteRequest();
        else if ("app".equals(act)) promptAppRequest();
        else if ("code".equals(act)) codeMenu();
        else if ("file".equals(act)) promptInstallCode();
        else if ("held".equals(act)) showHeld();
        else if ("message".equals(act)) promptMessage(!Agent.standalone(this) && Agent.prefs(this).getString("token", null) != null);
    }

    private void build() {
        updatingBox = null;
        updatesHeadTitle = null;
        updatesAllButton = null;
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        int pad = Ui.dp(this, 20);
        root.setPadding(pad, Ui.dp(this, 12), pad, pad);
        Ui.add(root, Ui.banner(this, updatesPage ? "Updates" : "apps".equals(tab) ? "Apps" : "Ask"), 0);

        if (showingUpdates) {
            buildUpdatesSection(root);
        } else {
            buildMenu(root);
            }
        Ui.setScreen(this, root, "apps".equals(tab) ? Ui.NAV_APPS : Ui.NAV_ASK);
    }

    /** Whether the administrator left this button on (see the dashboard's "Phone menu" switches). "help" is off unless switched on. */
    static boolean menuOn(android.content.Context c, String key) {
        // A phone without a dashboard has nobody to ask: there codes are the only way, so they always show.
        if ("codes".equals(key) && Agent.standalone(c)) return true;
        boolean byDefault = !"help".equals(key) && !"codes".equals(key);
        try {
            org.json.JSONObject menu = new org.json.JSONObject(Agent.prefs(c).getString("policy", "{}")).optJSONObject("userMenu");
            return menu == null ? byDefault : menu.optBoolean(key, byDefault);
        } catch (Exception e) {
            return byDefault;
        }
    }

    private boolean menuOn(String key) {
        return menuOn(this, key);
    }
    /**
     * "What your parent can see": every kind of monitoring that is on, in plain words, so nothing is
     * secret from the person holding the phone (read from the phone's own settings).
     */
    @SuppressWarnings("unused") // taken off the Ask screen 2026-12-14 at the user's request; kept in case it comes back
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

    /** One box for anything, quick choices under it, and below them what was asked and what the parent said. */
    private void buildMenu(LinearLayout root) {
        final boolean online = !Agent.standalone(this) && Agent.prefs(this).getString("token", null) != null;
        if (online && menuOn("help")) {
            Ui.add(root, Ui.alertRow(this, "I need help", "Tells your parent now, with where you are", R.drawable.ic_bell_tile, v -> Ui.alertDialog(this)
                    .setTitle("Ask for help?")
                    .setMessage("This tells your parent right away and sends where the phone is. In an emergency, call the emergency number.")
                    .setNegativeButton("Cancel", null)
                    .setPositiveButton("Send", (d, w) -> {
                        Whereabouts.sos(this);
                        toast("Sent. Your location follows as soon as the phone finds it.");
                    })
                    .show()), 12);
        }
        if (menuOn("message") || online) {
            final LinearLayout sheet = Ui.card(this, root);
            sheet.setPadding(Ui.dp(this, 20), Ui.dp(this, 16), Ui.dp(this, 12), Ui.dp(this, 12));
            final android.widget.EditText box = Ui.field(this, online ? "Write to your parent. An app, a website, more time…" : "Write a note for the administrator");
            box.setBackground(null);
            box.setPadding(0, 0, Ui.dp(this, 8), 0);
            box.setSingleLine(false);
            box.setMinLines(2);
            box.setGravity(android.view.Gravity.TOP);
            box.setTextSize(17);
            box.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_FLAG_MULTI_LINE | android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
            if (draft != null) box.setText(draft);
            Ui.add(sheet, box, 0);
            asking = box;
            android.widget.ImageView go = Ui.icon(this, R.drawable.ic_send, Ui.th(this).onAccent);
            go.setPadding(Ui.dp(this, 11), Ui.dp(this, 11), Ui.dp(this, 11), Ui.dp(this, 11));
            go.setContentDescription("Send");
            go.setBackground(new android.graphics.drawable.RippleDrawable(android.content.res.ColorStateList.valueOf(Ui.ripple(this)), Ui.shape(Ui.th(this).accent, Ui.dp(this, 23), 0, 0), null));
            LinearLayout.LayoutParams gl = new LinearLayout.LayoutParams(Ui.dp(this, 46), Ui.dp(this, 46));
            gl.gravity = android.view.Gravity.END;
            sheet.addView(go, gl);
            go.setOnClickListener(v -> {
                String text = box.getText().toString().trim();
                if (text.isEmpty()) {
                    toast("Write what you need first.");
                    return;
                }
                draft = null;
                box.setText("");
                send(text, online);
                build();
            });
        }

        // The usual ones, one tap each.
        java.util.List<android.view.View> quick = new java.util.ArrayList<>();
        if (online && menuOn("app")) quick.add(Ui.rowTile(this, "Open an app", R.drawable.ic_apps_tile, v -> promptAppRequest()));
        if (online && menuOn("site")) quick.add(Ui.rowTile(this, "Open a website or video", R.drawable.ic_browser_tile, v -> promptSiteRequest()));
        if (online) quick.add(Ui.rowTile(this, "More screen time", R.drawable.ic_schedule_tile, v -> askTime()));
        if (menuOn("store")) {
            int left = StoreAccess.open(this) ? StoreAccess.minutesLeft(this) : 0;
            quick.add(Ui.rowTile(this, "Play Store", !StoreAccess.open(this) ? null : left < 0 ? "Open now" : "Open, " + left + " min left", R.drawable.ic_bag_tile, v -> openStore(online)));
        }
        if (online && Chores.any(this)) quick.add(Ui.rowTile(this, "I did a chore", R.drawable.ic_star_line, v -> Chores.ask(this, false)));
        if (online && menuOn("checkin")) quick.add(Ui.rowTile(this, "Send where I am", R.drawable.ic_pin_tile, v -> {
            Whereabouts.checkIn(this);
            toast("Checking in. Your location is on its way.");
        }));
        for (android.view.View q : quick) Ui.add(root, q, 12);

        // Every kind of code in one place, when the parent switched codes on (dashboard: Phone settings, Phone menu). The parent's own screens are the Parent tab.
        if (menuOn("codes")) {
            java.util.List<android.view.View> codes = new java.util.ArrayList<>();
            if (StoreAccess.hidden(this) && !StoreAccess.open(this)) codes.add(chip("Play Store", v -> startActivityForResult(new Intent(this, CodeEntryActivity.class)
                    .putExtra(CodeEntryActivity.EXTRA_TITLE, "Open the Play Store")
                    .putExtra(CodeEntryActivity.EXTRA_SUBTITLE, "Any code you were given works here.")
                    .putExtra(CodeEntryActivity.EXTRA_BUTTON, "Open"), REQUEST_STORE_CODE)));
            if (UnlockCode.isSet(this) && UnlockCode.may(this, "apps")) codes.add(chip("A blocked app", v -> codeApp()));
            if (UnlockCode.siteCodesPossible(this)) codes.add(chip("A website", v -> codeSite()));
            int held = HeldInstalls.list(this).length();
            if (held > 0) codes.add(chip(held == 1 ? "A waiting app" : held + " waiting apps", v -> showHeld()));
            if (!codes.isEmpty()) {
                Ui.add(root, Ui.sectionLabel(this, "Open with a code"), 32);
                Ui.add(root, Ui.wrapRow(this, codes), 10);
            }
        }

        org.json.JSONArray log = AskLog.list(this);
        if (log.length() > 0) {
            Ui.add(root, Ui.sectionLabel(this, "Your requests"), 28);
            for (int i = 0; i < log.length() && i < 12; i++) if (log.optJSONObject(i) != null) Ui.add(root, DayView.askLine(this, log.optJSONObject(i)), 10);
        }
    }

    private void askTime() {
        Agent.addAppRequest(this, "time", null, null);
        AgentService.requestSync();
        toast("Asked for more time. You get a notification with the answer.");
        build();
    }

    private android.widget.EditText asking;
    /** What was being written when the screen was drawn again (coming back from another app). */
    private String draft;

    private android.view.View chip(String label, android.view.View.OnClickListener l) {
        android.widget.Button b = Ui.button(this, label, Ui.TONAL, l);
        b.setTextSize(14);
        b.setMinHeight(Ui.dp(this, 42));
        b.setMinimumHeight(Ui.dp(this, 42));
        b.setMinWidth(0);
        b.setMinimumWidth(0);
        b.setPadding(Ui.dp(this, 16), 0, Ui.dp(this, 16), 0);
        return b;
    }

    /** Written in their own words: a site address, a blocked app's name, more time or the Play Store become a request the parent answers with one tap; anything else is a message. */
    private void send(String text, boolean online) {
        if (!online) {
            AdminMessages.add(this, text, null);
            toast("Saved for the administrator.");
            return;
        }
        String low = text.toLowerCase(java.util.Locale.ROOT);
        java.util.regex.Matcher site = java.util.regex.Pattern.compile("(?:https?://)?((?:[a-z0-9-]+\\.)+[a-z]{2,24}(?:/\\S*)?)", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(text);
        String what = null;
        if (menuOn("site") && site.find()) {
            Agent.addSiteRequest(this, "https://" + site.group(1), text.length() > site.group().length() + 3 ? text : null, 0);
            what = site.group(1);
        }
        if (what == null && menuOn("app")) {
            String best = null, bestPkg = null;
            for (String pkg : Agent.getSet(this, "hidden")) {
                String l = MyAppsActivity.labelOf(getPackageManager(), pkg);
                if (l == null || l.length() < 3 || (best != null && l.length() <= best.length())) continue;
                if (java.util.regex.Pattern.compile("(?<![a-z0-9])" + java.util.regex.Pattern.quote(l.toLowerCase(java.util.Locale.ROOT)) + "(?![a-z0-9])").matcher(low).find()) {
                    best = l;
                    bestPkg = pkg;
                }
            }
            if (best != null) {
                Agent.addAppRequest(this, StoreAccess.PKG.equals(bestPkg) ? "store" : "app", StoreAccess.PKG.equals(bestPkg) ? null : bestPkg, StoreAccess.PKG.equals(bestPkg) ? null : best, 0);
                Agent.prefs(this).edit().putLong("askedApp." + bestPkg, System.currentTimeMillis()).apply();
                what = best;
            }
        }
        if (what == null && java.util.regex.Pattern.compile("\\b(more|extra|another)\\b.{0,20}\\b(time|min|minutes|hour|hours)\\b|\\bplay store\\b").matcher(low).find()) {
            boolean store = low.contains("play store");
            Agent.addAppRequest(this, store ? "store" : "time", null, null);
            what = store ? "the Play Store" : "more time";
        }
        // Their own words go along, unless the request already says it all.
        if (what == null || text.split("\\s+").length > 4) {
            AdminMessages.add(this, text, null);
            Agent.addMessage(this, text);
        }
        AgentService.requestSync();
        toast(what == null ? "Sent to your parent." : "Asked for " + what + ". You get a notification with the answer.");
    }

    /** "I have a code" (the user code, not the administrator's): what to open, then how long, then the code. */
    private void codeMenu() {
        java.util.List<String> labels = new java.util.ArrayList<>();
        java.util.List<Runnable> acts = new java.util.ArrayList<>();
        if (UnlockCode.may(this, "apps")) {
            labels.add("A blocked app");
            acts.add(this::codeApp);
        }
        if (UnlockCode.siteCodesPossible(this)) {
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
                    String why = UnlockCode.adultRefusal(this, url);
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
        LinearLayout form = new LinearLayout(this);
        form.setOrientation(LinearLayout.VERTICAL);
        final android.widget.EditText input = Ui.field(this, "e.g. wikipedia.org or a YouTube link");
        input.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_URI);
        form.addView(input);
        final android.widget.TextView error = Ui.body(this, "", false);
        error.setTextColor(Ui.th(this).error);
        error.setTextSize(13);
        error.setVisibility(android.view.View.GONE);
        Ui.add(form, error, 6);
        final int[] chosen = {60};
        Ui.add(form, Requests.timeChips(this, chosen), 16);
        Ui.alertDialog(this)
                .setIcon(R.drawable.ic_browser_tile)
                .setTitle("Ask for a site or video")
                .setMessage("Your parent gets your request and you get a notification with the answer.")
                .setView(form)
                .setAutoDismiss(false)
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Send request", (d, w) -> {
                    String site = input.getText().toString().trim();
                    if (site.isEmpty() || site.contains(" ") || !site.contains(".")) {
                        error.setText(site.isEmpty() ? "Type the address first." : "That doesn't look like a site address.");
                        error.setVisibility(android.view.View.VISIBLE);
                        return;
                    }
                    int minutes = Requests.minutesOf(chosen[0]);
                    Agent.addSiteRequest(this, site.contains("://") ? site : "https://" + site, null, minutes);
                    AgentService.requestSync();
                    d.dismiss();
                    toast("Sent" + (minutes > 0 ? " (for " + Requests.words(minutes) + ")" : "") + ". You get a notification when your parent answers.");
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
        final Sheet[] dialog = new Sheet[1];
        android.widget.GridLayout grid = Ui.tileGrid(this);
        grid.setColumnCount(3);
        for (int i = 0; i < pkgs.size(); i++) {
            final int which = i;
            Ui.addTile(grid, Ui.appTile(this, labels.get(i) + (MyAppsActivity.asked(this, pkgs.get(i)) ? " (asked)" : ""), icons.get(i), 64, v -> {
                dialog[0].dismiss();
                if (MyAppsActivity.asked(this, pkgs.get(which))) {
                    toast("You already asked for " + labels.get(which) + ". Waiting for your parent's answer.");
                    return;
                }
                Requests.pickTime(this, labels.get(which), minutes -> {
                    Agent.addAppRequest(this, "app", pkgs.get(which), labels.get(which), minutes);
                    AgentService.requestSync();
                    Agent.prefs(this).edit().putLong("askedApp." + pkgs.get(which), System.currentTimeMillis()).apply();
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
        if (online && !menuOn("codes")) {
            Ui.alertDialog(this)
                    .setTitle("The Play Store is closed")
                    .setMessage("Your parent can open it for a while, or update an app for you.")
                    .setNegativeButton("Cancel", null)
                    .setPositiveButton("Ask", (d, w) -> askStoreFor())
                    .show();
            return;
        }
        Sheet.Builder b = Ui.alertDialog(this)
                .setTitle("The Play Store is closed")
                .setMessage(online ? "Ask your parent to open it for a while, or enter a code if you were given one." : "Enter the code to open it for a while.")
                .setNegativeButton("Cancel", null)
                .setPositiveButton("I have a code", (d, w) -> startActivityForResult(new Intent(this, CodeEntryActivity.class)
                        .putExtra(CodeEntryActivity.EXTRA_TITLE, "Open the Play Store")
                        .putExtra(CodeEntryActivity.EXTRA_SUBTITLE, "Enter the code you were given.")
                        .putExtra(CodeEntryActivity.EXTRA_BUTTON, "Open"), REQUEST_STORE_CODE));
        if (online) {
            b.setNeutralButton("Ask", (d, w) -> askStoreFor());
        }
        b.show();
    }

    /** Asking for the Play Store: to update one app (picked from the phone's apps, with their icons), or for something else. */
    private void askStoreFor() {
        final android.content.pm.PackageManager pm = getPackageManager();
        final java.util.List<android.content.pm.ApplicationInfo> apps = new java.util.ArrayList<>();
        for (android.content.pm.ApplicationInfo ai : pm.getInstalledApplications(0)) {
            if ((ai.flags & android.content.pm.ApplicationInfo.FLAG_SYSTEM) != 0 && (ai.flags & android.content.pm.ApplicationInfo.FLAG_UPDATED_SYSTEM_APP) == 0) continue;
            if (ai.packageName.equals(getPackageName()) || pm.getLaunchIntentForPackage(ai.packageName) == null) continue;
            apps.add(ai);
        }
        java.util.Collections.sort(apps, (x, y) -> x.loadLabel(pm).toString().compareToIgnoreCase(y.loadLabel(pm).toString()));
        final java.util.List<String> labels = new java.util.ArrayList<>();
        labels.add("Something else (not an update)");
        for (android.content.pm.ApplicationInfo ai : apps) labels.add(ai.loadLabel(pm).toString());
        android.widget.ArrayAdapter<String> adapter = new android.widget.ArrayAdapter<String>(this, android.R.layout.select_dialog_item, android.R.id.text1, labels) {
            @Override
            public android.view.View getView(int pos, android.view.View convert, android.view.ViewGroup parent) {
                android.view.View v = super.getView(pos, convert, parent);
                android.widget.TextView tv = v.findViewById(android.R.id.text1);
                android.graphics.drawable.Drawable icon = pos == 0 ? null : apps.get(pos - 1).loadIcon(pm);
                if (icon != null) icon.setBounds(0, 0, Ui.dp(getContext(), 36), Ui.dp(getContext(), 36));
                tv.setCompoundDrawables(icon, null, null, null);
                tv.setCompoundDrawablePadding(Ui.dp(getContext(), 14));
                return v;
            }
        };
        Ui.alertDialog(this)
                .setTitle("Which app do you want to update?")
                .setAdapter(adapter, (d, which) -> {
                    if (which == 0) Agent.addAppRequest(this, "store", null, null);
                    else Agent.addAppRequest(this, "store", apps.get(which - 1).packageName, labels.get(which), 15);
                    AgentService.requestSync();
                    toast(which == 0 ? "Sent. It opens once your parent approves." : "Sent. Your parent can update " + labels.get(which) + " for you, or open the Play Store for it.");
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void promptMessage(final boolean online) {
        final android.widget.EditText input = Ui.field(this, "Message");
        Ui.alertDialog(this)
                .setTitle("Message your parent")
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
        if (!showingUpdates) {
            if (asking != null && asking.getText().length() > 0) draft = asking.getText().toString();
            build(); // the Play Store row shows the time left, and answers may have come
        }
        tick.removeCallbacks(refreshUpdating);
        tick.postDelayed(refreshUpdating, 2000);
        UpdateQueue.listen(queueChanged);
        refreshUpdateRows();
    }

    @Override
    protected void onPause() {
        super.onPause();
        tick.removeCallbacks(refreshUpdating);
        UpdateQueue.unlisten(queueChanged);
    }

    private void buildUpdatesSection(LinearLayout root) {
        if (!"apps".equals(tab)) {
            Ui.add(root, Ui.rowTile(this, "Back", R.drawable.ic_apps_tile, v -> {
                showingUpdates = false;
                build();
            }), 0);
        } else {
            updatingBox = new LinearLayout(this);
            updatingBox.setOrientation(LinearLayout.VERTICAL);
            Ui.add(root, updatingBox, 12);
            UpdateWatch.fill(this, updatingBox);
            SelfUpdate.addTo(this, root);
            if (!menuOn("updates")) return;
        }

        if ("off".equals(AppUpdatePolicy.userMode(this)) && !AppUpdatePolicy.showOthers(this)) {
            LinearLayout off = Ui.card(this, root);
            off.addView(Ui.titleText(this, "App updates"));
            off.addView(Ui.body(this, "Your parent takes care of app updates on this phone.", true));
            return;
        }
        LinearLayout card = Ui.card(this, root);
        // "Available updates (60)" with Update all / Cancel all beside it, like the Play Store.
        LinearLayout head = new LinearLayout(this);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(android.view.Gravity.CENTER_VERTICAL);
        android.widget.TextView headTitle = Ui.titleText(this, "App updates");
        head.addView(headTitle, new LinearLayout.LayoutParams(0, android.view.ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        android.widget.Button allButton = Ui.button(this, "Update all", Ui.FILLED, v -> {
            if (UpdateQueue.busy()) UpdateQueue.cancelAll();
            else updateAll();
        });
        allButton.setMinWidth(0);
        allButton.setMinimumWidth(0);
        head.addView(allButton, new LinearLayout.LayoutParams(android.view.ViewGroup.LayoutParams.WRAP_CONTENT, android.view.ViewGroup.LayoutParams.WRAP_CONTENT));
        card.addView(head);
        updatesHeadTitle = headTitle;
        updatesAllButton = allButton;
        android.widget.TextView sub = Ui.body(this, updatesChecking ? "Looking for updates…"
                : updatesList == null ? "New versions of the apps you're allowed to use. They install in the background."
                : updatesList.isEmpty() ? "Everything is up to date."
                : "They download and install in the background, two at a time. Progress also shows in your notifications.", true);
        card.addView(sub);
        if (updatesError != null) {
            android.widget.TextView err = Ui.body(this, updatesError, false);
            err.setTextColor(Ui.th(this).warn);
            Ui.add(card, err, 8);
        }
        // Look as soon as the Apps screen opens (once per visit), so the list is simply there.
        if ("apps".equals(tab) && !updatesAutoChecked && !updatesChecking && updatesList == null && updatesError == null) {
            updatesAutoChecked = true;
            card.post(this::checkUpdatesNow);
        }
        Ui.add(card, Ui.button(this, updatesChecking ? "Checking..." : "Check again", Ui.TONAL, v -> checkUpdatesNow()), 10);
        updateRows.clear();
        if (updatesList != null || !UpdateQueue.active().isEmpty()) {
            UpdateRows.Actions actions = new UpdateRows.Actions() {
                @Override
                public void update(String pkg, String label) {
                    updateOneNow(pkg, label);
                }

                @Override
                public void cancel(String pkg) {
                    UpdateQueue.cancel(pkg);
                }

                @Override
                public void ask(String pkg, String label) {
                    askForUpdate(pkg, label);
                }
            };
            java.util.Set<String> shown = new java.util.HashSet<>();
            if (updatesList == null) for (UpdateQueue.Item q : UpdateQueue.active()) { // still running from before
                LinearLayout row = UpdateRows.row(this, q.pkg, q.label, 0, actions);
                updateRows.add(row);
                Ui.add(root, row, 8);
            }
            if (updatesList != null) for (PlayUpdates.UpdateInfo u : updatesList) {
                boolean locked = !AppUpdatePolicy.userMay(this, u.getPkg()) && UpdateQueue.get(u.getPkg()) == null;
                LinearLayout row = UpdateRows.row(this, u.getPkg(), u.getLabel(), u.getSize(), actions, locked);
                updateRows.add(row);
                Ui.add(root, row, 8);
            }
        }
        refreshUpdateRows();
    }

    private final java.util.List<android.view.View> updateRows = new java.util.ArrayList<>();
    private android.widget.TextView updatesHeadTitle;
    private android.widget.Button updatesAllButton;

    /** Called by UpdateQueue on every change: updates the rows and the header in place (no full rebuild). */
    private final Runnable queueChanged = this::refreshUpdateRows;

    private void refreshUpdateRows() {
        for (android.view.View r : updateRows) UpdateRows.refresh(r);
        if (updatesHeadTitle == null || updatesAllButton == null) return;
        int waiting = 0;
        if (updatesList != null) {
            for (PlayUpdates.UpdateInfo u : updatesList) {
                UpdateQueue.Item it = UpdateQueue.get(u.getPkg());
                if (it == null || it.state != UpdateQueue.State.DONE) waiting++;
            }
        }
        updatesHeadTitle.setText(updatesList == null || updatesList.isEmpty() ? "App updates" : "Available updates (" + waiting + ")");
        boolean busy = UpdateQueue.busy();
        updatesAllButton.setText(busy ? "Cancel all" : "Update all");
        updatesAllButton.setVisibility(!updateRows.isEmpty() && (busy || waiting > 1) ? android.view.View.VISIBLE : android.view.View.GONE);
    }

    private boolean updatesAutoChecked;

    /** Asks Google Play which allowed apps have a newer version. */
    private void checkUpdatesNow() {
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
            updatesError = error == null ? null : "Couldn't check for updates: " + error;
            if (result != null) AppUpdatePolicy.record(this, result); // the dashboard sees the same list
            updatesList = null;
            if (result != null) {
                updatesList = new java.util.ArrayList<>();
                // Theirs to update first; then (when the parent shows them) the others, grayed with Ask. Never-update apps stay out.
                for (PlayUpdates.UpdateInfo u : result) if (AppUpdatePolicy.userMay(this, u.getPkg())) updatesList.add(u);
                if (AppUpdatePolicy.showOthers(this)) for (PlayUpdates.UpdateInfo u : result)
                    if (!AppUpdatePolicy.userMay(this, u.getPkg()) && !AppUpdatePolicy.never(this, u.getPkg())) updatesList.add(u);
            }
            build();
        }));
    }

    /** Downloads and installs one app's update in the background; its row shows a moving bar until it is done. */
    private void updateOneNow(String pkg, String label) {
        UpdateQueue.add(this, pkg, label);
    }

    /** An app they may not update themselves: Abe updates it if that's safe and allowed, otherwise the parent gets a request. */
    private void askForUpdate(String pkg, String label) {
        if (AppUpdatePolicy.abeMayApprove(this, pkg)) {
            Agent.addEvent(this, "updates", "Abe approved updating " + label + " (the same app, a newer version)");
            UpdateQueue.add(this, pkg, label);
            toast("Abe approved it: it's the same app, just a newer version. Updating now.");
            return;
        }
        new Sheet.Builder(this).setTitle("Your parent decides on this update")
                .setMessage("Updates for " + label + " are restricted on this phone. Ask your parent to approve it? They get your request on their dashboard, and you get a notification with the answer.")
                .setPositiveButton("Ask my parent", (d, w) -> {
                    Agent.addUpdateRequest(this, pkg, label);
                    Agent.prefs(this).edit().putLong("askedUpdate." + pkg, System.currentTimeMillis()).apply();
                    AgentService.requestSync();
                    toast("Sent. You get a notification with the answer.");
                    refreshUpdateRows();
                })
                .setNegativeButton("Not now", null)
                .show();
    }

    /** Every app in the list that isn't updated yet; the queue runs them two at a time. */
    private void updateAll() {
        if (updatesList == null) return;
        for (PlayUpdates.UpdateInfo u : new java.util.ArrayList<>(updatesList)) {
            if (!AppUpdatePolicy.userMay(this, u.getPkg())) continue; // Update all = only theirs; the others need Ask
            UpdateQueue.Item it = UpdateQueue.get(u.getPkg());
            if (it == null || it.state == UpdateQueue.State.FAILED) updateOneNow(u.getPkg(), u.getLabel());
        }
    }
    private void toast(String s) {
        Say.it(this, s, true);
    }

    private String heldPicked;

    /** Every app file that was stopped from installing: pick one, then enter a one-time install code (or remove it). */
    private void showHeld() {
        final org.json.JSONArray l = HeldInstalls.list(this);
        if (l.length() == 0) {
            toast("No apps are waiting.");
            return;
        }
        if (l.length() == 1) {
            showHeldOne(l.optJSONObject(0));
            return;
        }
        LinearLayout rows = new LinearLayout(this);
        rows.setOrientation(LinearLayout.VERTICAL);
        final Sheet[] list = new Sheet[1];
        for (int i = 0; i < l.length(); i++) {
            final org.json.JSONObject o = l.optJSONObject(i);
            Ui.add(rows, UpdateWatch.appRow(this, HeldInstalls.icon(this, o), o.optString("label"), heldSub(o), -1f, v -> {
                if (list[0] != null) list[0].dismiss();
                showHeldOne(o);
            }), i == 0 ? 0 : 8);
        }
        list[0] = Ui.alertDialog(this)
                .setTitle("Waiting for your parent")
                .setMessage(l.length() + " apps were stopped from installing. Tap one to see your options.")
                .setView(rows)
                .setNegativeButton("Close", null)
                .show();
    }

    /** "Version 26.1 · update · from Chrome" */
    private static String heldSub(org.json.JSONObject o) {
        String v = o.optString("version"), from = o.optString("from");
        StringBuilder s = new StringBuilder(v.isEmpty() ? "New app" : "Version " + v);
        if (o.optBoolean("update")) s.append(" · update");
        if (!from.isEmpty()) s.append(" · from ").append(from);
        return s.toString();
    }

    /** One held app: its icon and name, what happens next, and the choices. */
    private void showHeldOne(org.json.JSONObject o) {
                    Ui.alertDialog(this)
                            .setIcon(HeldInstalls.icon(this, o))
                            .setTitle(o.optString("label") + " is waiting")
                            .setMessage(heldSub(o) + "\n\nIt was stopped from installing and your parent was asked. When they approve it on their dashboard it installs by itself. If they gave you a one-time install code, you can enter it now.")
                            .setPositiveButton("Enter install code", (d2, w) -> {
                                heldPicked = o.optString("id");
                                startActivityForResult(new Intent(this, CodeEntryActivity.class)
                                        .putExtra(CodeEntryActivity.EXTRA_TITLE, "Install " + o.optString("label"))
                                        .putExtra(CodeEntryActivity.EXTRA_SUBTITLE, "Enter the one-time install code you were given.")
                                        .putExtra(CodeEntryActivity.EXTRA_BUTTON, "Install"), REQUEST_HELD_CODE);
                            })
                            .setNeutralButton("Remove it", (d2, w) -> {
                                HeldInstalls.drop(this, o.optString("id"));
                                toast("Removed.");
                                build();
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
                String raw = data.getStringExtra(CodeEntryActivity.EXTRA_CODE);
                final String code = raw == null ? "" : raw.trim();
                // Any of the codes works here: the administrator (parent) code, the user code, or a one-time code from the dashboard.
                if (Master.matches(this, code)) {
                    StoreAccess.start(this, 60, "the administrator code");
                    toast("The Play Store is open for 60 minutes.");
                    build();
                    StoreAccess.launch(this);
                    return;
                }
                if (UnlockCode.matchesQuiet(this, code)) {
                    String err = UnlockCode.openStore(this, code, 24 * 60); // limited to the longest time the parent allows
                    if (err != null) {
                        toast(err);
                        return;
                    }
                    toast("The Play Store is open for " + Math.max(1, StoreAccess.minutesLeft(this)) + " minutes. New apps wait for your parent's OK.");
                    build();
                    StoreAccess.launch(this);
                    return;
                }
                CodeRedeem.redeemTimed(this, "playstore", code, (err, minutes) -> {
                    if (err != null) {
                        toast(err.toLowerCase(java.util.Locale.ROOT).contains("wrong") || err.toLowerCase(java.util.Locale.ROOT).contains("invalid")
                                ? "That code didn't work. Use your parent's code, the user code, or a one-time code from the dashboard."
                                : err);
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
