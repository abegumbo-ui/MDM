package com.familymdm.web;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.EditText;
import android.widget.ImageButton;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.mozilla.geckoview.AllowOrDeny;
import org.mozilla.geckoview.GeckoResult;
import org.mozilla.geckoview.GeckoSession;
import org.mozilla.geckoview.GeckoView;
import org.mozilla.geckoview.WebRequestError;
import org.mozilla.geckoview.WebResponse;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** The browser's screen: an address bar and tabs. Every address, also one inside a frame, goes past LockGuard first (Rules). */
public class MainActivity extends Activity {
    private static final String HOME = "https://www.google.com/";
    private static final int MOST_TABS = 30;
    private static final ExecutorService asking = Executors.newFixedThreadPool(4);
    static MainActivity live;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final List<Tab> tabs = new ArrayList<>();
    private Tab now;
    private Questions questions;
    private GeckoView view;
    private LinearLayout all, top;
    private EditText bar;
    private TextView count;
    private ProgressBar progress;
    private boolean full;

    // ---------- the screen ----------

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        questions = new Questions(this);
        all = new LinearLayout(this);
        all.setOrientation(LinearLayout.VERTICAL);
        all.setFitsSystemWindows(true);
        top = new LinearLayout(this);
        top.setPadding(px(4), px(6), px(4), px(6));
        top.setGravity(Gravity.CENTER_VERTICAL);
        bar = new EditText(this);
        bar.setSingleLine(true);
        bar.setHint("Search or type an address");
        bar.setSelectAllOnFocus(true);
        bar.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        bar.setImeOptions(EditorInfo.IME_ACTION_GO);
        bar.setTextSize(16);
        bar.setTextColor(getColor(R.color.words));
        bar.setHintTextColor(getColor(R.color.quiet));
        bar.setBackgroundResource(R.drawable.field);
        bar.setPadding(px(16), 0, px(16), 0);
        bar.setOnEditorActionListener((v, action, event) -> {
            go(bar.getText().toString().trim());
            return true;
        });
        count = new TextView(this);
        count.setGravity(Gravity.CENTER);
        count.setTextColor(getColor(R.color.words));
        count.setBackgroundResource(R.drawable.tabs);
        count.setOnClickListener(v -> showTabs());
        LinearLayout.LayoutParams square = new LinearLayout.LayoutParams(px(28), px(28));
        square.setMargins(px(4), 0, px(10), 0);
        top.addView(icon(R.drawable.ic_home, "Home", () -> open(now, HOME)), new LinearLayout.LayoutParams(px(44), px(44)));
        top.addView(bar, new LinearLayout.LayoutParams(0, px(44), 1));
        top.addView(icon(R.drawable.ic_again, "Load again", () -> open(now, now.shown.isEmpty() ? HOME : now.shown)), new LinearLayout.LayoutParams(px(44), px(44)));
        top.addView(count, square);
        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setVisibility(View.INVISIBLE);
        view = new GeckoView(this);
        all.addView(top);
        all.addView(progress, new LinearLayout.LayoutParams(-1, px(3)));
        all.addView(view, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(all);
        live = this;

        // The tabs of last time. Their addresses are asked about again: the rules may have changed since.
        try {
            JSONArray before = new JSONArray(getPreferences(MODE_PRIVATE).getString("tabs", "[]"));
            for (int i = 0; i < before.length() && i < MOST_TABS; i++) {
                Tab t = new Tab();
                t.shown = t.title = before.getString(i);
                t.asleep = true;
                tabs.add(t);
            }
        } catch (Exception ignored) {
        }
        boolean wants = getIntent().getData() != null || Engine.TAP.equals(getIntent().getAction());
        if (tabs.isEmpty()) show(add());
        else show(tabs.get(Math.max(0, Math.min(tabs.size() - 1, getPreferences(MODE_PRIVATE).getInt("tab", 0)))));
        if (wants) fromOutside(getIntent());
        else if (now.asleep) wake(now);
        else open(now, HOME);
    }

    private int px(int dp) {
        return Math.round(dp * getResources().getDisplayMetrics().density);
    }

    private ImageButton icon(int picture, String name, Runnable press) {
        ImageButton b = new ImageButton(this);
        b.setImageResource(picture);
        b.setContentDescription(name);
        b.setBackground(null);
        b.setOnClickListener(v -> press.run());
        return b;
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        if (i.getData() != null || Engine.TAP.equals(i.getAction())) fromOutside(i);
    }

