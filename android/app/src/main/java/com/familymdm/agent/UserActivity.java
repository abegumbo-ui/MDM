package com.familymdm.agent;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.widget.LinearLayout;

import java.io.InputStream;

/**
 * Ask: what can be asked for with one press, a box to write anything else in, and under it what was asked and what the parent said. Everything
 * here works without the parent code, also opening something with a code they were given and installing an app from a file.
 */
public class UserActivity extends Screen {
    private static final int PICK_APK = 1;
    private static final int REQUEST_CODE_ENTRY = 2;
    private static final int REQUEST_STORE_CODE = 3;
    private static final int REQUEST_HELD_CODE = 4;
    private static final long PICK_WINDOW_MS = 5 * 60 * 1000;

    static final String EXTRA_TAB = "tab";
    static final String EXTRA_DO = "do";
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if ("apps".equals(getIntent().getStringExtra(EXTRA_TAB))) { // the Apps screen is its own
            startActivity(MyAppsActivity.open(this));
            overridePendingTransition(0, 0);
            finish();
            return;
        }
        if ("updates".equals(getIntent().getStringExtra(EXTRA_DO))) { // so is the Updates page
            startActivity(new Intent(this, UpdatesActivity.class));
            finish();
            return;
        }
        build();
        drawn = true;
        // Started from a tile on Home: go straight to that action.
        String act = getIntent().getStringExtra(EXTRA_DO);
        if (savedInstanceState != null) return;
        if ("time".equals(act)) askTime();
        else if ("write".equals(act)) write();
        else if ("site".equals(act)) promptSiteRequest();
        else if ("app".equals(act)) promptAppRequest();
        else if ("code".equals(act)) codeMenu();
        else if ("file".equals(act)) pickApk();
        else if ("held".equals(act)) showHeld();
        else if ("message".equals(act)) promptMessage(!Agent.standalone(this) && Agent.prefs(this).getString("token", null) != null);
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
    /** One press for the usual things, one box for anything else, and below them what was asked and what the parent said. */
    private void build() {
        final boolean online = online();
        Theme t = Ui.th(this);
        Page page = new Page(this).title("Ask");
        if (online && menuOn("help")) {
            android.widget.Button help = Ui.button(this, "I need help", Ui.DANGER, v -> Ui.alertDialog(this)
                    .setTitle("Ask for help?")
                    .setMessage("This tells your parent right away and sends where the phone is." + (HelpTexts.names(this) == null ? "" : " It also texts " + HelpTexts.names(this) + ".") + " In an emergency, call the emergency number.")
                    .setNegativeButton("Cancel", null)
                    .setPositiveButton("Send", (d, w) -> {
                        Whereabouts.sos(this);
                        toast("Sent. Your location follows as soon as the phone finds it.");
                    })
                    .show());
            page.put(help, 6);
        }

        java.util.List<android.view.View> tiles = new java.util.ArrayList<>();
        // Only what there is to ask for: a button for more time where nothing limits it only gets in the way.
        if (online && TimeRules.any(this)) tiles.add(Ui.tile(this, "More time", R.drawable.ic_schedule_tile, null, v -> askTime()));
        if (AskRules.someApp(this)) tiles.add(Ui.tile(this, "An app", R.drawable.ic_apps_tile, null, v -> promptAppRequest()));
        if (AppFiles.ASK.equals(AppFiles.mode(this)) && AppFiles.shown(this)) tiles.add(Ui.tile(this, "An app file", R.drawable.ic_bag_tile, null, v -> pickApk()));
        if (AskRules.sites(this)) tiles.add(Ui.tile(this, "A website", R.drawable.ic_browser_tile, null, v -> promptSiteRequest()));
        if (menuOn("store") && (StoreAccess.hidden(this) || StoreAccess.open(this))) { // open all the time: it has its own icon
            int left = StoreAccess.open(this) ? StoreAccess.minutesLeft(this) : 0;
            tiles.add(Ui.tile(this, !StoreAccess.open(this) ? "Play Store" : left < 0 ? "Play Store, open" : "Play Store, " + Ui.span(left), R.drawable.ic_bag_tile, null, v -> openStore(online)));
        }
        if (online && Chores.any(this)) tiles.add(Ui.tile(this, "I did a chore", R.drawable.ic_star_line, null, v -> Chores.ask(this, false)));
        if (online && menuOn("checkin")) tiles.add(Ui.tile(this, "Send where I am", R.drawable.ic_pin_tile, null, v -> {
            Whereabouts.checkIn(this);
            toast("Your location is on its way to your parent.");
        }));
        if (!tiles.isEmpty()) page.put(Ui.tiles(this, tiles), 6);

        // Written in their own words.
        if (menuOn("message") || online) {
            final LinearLayout paper = new LinearLayout(this);
            paper.setGravity(android.view.Gravity.BOTTOM);
            paper.setPadding(Ui.dp(this, 16), Ui.dp(this, 4), Ui.dp(this, 6), Ui.dp(this, 6));
            final int fill = t.surface;
            paper.setBackground(Ui.shape(fill, Ui.dp(this, Ui.th(this).buttonRadius), 0, 0));
            final android.widget.EditText box = Ui.field(this, online ? "Or write it yourself" : "Write a note for your parent");
            box.setBackground(null);
            box.setPadding(0, Ui.dp(this, 12), Ui.dp(this, 10), Ui.dp(this, 10));
            box.setSingleLine(false);
            box.setMinLines(2);
            box.setMaxLines(6);
            box.setGravity(android.view.Gravity.TOP);
            box.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_FLAG_MULTI_LINE | android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
            box.setOnFocusChangeListener((v, on) -> paper.setBackground(Ui.shape(fill, Ui.dp(this, t.buttonRadius), t.link, on ? Ui.dp(this, 2) : 0)));
            if (draft != null) box.setText(draft);
            paper.addView(box, new LinearLayout.LayoutParams(0, android.view.ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            asking = box;
            final android.widget.ImageView go = Ui.icon(this, R.drawable.ic_send, t.onAccent);
            int p = Ui.dp(this, 11);
            go.setPadding(p, p, p, p);
            go.setContentDescription("Send");
            go.setBackground(Ui.press(this, t.accent, Math.max(3, t.buttonRadius - 3)));
            Ui.springy(go);
            paper.addView(go, new LinearLayout.LayoutParams(Ui.dp(this, 44), Ui.dp(this, 44)));
            go.setAlpha(draft == null || draft.trim().isEmpty() ? 0.35f : 1f);
            box.addTextChangedListener(new android.text.TextWatcher() {
                @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) {}
                @Override public void onTextChanged(CharSequence s, int a, int b, int c) {}
                @Override public void afterTextChanged(android.text.Editable s) {
                    go.animate().alpha(s.toString().trim().isEmpty() ? 0.35f : 1f).setDuration(120).start();
                }
            });
            go.setOnClickListener(v -> {
                String text = box.getText().toString().trim();
                if (text.isEmpty()) {
                    write();
                    return;
                }
                draft = null;
                box.setText("");
                android.view.inputmethod.InputMethodManager im = (android.view.inputmethod.InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
                if (im != null) im.hideSoftInputFromWindow(box.getWindowToken(), 0);
                send(text, online);
                build();
            });
            page.put(paper, tiles.isEmpty() ? 6 : 14);
        }

        // Every kind of code in one place, when the parent switched codes on (dashboard: Phone settings, Phone menu). The parent's own screens are the Parent tab.
        if (menuOn("codes")) {
            java.util.List<android.view.View> codes = new java.util.ArrayList<>();
            if (StoreAccess.hidden(this) && !StoreAccess.open(this)) codes.add(Ui.tile(this, "Play Store", R.drawable.ic_key, null, v -> startActivityForResult(new Intent(this, CodeEntryActivity.class)
                    .putExtra(CodeEntryActivity.EXTRA_TITLE, "Open the Play Store")
                    .putExtra(CodeEntryActivity.EXTRA_SUBTITLE, "Any code you were given works here")
                    .putExtra(CodeEntryActivity.EXTRA_BUTTON, "Open"), REQUEST_STORE_CODE)));
            if (UnlockCode.isSet(this) && UnlockCode.may(this, "apps")) codes.add(Ui.tile(this, "A blocked app", R.drawable.ic_key, null, v -> codeApp()));
            if (UnlockCode.siteCodesPossible(this)) codes.add(Ui.tile(this, "A website", R.drawable.ic_key, null, v -> codeSite()));
            int held = HeldInstalls.list(this).length();
            if (held > 0) codes.add(Ui.tile(this, held == 1 ? "A waiting app" : held + " waiting apps", R.drawable.ic_key, null, v -> showHeld()));
            if (!codes.isEmpty()) {
                page.put(Ui.section(this, "Open with a code"), 18);
                page.put(Ui.tiles(this, codes), 6);
            }
        }

        org.json.JSONArray log = AskLog.list(this);
        if (log.length() > 0) {
            page.put(Ui.section(this, "Your requests"), 18);
            for (int i = 0; i < log.length() && i < 12; i++) if (log.optJSONObject(i) != null) page.put(DayView.askLine(this, log.optJSONObject(i), this::build), 0);
        } else if (online) {
            page.put(Ui.section(this, "Your requests"), 18);
            page.put(Ui.note(this, "What you ask for shows here, with your parent's answer."), 2);
        }
        page.nav(Ui.NAV_ASK).show();
    }

    private boolean online() {
        return !Agent.standalone(this) && Agent.prefs(this).getString("token", null) != null;
    }

    /** The box to write in, with the keyboard up. */
    private void write() {
        if (asking == null) return;
        asking.requestFocus();
        asking.postDelayed(() -> {
            android.view.inputmethod.InputMethodManager im = (android.view.inputmethod.InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
            if (im != null) im.showSoftInput(asking, 0);
        }, 120);
    }

    /** How much more, then it goes to the parent. */
    private void askTime() {
        final int[] chosen = {30};
        Ui.alertDialog(this)
                .setTitle("More screen time")
                .setMessage("Your parent gets your request, and you get a notification with the answer.")
                .setView(Requests.minuteChips(this, new int[]{15, 30, 60, 120}, chosen))
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Ask", (d, w) -> {
                    Agent.addAppRequest(this, "time", null, null, chosen[0]);
                    AgentService.requestSync();
                    toast("Asked for " + Ui.span(chosen[0]) + " more.");
                    build();
                })
                .show();
    }

    /** Just drawn by onCreate: not again by the onResume right after it. */
    private boolean drawn;
    private android.widget.EditText asking;
    /** What was being written when the screen was drawn again (coming back from another app). */
    private String draft;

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
        if (site.find() && AskRules.site(this, "https://" + site.group(1))) {
            Agent.addSiteRequest(this, "https://" + site.group(1), text.length() > site.group().length() + 3 ? text : null, 0);
            what = site.group(1);
        }
        if (what == null && menuOn("app")) {
            String best = null, bestPkg = null;
            for (String pkg : Agent.getSet(this, "hidden")) {
                String l = MyAppsActivity.labelOf(getPackageManager(), pkg);
                if (l == null || l.length() < 3 || !AskRules.app(this, pkg) || (best != null && l.length() <= best.length())) continue;
                if (java.util.regex.Pattern.compile("(?<![a-z0-9])" + java.util.regex.Pattern.quote(l.toLowerCase(java.util.Locale.ROOT)) + "(?![a-z0-9])").matcher(low).find()) {
                    best = l;
                    bestPkg = pkg;
                }
            }
            if (best != null) {
                Agent.addAppRequest(this, StoreAccess.PKG.equals(bestPkg) ? "store" : "app", StoreAccess.PKG.equals(bestPkg) ? null : bestPkg, StoreAccess.PKG.equals(bestPkg) ? null : best, 0);
                MyAppsActivity.noteAsked(this, bestPkg);
                what = best;
            }
        }
        if (what == null && java.util.regex.Pattern.compile("\\b(more|extra|another)\\b.{0,20}\\b(time|min|minutes|hour|hours)\\b|\\bplay store\\b").matcher(low).find()) {
            boolean store = low.contains("play store");
            if (store || TimeRules.any(this)) { // no limit on this phone: it goes as a message
                Agent.addAppRequest(this, store ? "store" : "time", null, null);
                what = store ? "the Play Store" : "more time";
            }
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
        final android.widget.EditText input = Ui.field(this, "wikipedia.org, or a YouTube link");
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
                .setTitle("Which website or video?")
                .setMessage("Your parent gets your request, and you get a notification with the answer.")
                .setView(form)
                .setAutoDismiss(false)
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Ask", (d, w) -> {
                    String site = input.getText().toString().trim();
                    if (site.isEmpty() || site.contains(" ") || !site.contains(".")) {
                        error.setText(site.isEmpty() ? "Type the address first." : "That doesn't look like a site address.");
                        error.setVisibility(android.view.View.VISIBLE);
                        return;
                    }
                    if (!AskRules.site(this, site.contains("://") ? site : "https://" + site)) {
                        error.setText("This website can't be asked for.");
                        error.setVisibility(android.view.View.VISIBLE);
                        return;
                    }
                    int minutes = Requests.minutesOf(chosen[0]);
                    Agent.addSiteRequest(this, site.contains("://") ? site : "https://" + site, null, minutes);
                    AgentService.requestSync();
                    d.dismiss();
                    toast("Asked" + (minutes > 0 ? " for " + Requests.words(minutes) : "") + ". You get a notification with the answer.");
                    build();
                })
                .show();
    }

    /** The apps on this phone that are blocked right now, as a grid of their icons and names. */
    private void promptAppRequest() {
        final java.util.List<String> pkgs = new java.util.ArrayList<>();
        final java.util.List<String> labels = new java.util.ArrayList<>();
        final java.util.List<android.graphics.drawable.Drawable> icons = new java.util.ArrayList<>();
        android.content.pm.PackageManager pm = getPackageManager();
        java.util.Set<String> all = new java.util.TreeSet<>(Agent.getSet(this, "hidden"));
        for (String[] x : MyAppsActivity.Lists.of(this).locked) all.add(x[0]); // also those that stay on the phone and do not open
        for (String pkg : all) {
            if (!AskRules.app(this, pkg)) continue;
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
            toast("There is no app to ask for.");
            return;
        }
        final Sheet[] dialog = new Sheet[1];
        android.widget.GridLayout grid = Ui.tileGrid(this);
        grid.setColumnCount(3);
        for (int i = 0; i < pkgs.size(); i++) {
            final int which = i;
            Ui.addTile(grid, Ui.appTile(this, labels.get(i) + (MyAppsActivity.asked(this, pkgs.get(i)) ? "\nasked" : ""), icons.get(i), 64, v -> {
                dialog[0].dismiss();
                AskBox.popup(this, close -> AskBox.app(this, pkgs.get(which), labels.get(which), true, null, close), this::build);
            }));
        }
        dialog[0] = Ui.alertDialog(this)
                .setTitle("Which app?")
                .setView(grid)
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
                        .putExtra(CodeEntryActivity.EXTRA_SUBTITLE, "Type the code you were given")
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
        LinearLayout list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);
        final Sheet[] sheet = new Sheet[1];
        Ui.add(list, Ui.boxItem(this, Ui.lead(this, R.drawable.ic_bag_tile, "store"), "Something else, not an update", null, null, v -> {
            sheet[0].dismiss();
            Agent.addAppRequest(this, "store", null, null);
            AgentService.requestSync();
            toast("Asked. The Play Store opens when your parent says yes.");
            build();
        }), 0);
        for (final android.content.pm.ApplicationInfo ai : apps) {
            final String label = ai.loadLabel(pm).toString();
            Ui.add(list, Ui.boxItem(this, Ui.appIcon(this, ai.loadIcon(pm), false), label, null, null, v -> {
                sheet[0].dismiss();
                Agent.addAppRequest(this, "store", ai.packageName, label, 15);
                AgentService.requestSync();
                toast("Asked. Your parent can update " + label + " for you, or open the Play Store for it.");
                build();
            }), 0);
        }
        sheet[0] = Ui.alertDialog(this).setTitle("Which app do you want to update?").setView(list).setNegativeButton("Cancel", null).show();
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
        if (asking != null) draft = asking.getText().length() > 0 ? asking.getText().toString() : null;
        boolean writing = asking != null && asking.hasFocus();
        if (!writing && !drawn) build(); // the Play Store tile shows the time left, and answers may have come
        drawn = false;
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
            Ui.add(rows, Ui.boxItem(this, Ui.appIcon(this, HeldInstalls.icon(this, o), false), o.optString("label"), heldSub(o), Ui.chevron(this), v -> {
                if (list[0] != null) list[0].dismiss();
                showHeldOne(o);
            }), 0);
        }
        list[0] = Ui.alertDialog(this)
                .setTitle("Waiting for your parent")
                .setMessage(l.length() + " apps were stopped from installing.")
                .setView(rows)
                .setNegativeButton("Close", null)
                .show();
    }

    /** "Version 26.1 · update · from Chrome" */
    private static String heldSub(org.json.JSONObject o) {
        String v = o.optString("version"), from = o.optString("from");
        StringBuilder s = new StringBuilder(v.isEmpty() ? "New app" : "Version " + v);
        if (o.optBoolean("update")) s.append(", an update");
        if (!from.isEmpty()) s.append(", from ").append(from);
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
                                        .putExtra(CodeEntryActivity.EXTRA_SUBTITLE, "Type the one-time code you were given")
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
                .putExtra(CodeEntryActivity.EXTRA_TITLE, "Install from a file")
                .putExtra(CodeEntryActivity.EXTRA_SUBTITLE, Agent.standalone(this)
                        ? "Type the code, then pick the app file on this phone"
                        : "Ask your parent for a code, then pick the app file on this phone")
                .putExtra(CodeEntryActivity.EXTRA_BUTTON, "Next"), REQUEST_CODE_ENTRY);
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
        if (System.currentTimeMillis() > Agent.prefs(this).getLong("installUntil", 0)) { // no code was typed: installed or asked for, as the parent has it
            startActivity(new Intent(this, InstallCatcherActivity.class).setDataAndType(data.getData(), "application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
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
