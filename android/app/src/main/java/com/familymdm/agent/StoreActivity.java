package com.familymdm.agent;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * LockGuard's own app store: search Google Play, browse the categories the parent left open, see an
 * app's page, and install it in the background with no Google account. What may be installed, asked
 * for, or not shown at all follows the parent's rules ({@link StoreRules}).
 */
public class StoreActivity extends Screen implements Ui.SubPage {
    /** Play's app categories, in the parent's words. GAME stands for every kind of game. */
    static final Map<String, String> CATEGORIES = new LinkedHashMap<>();

    static {
        String[][] c = {
                {"COMMUNICATION", "Messaging"}, {"EDUCATION", "Education"}, {"BOOKS_AND_REFERENCE", "Books"},
                {"PRODUCTIVITY", "Productivity"}, {"TOOLS", "Tools"}, {"MAPS_AND_NAVIGATION", "Maps"},
                {"TRAVEL_AND_LOCAL", "Travel"}, {"WEATHER", "Weather"}, {"FINANCE", "Finance"},
                {"BUSINESS", "Business"}, {"HEALTH_AND_FITNESS", "Health"}, {"MEDICAL", "Medical"},
                {"FOOD_AND_DRINK", "Food"}, {"SHOPPING", "Shopping"}, {"MUSIC_AND_AUDIO", "Music"},
                {"PHOTOGRAPHY", "Photos"}, {"NEWS_AND_MAGAZINES", "News"}, {"SPORTS", "Sports"},
                {"LIFESTYLE", "Lifestyle"}, {"HOUSE_AND_HOME", "Home"}, {"PARENTING", "Parenting"},
                {"AUTO_AND_VEHICLES", "Cars"}, {"ART_AND_DESIGN", "Art"}, {"BEAUTY", "Beauty"},
                {"EVENTS", "Events"}, {"PERSONALIZATION", "Personalization"}, {"LIBRARIES_AND_DEMO", "Libraries"},
                {"SOCIAL", "Social media"}, {"ENTERTAINMENT", "Entertainment"}, {"VIDEO_PLAYERS", "Video"},
                {"COMICS", "Comics"}, {"DATING", "Dating"}, {"GAME", "Games"}};
        for (String[] x : c) CATEGORIES.put(x[0], x[1]);
    }