    private void fromOutside(Intent i) {
        if (Engine.TAP.equals(i.getAction())) {
            if (Engine.tapped(i.getStringExtra("key"))) {
                if (now.shown.isEmpty()) open(now, HOME); // the website opens its own page over this
                return;
            }
            String site = i.getStringExtra("site");
            open(forLink(), site != null && site.startsWith("https://") ? site : HOME);
            return;
        }
        String u = i.getDataString();
        open(forLink(), u != null && (u.startsWith("http://") || u.startsWith("https://")) ? u : HOME);
    }

    /** A link from another app gets a tab of its own, except over an empty one. */
    private Tab forLink() {
        if (now != null && now.shown.isEmpty() || tabs.size() >= MOST_TABS) return now;
        Tab t = add();
        show(t);
        return t;
    }

    /** The page a tapped notification wants. */
    GeckoSession forNotification(String url) {
        Tab t = forLink();
        open(t, url);
        return t.session;
    }

    private void go(String typed) {
        if (typed.isEmpty()) return;
        bar.clearFocus();
        getSystemService(InputMethodManager.class).hideSoftInputFromWindow(bar.getWindowToken(), 0);
        Tab t = now;
        if (typed.matches("(?i)https?://.+")) open(t, typed);
        else if (!typed.contains(" ") && typed.matches("(?i)[a-z0-9-]+(\\.[a-z0-9-]+)*\\.[a-z]{2,}([:/?#].*)?")) open(t, "https://" + typed);
        else asking.execute(() -> {
            String u = Rules.search(getApplicationContext(), typed);
            runOnUiThread(() -> {
                if (u == null) Toast.makeText(this, "Searching is turned off. Type a full address, like example.com.", Toast.LENGTH_LONG).show();
                else open(t, u);
            });
        });
    }

    // ---------- tabs ----------

    private Tab add() {
        Tab t = new Tab();
        tabs.add(t);
        return t;
    }

    private void show(Tab t) {
        if (now == t) return;
        if (full && now != null) now.session.exitFullScreen();
        if (now != null) {
            view.releaseSession();
            now.session.setActive(false);
        }
        now = t;
        if (!t.session.isOpen()) t.session.open(Engine.get(this));
        view.setSession(t.session);
        t.session.setActive(true);
        bar.setText(t.shown);
        progress.setVisibility(View.INVISIBLE);
        counted();
    }

    private void wake(Tab t) {
        t.asleep = false;
        open(t, t.shown.isEmpty() ? HOME : t.shown);
    }

    private void close(Tab t) {
        int at = tabs.indexOf(t);
        if (at < 0) return;
        tabs.remove(at);
        if (t == now) {
            Tab next = tabs.isEmpty() ? add() : tabs.get(Math.max(0, at - 1));
            show(next);
            if (next.asleep) wake(next);
            else if (next.shown.isEmpty()) open(next, HOME);
        }
        t.session.close();
        counted();
    }

    private void counted() {
        count.setText(String.valueOf(tabs.size()));
        count.setContentDescription(tabs.size() + (tabs.size() == 1 ? " tab" : " tabs"));
    }

    private void showTabs() {
        LinearLayout list = new LinearLayout(this);
        list.setOrientation(LinearLayout.VERTICAL);
        list.setPadding(px(12), px(8), px(12), 0);
        ScrollView scroll = new ScrollView(this);
        scroll.addView(list);
        AlertDialog d = new AlertDialog.Builder(this).setView(scroll).setPositiveButton("New tab", (x, w) -> {
            if (tabs.size() >= MOST_TABS) {
                Toast.makeText(this, "Close a tab first.", Toast.LENGTH_LONG).show();
                return;
            }
            Tab t = add();
            show(t);
            open(t, HOME);
        }).setNegativeButton("Back", null).create();
        for (Tab t : new ArrayList<>(tabs)) {
            LinearLayout row = new LinearLayout(this);
            row.setGravity(Gravity.CENTER_VERTICAL);
            TextView name = new TextView(this);
            String host = t.shown.startsWith("http") ? Uri.parse(t.shown).getHost() : null;
            name.setText(!t.title.isEmpty() && !t.title.startsWith("http") ? t.title : host != null ? host : "New tab");
            name.setSingleLine(true);
            name.setEllipsize(android.text.TextUtils.TruncateAt.END);
            name.setTextSize(17);
            name.setTextColor(getColor(R.color.words));
            name.setTypeface(null, t == now ? android.graphics.Typeface.BOLD : android.graphics.Typeface.NORMAL);
            name.setPadding(px(8), px(14), px(8), px(14));
            name.setOnClickListener(v -> {
                d.dismiss();
                show(t);
                if (t.asleep) wake(t);
            });
            row.addView(name, new LinearLayout.LayoutParams(0, -2, 1));
            row.addView(icon(R.drawable.ic_close, "Close " + name.getText(), () -> {
                close(t);
                list.removeView(row);
                if (list.getChildCount() == 0) d.dismiss();
            }), new LinearLayout.LayoutParams(px(44), px(44)));
            list.addView(row);
        }
        d.show();
    }

