package com.familymdm.agent;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Typeface;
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
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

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
public class StoreActivity extends Activity {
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
    private final Map<String, Button> buttons = new LinkedHashMap<>();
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

    private void build() {
        buttons.clear();
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        int pad = Ui.dp(this, 20);
        root.setPadding(pad, Ui.dp(this, 12), pad, pad);
        if (open != null) buildApp(root, open);
        else buildList(root);
        Ui.setScreen(this, root, Ui.NAV_APPS);
        refreshButtons();
    }

    private void buildList(LinearLayout root) {
        Ui.add(root, Ui.banner(this, "App store"), 0);
        // Search
        LinearLayout bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        EditText field = Ui.field(this, "Search apps");
        field.setSingleLine(true);
        field.setImeOptions(EditorInfo.IME_ACTION_SEARCH);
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
        bar.addView(field, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        ImageView sb = Ui.icon(this, R.drawable.ic_search_line, Ui.th(this).onAccent);
        sb.setPadding(Ui.dp(this, 13), Ui.dp(this, 13), Ui.dp(this, 13), Ui.dp(this, 13));
        sb.setBackground(Ui.shape(Ui.th(this).accent, Ui.dp(this, 16), 0, 0));
        sb.setContentDescription("Search");
        sb.setOnClickListener(v -> go.run());
        LinearLayout.LayoutParams sbl = new LinearLayout.LayoutParams(Ui.dp(this, 50), Ui.dp(this, 50));
        sbl.leftMargin = Ui.dp(this, 8);
        bar.addView(sb, sbl);
        Ui.add(root, bar, 12);

        // Categories the parent left open
        List<String> cats = openCategories();
        if (!cats.isEmpty()) {
            HorizontalScrollView hs = new HorizontalScrollView(this);
            hs.setHorizontalScrollBarEnabled(false);
            LinearLayout chips = new LinearLayout(this);
            for (String id : cats) {
                boolean on = query.isEmpty() && id.equals(category);
                TextView b = Ui.pill(this, CATEGORIES.get(id), on, v -> {
                    query = "";
                    category = id;
                    load();
                });
                if (!on) b.setTextColor(Ui.th(this).text);
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                lp.rightMargin = Ui.dp(this, 8);
                chips.addView(b, lp);
            }
            hs.addView(chips);
            Ui.add(root, hs, 12);
        }

        if (!query.isEmpty()) Ui.add(root, Ui.sectionLabel(this, "Results for \"" + query + "\""), 24);
        else if (category != null) Ui.add(root, Ui.sectionLabel(this, "Popular in " + CATEGORIES.get(category)), 24);

        if (loading) {
            Ui.add(root, Ui.body(this, "Looking…", true), 12);
            return;
        }
        if (error != null) {
            TextView e = Ui.body(this, "Couldn't reach Google Play: " + error, false);
            e.setTextColor(Ui.th(this).warn);
            Ui.add(root, e, 12);
            Ui.add(root, Ui.button(this, "Try again", Ui.TONAL, v -> load()), 10);
            return;
        }
        if (results == null) {
            Ui.add(root, Ui.body(this, "Search for an app by name, or pick a kind of app above.", true), 12);
            return;
        }
        int shown = 0, hidden = 0;
        for (PlayAnon.StoreApp a : results) {
            StoreRules.Verdict v = StoreRules.check(this, a);
            if (v.kind == StoreRules.Kind.HIDE) {
                hidden++;
                continue;
            }
            Ui.add(root, row(a, v), 10);
            shown++;
        }
        if (shown == 0) Ui.add(root, Ui.body(this, "Nothing found that's open on this phone.", true), 12);
        if (hidden > 0) Ui.add(root, Ui.body(this, hidden + (hidden == 1 ? " app isn't" : " apps aren't") + " shown: rated for older ages.", true), 12);
    }

    /** One result: icon, name, developer · ★ · age rating, and its button on the right. */
    private View row(PlayAnon.StoreApp a, StoreRules.Verdict v) {
        Ui.Row r = Ui.row(this, null);
        r.inset = Ui.dp(this, 78);
        r.setPadding(Ui.dp(this, 16), Ui.dp(this, 12), Ui.dp(this, 14), Ui.dp(this, 12));
        // App pages (description, ratings) only when the parent turns them on; otherwise just the name and the button.
        if (StoreRules.cfg(this).optBoolean("details", false)) {
            r.setClickable(true);
            r.setOnClickListener(x -> {
                open = a;
                build();
            });
        }
        ImageView icon = new ImageView(this);
        icon.setScaleType(ImageView.ScaleType.FIT_CENTER);
        WebImage.load(icon, a.iconUrl, Ui.dp(this, 48));
        icon.setBackground(Ui.shape(0, Ui.dp(this, 12), 0, 0));
        icon.setClipToOutline(true); // every app's picture with the same round corners
        r.addView(icon, new LinearLayout.LayoutParams(Ui.dp(this, 48), Ui.dp(this, 48)));
        LinearLayout text = new LinearLayout(this);
        text.setOrientation(LinearLayout.VERTICAL);
        text.setPadding(Ui.dp(this, 14), 0, Ui.dp(this, 8), 0);
        TextView name = Ui.body(this, a.name, false);
        name.setTextSize(16);
        name.setSingleLine(true);
        name.setEllipsize(TextUtils.TruncateAt.END);
        text.addView(name);
        TextView sub = Ui.body(this, line(a), true);
        sub.setSingleLine(true);
        sub.setEllipsize(TextUtils.TruncateAt.END);
        sub.setTextSize(13);
        text.addView(sub);
        r.addView(text, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        Button b = actionButton(a, v, true);
        if (b != null) r.addView(b, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return r;
    }

    private static String line(PlayAnon.StoreApp a) {
        List<String> bits = new ArrayList<>();
        if (!a.developer.isEmpty()) bits.add(a.developer);
        if (!a.rating.isEmpty()) bits.add(a.rating + " ★");
        if (!a.ageRating.isEmpty()) bits.add(a.ageRating);
        return TextUtils.join(" · ", bits);
    }

    /** The app's own page. */
    private void buildApp(LinearLayout root, PlayAnon.StoreApp a) {
        StoreRules.Verdict v = StoreRules.check(this, a);
        Button back = Ui.button(this, "‹ Back", Ui.TONAL, x -> onBackPressed());
        back.setMinWidth(0);
        back.setMinimumWidth(0);
        LinearLayout top = new LinearLayout(this);
        top.addView(back, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        Ui.add(root, top, 0);

        LinearLayout head = new LinearLayout(this);
        head.setGravity(Gravity.CENTER_VERTICAL);
        ImageView icon = new ImageView(this);
        WebImage.load(icon, a.iconUrl, Ui.dp(this, 80));
        head.addView(icon, new LinearLayout.LayoutParams(Ui.dp(this, 80), Ui.dp(this, 80)));
        LinearLayout t = new LinearLayout(this);
        t.setOrientation(LinearLayout.VERTICAL);
        t.setPadding(Ui.dp(this, 16), 0, 0, 0);
        t.addView(Ui.titleText(this, a.name));
        if (!a.developer.isEmpty()) {
            TextView dev = Ui.body(this, a.developer, false);
            dev.setTextColor(Ui.th(this).accent);
            t.addView(dev);
        }
        head.addView(t, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        Ui.add(root, head, 16);

        // ★ 4.6 · 10B+ downloads · Everyone · 182 MB
        List<String> stats = new ArrayList<>();
        if (!a.rating.isEmpty()) stats.add(a.rating + " ★");
        if (!a.downloads.isEmpty()) stats.add(a.downloads.replace(" downloads", "") + " downloads");
        if (!a.ageRating.isEmpty()) stats.add(a.ageRating);
        if (a.size > 0) stats.add(Math.round(a.size / 1048576.0) + " MB");
        if (!a.category.isEmpty()) stats.add(a.category);
        Ui.add(root, Ui.body(this, TextUtils.join("  ·  ", stats), true), 14);

        Button b = actionButton(a, v, false);
        if (b != null) Ui.add(root, b, 14);
        if (v.why != null && v.kind != StoreRules.Kind.OK && !installed(a.pkg) && !held(a.pkg)) Ui.add(root, Ui.body(this, v.why, true), 8);
        if (held(a.pkg)) Ui.add(root, Ui.body(this, "It is on the phone, but stays closed until your parent says yes.", true), 8);

        // No screenshots: just the app's icon (no pictures from apps that aren't allowed yet).
        if (false) {
            HorizontalScrollView hs = new HorizontalScrollView(this);
            hs.setHorizontalScrollBarEnabled(false);
            LinearLayout shots = new LinearLayout(this);
            int h = Ui.dp(this, 220);
            for (String u : a.screenshots) {
                ImageView s = new ImageView(this);
                s.setAdjustViewBounds(true);
                s.setScaleType(ImageView.ScaleType.FIT_CENTER);
                WebImage.load(s, u, h);
                LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, h);
                lp.rightMargin = Ui.dp(this, 8);
                shots.addView(s, lp);
            }
            hs.addView(shots);
            Ui.add(root, hs, 18);
        }
        if (!a.description.isEmpty()) {
            Ui.add(root, Ui.sectionLabel(this, "About this app"), 18);
            // Play sends the description as simple HTML (<b>, <br>): show it as text, not as code.
            Ui.add(root, Ui.body(this, android.text.Html.fromHtml(a.description, android.text.Html.FROM_HTML_MODE_COMPACT).toString().trim(), false), 8);
        }
    }

    /** Install / Ask / Open / Installed / progress, depending on the rules and what's happening. */
    private Button actionButton(PlayAnon.StoreApp a, StoreRules.Verdict v, boolean small) {
        Button b = Ui.button(this, "", small ? Ui.TONAL : Ui.FILLED, x -> act(a));
        if (small) {
            b.setMinWidth(0);
            b.setMinimumWidth(0);
            b.setMinHeight(Ui.dp(this, 38));
            b.setMinimumHeight(Ui.dp(this, 38));
            b.setTextSize(14);
            b.setPadding(Ui.dp(this, 16), 0, Ui.dp(this, 16), 0);
        }
        b.setTag(v);
        buttons.put(a.pkg, b);
        label(b, a, v);
        return b;
    }

    private void label(Button b, PlayAnon.StoreApp a, StoreRules.Verdict v) {
        UpdateQueue.Item it = UpdateQueue.get(a.pkg);
        boolean installed = installed(a.pkg);
        String text;
        boolean enabled = true;
        if (it != null && (it.state == UpdateQueue.State.WAITING || it.state == UpdateQueue.State.DOWNLOADING)) {
            text = it.state == UpdateQueue.State.WAITING ? "Waiting…" : Math.round(it.fraction() * 100) + "%";
            enabled = false;
        } else if (it != null && it.state == UpdateQueue.State.INSTALLING) {
            text = "Installing…";
            enabled = false;
        } else if (held(a.pkg)) {
            text = "Waiting for your parent's OK";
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
    }

    private void refreshButtons() {
        for (Map.Entry<String, Button> e : buttons.entrySet()) {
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