    private final ExecutorService work = Executors.newSingleThreadExecutor();
    private String query = "";
    private String category;
    private List<PlayAnon.StoreApp> results;
    private String error;
    private boolean loading;
    private PlayAnon.StoreApp open; // the app page being shown
    private final Map<String, TextView> buttons = new LinkedHashMap<>();
    private final Runnable queueChanged = this::refreshButtons;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (!StoreRules.on(this)) {
            Say.it(this, "The app store is off on this phone.", true);
            finish();
            return;
        }
        List<String> cats = openCategories();
        category = cats.isEmpty() ? null : cats.get(0);
        build();
        if (category != null) load();
    }

    @Override
    protected void onResume() {
        super.onResume();
        UpdateQueue.listen(queueChanged);
        refreshButtons();
    }

    @Override
    protected void onPause() {
        super.onPause();
        UpdateQueue.unlisten(queueChanged);
    }

    @Override
    public void onBackPressed() {
        if (open != null) {
            open = null;
            build();
            return;
        }
        super.onBackPressed();
    }

    /** The categories the parent left open, in the order of CATEGORIES. */
    private List<String> openCategories() {
        JSONObject s = StoreRules.cfg(this);
        java.util.Set<String> cats = new java.util.HashSet<>();
        JSONArray a = s.optJSONArray("cats");
        if (a != null) for (int i = 0; i < a.length(); i++) cats.add(a.optString(i));
        boolean chosen = "chosen".equals(s.optString("mode", "all"));
        List<String> out = new ArrayList<>();
        for (String id : CATEGORIES.keySet()) if (chosen == cats.contains(id)) out.add(id);
        return out;
    }

    private static boolean looksLikeLink(String q) {
        String s = q.trim().toLowerCase(java.util.Locale.ROOT);
        return s.startsWith("http://") || s.startsWith("https://") || s.startsWith("market://") || s.contains("play.google.com") || s.contains("goo.gl/");
    }

    private void load() {
        loading = true;
        error = null;
        build();
        final String q = query, cat = category;
        work.execute(() -> {
            List<PlayAnon.StoreApp> got = null;
            String err = null;
            try {
                if (looksLikeLink(q)) {
                    // A Google Play link pasted in the search box: show just that app.
                    String id = StoreClient.idFromLink(q);
                    PlayAnon.StoreApp one = id == null ? null : StoreClient.app(this, id);
                    if (one == null) throw new Exception("There is no Google Play app in that link.");
                    got = new ArrayList<>();
                    got.add(one);
                } else got = q.isEmpty() ? StoreClient.category(this, cat) : StoreClient.search(this, q);
            } catch (Exception e) {
                err = PlayUpdates.message(e);
            }
            final List<PlayAnon.StoreApp> r = got;
            final String er = err;
            runOnUiThread(() -> {
                if (isFinishing() || !q.equals(query)) return;
                loading = false;
                error = er;
                results = r;
                build();
            });
        });
    }

    // ----- screens -----

    @Override
    public void finish() {
        super.finish();
        Page.closing(this);
    }

    private void build() {
        buttons.clear();
        Page page = new Page(this).back();
        if (open != null) buildApp(page, open);
        else buildList(page);
        page.nav(Ui.NAV_APPS).show();
        refreshButtons();
    }

    private void buildList(Page page) {
        page.title("App store");
        EditText field = Ui.searchField(this, "Search apps");
        field.setText(query);
        Runnable go = () -> {
            String q = field.getText().toString().trim();
            if (q.isEmpty()) return;
            query = q;
            ((InputMethodManager) getSystemService(INPUT_METHOD_SERVICE)).hideSoftInputFromWindow(field.getWindowToken(), 0);
            load();
        };
        field.setOnEditorActionListener((v, id, ev) -> {
            if (id == EditorInfo.IME_ACTION_SEARCH || (ev != null && ev.getKeyCode() == KeyEvent.KEYCODE_ENTER)) {
                go.run();
                return true;
            }
            return false;
        });
        page.put(field, 0);

        // Categories the parent left open
        List<String> cats = openCategories();
        if (!cats.isEmpty()) {
            List<View> chips = new ArrayList<>();
            // The chosen one first, so it is always in sight.
            List<String> order = new ArrayList<>(cats);
            if (query.isEmpty() && category != null && cats.indexOf(category) > 2) {
                order.remove(category);
                order.add(0, category);
            }
            for (String id : order) chips.add(Ui.chip(this, CATEGORIES.get(id), query.isEmpty() && id.equals(category), v -> {
                query = "";
                category = id;
                load();
            }));
            page.put(Ui.chipLine(this, chips), 12);
        }
        if (!query.isEmpty()) page.put(Ui.section(this, "Results for \"" + query + "\"", "Clear", v -> {
            query = "";
            if (category != null) load();
            else {
                results = null;
                build();
            }
        }), 12);
        else page.body.addView(new View(this), new LinearLayout.LayoutParams(1, Ui.dp(this, 12)));

        if (loading) {
            for (int i = 0; i < 7; i++) page.put(Ui.ghost(this, i), 0);
            return;
        }
        if (error != null) {
            page.put(Ui.item(this, Ui.lead(this, R.drawable.ic_warn, ""), "Google Play could not be reached", error, Ui.small(this, "Try again", false, v -> load()), null), 0);
            return;
        }
        if (results == null) {
            page.put(Ui.note(this, "Search for an app by its name, or pick a kind of app above."), 4);
            return;
        }
        int shown = 0, hidden = 0;
        for (PlayAnon.StoreApp a : results) {
            StoreRules.Verdict v = StoreRules.check(this, a);
            if (v.kind == StoreRules.Kind.HIDE) {
                hidden++;
                continue;
            }
            page.put(row(a, v), 0);
            shown++;
        }
        if (shown == 0) page.put(Ui.note(this, "Nothing found that is open on this phone."), 4);
        if (hidden > 0) page.put(Ui.note(this, hidden + (hidden == 1 ? " app is" : " apps are") + " not shown: rated for older ages."), 14);
    }

    /** One result: icon, name, who made it and its stars, and its button at the end. */
    private View row(PlayAnon.StoreApp a, StoreRules.Verdict v) {
        ImageView icon = new ImageView(this);
        icon.setScaleType(ImageView.ScaleType.FIT_CENTER);
        icon.setBackground(Ui.shape(Ui.th(this).surface, Ui.dp(this, 11), 0, 0));
        icon.setClipToOutline(true); // every app's picture with the same round corners
        WebImage.load(icon, a.iconUrl, Ui.dp(this, 44));
        // App pages (description, ratings) only when the parent turns them on; otherwise just the name and the button.
        Ui.Row r = Ui.item(this, icon, a.name, line(a), actionButton(a, v, true), !StoreRules.cfg(this).optBoolean("details", false) ? null : x -> {
            open = a;
            build();
        });
        LinearLayout words = (LinearLayout) r.getChildAt(1);
        Ui.oneLine((TextView) words.getChildAt(0));
        Ui.oneLine((TextView) words.getChildAt(1));
        return r;
    }

    private static String line(PlayAnon.StoreApp a) {
        List<String> bits = new ArrayList<>();
        if (!a.developer.isEmpty()) bits.add(a.developer);
        if (!a.rating.isEmpty()) bits.add(a.rating + " ★");
        return TextUtils.join(", ", bits);
    }

    /** The app's own page. */
    private void buildApp(Page page, PlayAnon.StoreApp a) {
        StoreRules.Verdict v = StoreRules.check(this, a);
        Theme t = Ui.th(this);
        LinearLayout head = new LinearLayout(this);
        head.setGravity(Gravity.CENTER_VERTICAL);
        ImageView icon = new ImageView(this);
        icon.setBackground(Ui.shape(t.surface, Ui.dp(this, 20), 0, 0));
        icon.setClipToOutline(true);
        WebImage.load(icon, a.iconUrl, Ui.dp(this, 80));
        head.addView(icon, new LinearLayout.LayoutParams(Ui.dp(this, 80), Ui.dp(this, 80)));
        LinearLayout words = new LinearLayout(this);
        words.setOrientation(LinearLayout.VERTICAL);
        words.setPadding(Ui.dp(this, 16), 0, 0, 0);
        words.addView(Ui.text(this, a.name, 24, true, t.text));
        if (!a.developer.isEmpty()) Ui.add(words, Ui.text(this, a.developer, 15, false, t.muted), 5);
        head.addView(words, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        page.put(head, 6);

        // 4.6 stars, 10B+ downloads, Everyone, 182 MB: the figure over what it is.
        LinearLayout facts = new LinearLayout(this);
        String[][] all = {{a.rating.isEmpty() ? "" : a.rating + " ★", "rating"}, {a.downloads.replace(" downloads", ""), "downloads"}, {a.ageRating, "age"}, {a.size > 0 ? Math.round(a.size / 1048576.0) + " MB" : "", "size"}};
        for (String[] f : all) {
            if (f[0].isEmpty()) continue;
            LinearLayout one = new LinearLayout(this);
            one.setOrientation(LinearLayout.VERTICAL);
            one.addView(Ui.oneLine(Ui.text(this, f[0], 16, true, t.text)));
            Ui.add(one, Ui.text(this, f[1], 13, false, t.muted), 3);
            facts.addView(one, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        }
        if (facts.getChildCount() > 0) page.put(facts, 22);

        TextView b = actionButton(a, v, false);
        page.put(b, 20);
        if (v.why != null && v.kind != StoreRules.Kind.OK && !installed(a.pkg) && !held(a.pkg)) page.put(Ui.note(this, v.why), 10);
        if (held(a.pkg)) page.put(Ui.note(this, "It is on the phone, but stays closed until your parent says yes."), 10);
        // No screenshots: no pictures from apps that aren't allowed yet.
        if (!a.description.isEmpty()) {
            page.put(Ui.section(this, "About this app"), 20);
            // Play sends the description as simple HTML (<b>, <br>): show it as text, not as code.
            TextView about = Ui.text(this, android.text.Html.fromHtml(a.description, android.text.Html.FROM_HTML_MODE_COMPACT).toString().trim(), 15, false, t.text);
            about.setLineSpacing(0f, 1.25f);
            page.put(about, 2);
        }
    }

    /** Install, Ask, Open, Installed or how far it is, depending on the rules and what's happening. */
    private TextView actionButton(PlayAnon.StoreApp a, StoreRules.Verdict v, boolean small) {
        TextView b = small ? Ui.small(this, "", false, x -> act(a)) : Ui.button(this, "", Ui.FILLED, x -> act(a));
        b.setTag(v);
        buttons.put(a.pkg, b);
        label(b, a, v);
        return b;
    }

    private void label(TextView b, PlayAnon.StoreApp a, StoreRules.Verdict v) {
        UpdateQueue.Item it = UpdateQueue.get(a.pkg);
        boolean installed = installed(a.pkg);
        String text;
        boolean enabled = true;
        if (it != null && (it.state == UpdateQueue.State.WAITING || it.state == UpdateQueue.State.DOWNLOADING)) {
            text = it.state == UpdateQueue.State.WAITING ? "Waiting" : it.fraction() < 0 ? "Starting" : Math.round(it.fraction() * 100) + "%";
            enabled = false;
        } else if (it != null && it.state == UpdateQueue.State.INSTALLING) {
            text = "Installing";
            enabled = false;
        } else if (held(a.pkg)) {
            text = "Waiting";
            enabled = false;
        } else if (installed && newer(a)) {
            text = "Update";
        } else if (installed) {
            text = getPackageManager().getLaunchIntentForPackage(a.pkg) != null ? "Open" : "Installed";
            enabled = !"Installed".equals(text);
        } else if (it != null && it.state == UpdateQueue.State.FAILED) {
            text = "Try again";
        } else if (v.kind == StoreRules.Kind.OK || v.kind == StoreRules.Kind.HOLD) {
            text = "Install";
        } else if (v.kind == StoreRules.Kind.ASK) {
            text = asked(a.pkg) ? "Asked" : "Ask";
            enabled = !asked(a.pkg);
        } else {
            text = "Not allowed";
            enabled = false;
        }
        b.setText(text);
        b.setEnabled(enabled);
        b.setAlpha(enabled ? 1f : 0.6f);
        if (!(b instanceof Button)) { // in a list: only what can be had now stands out
            Theme t = Ui.th(this);
            boolean strong = enabled && "Install".equals(text);
            b.setTextColor(strong ? t.onAccentContainer : t.text);
            b.setBackground(Ui.press(this, strong ? t.accentContainer : Ui.soft(this), t.pill));
        }
    }

    private void refreshButtons() {
        for (Map.Entry<String, TextView> e : buttons.entrySet()) {
            Object tag = e.getValue().getTag();
            if (!(tag instanceof StoreRules.Verdict)) continue;
            PlayAnon.StoreApp a = null;
            if (open != null && open.pkg.equals(e.getKey())) a = open;
            else if (results != null) for (PlayAnon.StoreApp x : results) if (x.pkg.equals(e.getKey())) a = x;
            if (a != null) label(e.getValue(), a, (StoreRules.Verdict) tag);
        }
        if (open != null) {
            UpdateQueue.Item it = UpdateQueue.get(open.pkg);
            if (it != null && it.state == UpdateQueue.State.FAILED && it.error != null && !it.error.equals(shownError)) {
                shownError = it.error;
                Say.it(this, "Couldn't install " + open.name + ": " + it.error, true);
            }
        }
    }

    private String shownError;

    private void act(PlayAnon.StoreApp a) {
        if (held(a.pkg)) return;
        if (installed(a.pkg) && newer(a)) { // an app already on the phone: updating is always fine
            UpdateQueue.add(this, a.pkg, a.name);
            Say.it(this, "Updating " + a.name + "…", false);
            return;
        }
        if (installed(a.pkg)) {
            Intent i = getPackageManager().getLaunchIntentForPackage(a.pkg);
            BlockAccessibilityService.opening(a.pkg);
            if (i != null) startActivity(i);
            return;
        }
        StoreRules.Verdict v = StoreRules.check(this, a);
        if (v.kind == StoreRules.Kind.OK) {
            StoreRules.markInstalled(this, a.pkg); // installed under the parent's rules: not held for approval
            UpdateQueue.add(this, a.pkg, a.name);
            Agent.addEvent(this, "local", "App store: installing " + a.name + " (" + a.pkg + ")");
            AgentService.requestSync();
        } else if (v.kind == StoreRules.Kind.HOLD) {
            StoreRules.holdAfterInstall(this, a.pkg); // installs now, hidden until the parent approves it
            UpdateQueue.add(this, a.pkg, a.name);
            Agent.addEvent(this, "local", "App store: installing " + a.name + " (" + a.pkg + "), waits for the parent's OK");
            AgentService.requestSync();
            Say.it(this, "Installing " + a.name + ". It opens once your parent says yes.", true);
        } else if (v.kind == StoreRules.Kind.ASK) {
            Agent.addAppRequest(this, "storeapp", a.pkg, a.name);
            JSONArray l = askedList();
            l.put(a.pkg);
            Agent.prefs(this).edit().putString("storeAsked", l.toString()).apply();
            AgentService.requestSync();
            Say.it(this, "Sent to your parent. When they say yes, " + a.name + " can be installed here.", true);
        }
        refreshButtons();
    }

    private JSONArray askedList() {
        try {
            return new JSONArray(Agent.prefs(this).getString("storeAsked", "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    private boolean asked(String pkg) {
        JSONArray l = askedList();
        for (int i = 0; i < l.length(); i++) if (pkg.equals(l.optString(i))) return true;
        return false;
    }

    /** Installed but held (hidden) until the parent approves it. Android treats a hidden app as not installed. */
    private boolean held(String pkg) {
        if (Agent.getSet(this, "storeHeld").contains(pkg) || Agent.getSet(this, "dashHold").contains(pkg)) return true;
        try {
            getPackageManager().getPackageInfo(pkg, android.content.pm.PackageManager.MATCH_UNINSTALLED_PACKAGES);
            return !installed(pkg) && Agent.getSet(this, "hidden").contains(pkg);
        } catch (Exception e) {
            return false;
        }
    }

    /** Google Play has a newer version than the one on the phone. */
    private boolean newer(PlayAnon.StoreApp a) {
        if (a.versionCode <= 0) return false;
        try {
            return getPackageManager().getPackageInfo(a.pkg, 0).getLongVersionCode() < a.versionCode;
        } catch (Exception e) {
            return false;
        }
    }

    private boolean installed(String pkg) {
        try {
            getPackageManager().getPackageInfo(pkg, 0);
            return true;
        } catch (Exception e) {
            return false;
        }
    }
}