    // ---------- LockGuard is asked ----------

    /** The engine does not ask about addresses the app itself opens: LockGuard is asked here, before anything of the page is fetched. */
    private void open(Tab t, String url) {
        int mine = ++t.asked;
        t.asleep = false;
        asking.execute(() -> {
            Rules.Answer a = Rules.page(getApplicationContext(), url);
            runOnUiThread(() -> {
                if (mine != t.asked || isDestroyed() || !tabs.contains(t)) return; // something else was opened meanwhile
                if (!t.session.isOpen()) t.session.open(Engine.get(this));
                if (a.allow) t.session.load(new GeckoSession.Loader().uri(a.url));
                else refuse(t, url, a.html);
            });
        });
    }

    private void refuse(Tab t, String url, String html) {
        android.util.Log.i("LockGuardWeb", "refused " + Uri.parse(url).getHost());
        runOnUiThread(() -> {
            t.refused = t.shown = url;
            t.title = String.valueOf(Uri.parse(url).getHost());
            if (t == now) bar.setText(url);
            // A moment later: the engine first finishes stopping the refused page, and that would empty this one as well.
            int mine = ++t.asked;
            main.postDelayed(() -> {
                if (mine == t.asked && t.session.isOpen()) t.session.load(new GeckoSession.Loader().data(html.getBytes(StandardCharsets.UTF_8), "text/html;charset=utf-8"));
            }, 300);
        });
    }

    private GeckoResult<AllowOrDeny> judge(Tab t, String url, boolean wholePage) {
        if (url.startsWith("mdmguard:")) {
            if (wholePage) button(t, url);
            return GeckoResult.deny();
        }
        if (url.startsWith("about:blank") || url.startsWith("about:srcdoc") || url.startsWith("data:") || url.startsWith("blob:")) return GeckoResult.allow();
        if (!url.startsWith("http://") && !url.startsWith("https://")) {
            if (wholePage) otherApp(url);
            return GeckoResult.deny();
        }
        GeckoResult<AllowOrDeny> out = new GeckoResult<>();
        asking.execute(() -> {
            Rules.Answer a = Rules.page(getApplicationContext(), url);
            boolean same = a.url.equals(url);
            out.complete(a.allow && same ? AllowOrDeny.ALLOW : AllowOrDeny.DENY);
            if (!wholePage) return;
            if (!a.allow) refuse(t, url, a.html);
            else if (!same) runOnUiThread(() -> open(t, a.url)); // SafeSearch put in
        });
        return out;
    }

    /** Only calling, writing and the map: other links into apps would be a way around the rules for apps. */
    private void otherApp(String url) {
        String kind = String.valueOf(Uri.parse(url).getScheme());
        if (!kind.matches("tel|mailto|sms|smsto|geo")) return;
        try {
            startActivity(new Intent(kind.equals("tel") ? Intent.ACTION_DIAL : Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (RuntimeException e) {
            Toast.makeText(this, "Nothing on this phone opens that.", Toast.LENGTH_LONG).show();
        }
    }

    /** The buttons on LockGuard's own pages. */
    private void button(Tab t, String url) {
        String what = url.replaceFirst("^mdmguard:/*", "").replaceFirst("[/?#].*$", "");
        String about = t.refused;
        if (what.equals("request") && about != null) asking.execute(() -> {
            boolean sent = Rules.ask(getApplicationContext(), about);
            runOnUiThread(() -> Toast.makeText(this, sent ? "Asked." : "It could not be sent.", Toast.LENGTH_LONG).show());
        });
        else if (what.equals("back") && t.canGoBack) t.session.goBack();
        else open(t, HOME);
    }

    /** While the browser is in front, the time counts for the site on the screen; closing hours and used-up time also reach a page that is open already. */
    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            Tab t = now;
            String url = t == null ? "" : t.shown;
            if (url.startsWith("http") && !url.equals(t.refused)) asking.execute(() -> {
                String html = Rules.tick(getApplicationContext(), url);
                if (html != null && url.equals(t.shown)) refuse(t, url, html);
            });
            main.postDelayed(this, 5000);
        }
    };

    // ---------- one tab ----------

    private final class Tab implements GeckoSession.NavigationDelegate, GeckoSession.ContentDelegate, GeckoSession.ProgressDelegate {
        final GeckoSession session = new GeckoSession();
        String shown = "", title = "", refused;
        boolean canGoBack, asleep;
        int asked;

        Tab() {
            session.setNavigationDelegate(this);
            session.setContentDelegate(this);
            session.setProgressDelegate(this);
            session.setPermissionDelegate(permissions);
            session.setPromptDelegate(questions);
        }

        @Override
        public GeckoResult<AllowOrDeny> onLoadRequest(GeckoSession s, LoadRequest r) {
            return judge(this, r.uri, true);
        }

        @Override
        public GeckoResult<AllowOrDeny> onSubframeLoadRequest(GeckoSession s, LoadRequest r) {
            return judge(this, r.uri, false);
        }

        /** A page opens a window (signing in with Google does): it becomes a tab, once LockGuard has said yes. */
        @Override
        public GeckoResult<GeckoSession> onNewSession(GeckoSession s, String url) {
            GeckoResult<GeckoSession> out = new GeckoResult<>();
            asking.execute(() -> {
                boolean blank = url == null || url.isEmpty() || url.startsWith("about:blank");
                Rules.Answer a = blank ? null : Rules.page(getApplicationContext(), url);
                runOnUiThread(() -> {
                    if (isDestroyed() || tabs.size() >= MOST_TABS) {
                        out.complete(null);
                    } else if (a != null && !a.allow) {
                        out.complete(null);
                        Tab t = add();
                        show(t);
                        refuse(t, url, a.html);
                    } else {
                        Tab t = add();
                        out.complete(t.session); // the engine opens it itself
                        main.post(() -> {
                            if (tabs.contains(t)) show(t);
                        });
                    }
                });
            });
            return out;
        }

        @Override
        public GeckoResult<String> onLoadError(GeckoSession s, String url, WebRequestError e) {
            android.util.Log.w("LockGuardWeb", "did not open: " + e.code + " " + e.category);
            String why = e.category == WebRequestError.ERROR_CATEGORY_SECURITY ? "This site's connection could not be checked, so it was not opened." : "Check the internet and the address, and try again.";
            if (url != null && url.startsWith("http")) shown = url;
            return GeckoResult.fromValue("data:text/html;charset=utf-8," + Uri.encode("<!doctype html><meta name=viewport content='width=device-width'><meta name=color-scheme content='light dark'><body style='font:18px sans-serif;padding:32px'><h2>The page did not open</h2><p>" + why));
        }

        @Override
        public void onCanGoBack(GeckoSession s, boolean can) {
            canGoBack = can;
        }

        @Override
        public void onLocationChange(GeckoSession s, String url, List<GeckoSession.PermissionDelegate.ContentPermission> perms, Boolean byHand) {
            if (url == null || !url.startsWith("http")) return;
            boolean moved = !url.equals(shown);
            shown = url;
            refused = null;
            if (this == now && !bar.hasFocus()) bar.setText(url);
            // Some sites (YouTube) change the page without loading one: those are asked about here.
            if (moved) asking.execute(() -> {
                Rules.Answer a = Rules.page(getApplicationContext(), url);
                if (!a.allow && url.equals(shown)) refuse(this, url, a.html);
            });
        }

        @Override
        public void onTitleChange(GeckoSession s, String words) {
            if (words != null && !words.isEmpty() && shown.startsWith("http") && !shown.equals(refused)) title = words;
        }

        @Override
        public void onProgressChange(GeckoSession s, int percent) {
            if (this != now) return;
            progress.setProgress(percent);
            progress.setVisibility(percent < 100 && !full ? View.VISIBLE : View.INVISIBLE);
        }

        @Override
        public void onExternalResponse(GeckoSession s, WebResponse r) {
            Downloads.save(MainActivity.this, r);
        }

        @Override
        public void onCloseRequest(GeckoSession s) {
            close(this);
        }

        @Override
        public void onFullScreen(GeckoSession s, boolean on) {
            if (this == now) fullScreen(on);
        }

        @Override
        public void onCrash(GeckoSession s) {
            gone();
        }

        @Override
        public void onKill(GeckoSession s) {
            gone();
        }

        /** Android took the page away to free memory: it opens again when it is looked at. */
        private void gone() {
            if (this == now) {
                session.open(Engine.get(MainActivity.this));
                wake(this);
            } else asleep = true;
        }
    }

    private void fullScreen(boolean on) {
        full = on;
        top.setVisibility(on ? View.GONE : View.VISIBLE);
        progress.setVisibility(on ? View.GONE : View.INVISIBLE);
        all.setFitsSystemWindows(!on);
        if (on) all.setPadding(0, 0, 0, 0);
        if (android.os.Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController w = getWindow().getInsetsController();
            if (w != null) {
                w.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                if (on) w.hide(WindowInsets.Type.systemBars());
                else w.show(WindowInsets.Type.systemBars());
            }
        } else getWindow().getDecorView().setSystemUiVisibility(on ? View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY : 0);
        all.requestApplyInsets();
    }

    // ---------- permissions a site asks for ----------

    private Runnable afterAsking;
    private final GeckoSession.PermissionDelegate permissions = new GeckoSession.PermissionDelegate() {
        @Override
        public GeckoResult<Integer> onContentPermissionRequest(GeckoSession s, ContentPermission p) {
            if (p.permission == PERMISSION_AUTOPLAY_INAUDIBLE || p.permission == PERMISSION_MEDIA_KEY_SYSTEM_ACCESS || p.permission == PERMISSION_STORAGE_ACCESS) return GeckoResult.fromValue(ContentPermission.VALUE_ALLOW);
            if (p.permission != PERMISSION_DESKTOP_NOTIFICATION) return GeckoResult.fromValue(ContentPermission.VALUE_DENY);
            GeckoResult<Integer> out = new GeckoResult<>();
            boolean[] said = {false};
            new AlertDialog.Builder(MainActivity.this).setMessage("Let " + Uri.parse(p.uri).getHost() + " send you notifications?")
                    .setPositiveButton("Allow", (d, w) -> {
                        said[0] = true;
                        if (Engine.mayNotify(MainActivity.this)) {
                            out.complete(ContentPermission.VALUE_ALLOW);
                            return;
                        }
                        afterAsking = () -> out.complete(Engine.mayNotify(MainActivity.this) ? ContentPermission.VALUE_ALLOW : ContentPermission.VALUE_DENY);
                        requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 7);
                    })
                    .setNegativeButton("Don\u2019t allow", (d, w) -> {
                        said[0] = true;
                        out.complete(ContentPermission.VALUE_DENY);
                    })
                    .setOnDismissListener(d -> {
                        if (!said[0]) out.complete(ContentPermission.VALUE_PROMPT);
                    }).show();
            return out;
        }
    };

    @Override
    public void onRequestPermissionsResult(int request, String[] names, int[] results) {
        super.onRequestPermissionsResult(request, names, results);
        Runnable next = afterAsking;
        afterAsking = null;
        if (request == 7 && next != null) next.run();
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == Questions.PICK) questions.picked(result, data);
    }

    // ---------- coming and going ----------

    @Override
    protected void onResume() {
        super.onResume();
        if (now != null) now.session.setActive(true);
        main.removeCallbacks(tick);
        main.postDelayed(tick, 1500);
    }

    @Override
    protected void onPause() {
        super.onPause();
        main.removeCallbacks(tick);
        JSONArray open = new JSONArray();
        for (Tab t : tabs) open.put(t.shown);
        getPreferences(MODE_PRIVATE).edit().putString("tabs", open.toString()).putInt("tab", tabs.indexOf(now)).apply();
    }

    @Override
    public void onBackPressed() {
        if (full) now.session.exitFullScreen();
        else if (now.canGoBack) now.session.goBack();
        else if (tabs.size() > 1) close(now);
        else moveTaskToBack(true);
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        main.removeCallbacksAndMessages(null);
        if (live == this) live = null;
        for (Tab t : tabs) t.session.close();
    }
}
