package com.familymdm.web;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.text.InputType;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.EditText;
import android.widget.ImageButton;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.Toast;

import org.mozilla.geckoview.AllowOrDeny;
import org.mozilla.geckoview.GeckoResult;
import org.mozilla.geckoview.GeckoSession;
import org.mozilla.geckoview.GeckoView;
import org.mozilla.geckoview.WebRequestError;

import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** One page with an address bar. Every address, also one inside a frame, goes past LockGuard first (Rules). */
public class MainActivity extends Activity {
    private static final String HOME = "https://www.google.com/";
    private static final ExecutorService asking = Executors.newFixedThreadPool(4);

    static MainActivity live;

    private GeckoSession session;
    private EditText bar;
    private ProgressBar progress;
    private boolean canGoBack;
    /** The page that was refused last: what "Ask" on the page that says so is about. */
    private String refused;
    private String shown = "";

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        LinearLayout all = new LinearLayout(this);
        all.setOrientation(LinearLayout.VERTICAL);
        all.setFitsSystemWindows(true);
        LinearLayout top = new LinearLayout(this);
        bar = new EditText(this);
        bar.setSingleLine(true);
        bar.setHint("Search or type an address");
        bar.setSelectAllOnFocus(true);
        bar.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        bar.setImeOptions(EditorInfo.IME_ACTION_GO);
        bar.setOnEditorActionListener((v, action, event) -> {
            go(bar.getText().toString().trim());
            return true;
        });
        bar.setTextSize(16);
        bar.setTextColor(getColor(R.color.words));
        bar.setHintTextColor(getColor(R.color.quiet));
        bar.setBackgroundResource(R.drawable.field);
        bar.setPadding(px(16), 0, px(16), 0);
        top.setPadding(px(4), px(6), px(4), px(6));
        top.setGravity(android.view.Gravity.CENTER_VERTICAL);
        top.addView(icon(R.drawable.ic_home, "Home", () -> open(HOME)), new LinearLayout.LayoutParams(px(44), px(44)));
        top.addView(bar, new LinearLayout.LayoutParams(0, px(44), 1));
        top.addView(icon(R.drawable.ic_again, "Load again", () -> open(shown.isEmpty() ? HOME : shown)), new LinearLayout.LayoutParams(px(44), px(44)));
        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setVisibility(View.INVISIBLE);
        GeckoView view = new GeckoView(this);
        all.addView(top);
        all.addView(progress, new LinearLayout.LayoutParams(-1, px(3)));
        all.addView(view, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(all);

        session = new GeckoSession();
        session.setNavigationDelegate(navigation);
        session.setProgressDelegate(new GeckoSession.ProgressDelegate() {
            @Override
            public void onProgressChange(GeckoSession s, int percent) {
                progress.setProgress(percent);
                progress.setVisibility(percent < 100 ? View.VISIBLE : View.INVISIBLE);
            }
        });
        session.setContentDelegate(new GeckoSession.ContentDelegate() {
            @Override
            public void onCrash(GeckoSession s) {
                back();
            }

            @Override
            public void onKill(GeckoSession s) {
                back();
            }

            private void back() {
                session.open(Engine.get(MainActivity.this));
                open(shown.isEmpty() ? HOME : shown);
            }
        });
        session.setPermissionDelegate(permissions);
        session.open(Engine.get(this));
        view.setSession(session);
        live = this;
        fromOutside(getIntent());
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        if (i.getData() != null) fromOutside(i);
    }

    private void fromOutside(Intent i) {
        if (Engine.TAP.equals(i.getAction())) {
            if (Engine.tapped(i.getStringExtra("key"))) {
                if (shown.isEmpty()) open(HOME); // the website opens its own page over this
                return;
            }
            String site = i.getStringExtra("site");
            open(site != null && site.startsWith("https://") ? site : HOME);
            return;
        }
        String u = i.getDataString();
        open(u != null && (u.startsWith("http://") || u.startsWith("https://")) ? u : HOME);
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

    private void go(String typed) {
        if (typed.isEmpty()) return;
        bar.clearFocus();
        getSystemService(InputMethodManager.class).hideSoftInputFromWindow(bar.getWindowToken(), 0);
        if (typed.matches("(?i)https?://.+")) open(typed);
        else if (!typed.contains(" ") && typed.matches("(?i)[a-z0-9-]+(\\.[a-z0-9-]+)*\\.[a-z]{2,}([:/?#].*)?")) open("https://" + typed);
        else asking.execute(() -> {
            String u = Rules.search(getApplicationContext(), typed);
            runOnUiThread(() -> {
                if (u == null) Toast.makeText(this, "Searching is turned off. Type a full address, like example.com.", Toast.LENGTH_LONG).show();
                else open(u);
            });
        });
    }

    /** The page a tapped notification wants. */
    GeckoSession forNotification(String url) {
        open(url);
        return session;
    }

    private Runnable afterAsking;
    private final GeckoSession.PermissionDelegate permissions = new GeckoSession.PermissionDelegate() {
        @Override
        public GeckoResult<Integer> onContentPermissionRequest(GeckoSession s, ContentPermission p) {
            if (p.permission == PERMISSION_AUTOPLAY_INAUDIBLE || p.permission == PERMISSION_AUTOPLAY_AUDIBLE) return GeckoResult.fromValue(ContentPermission.VALUE_ALLOW);
            if (p.permission != PERMISSION_DESKTOP_NOTIFICATION) return GeckoResult.fromValue(ContentPermission.VALUE_DENY);
            GeckoResult<Integer> out = new GeckoResult<>();
            String host = android.net.Uri.parse(p.uri).getHost();
            new android.app.AlertDialog.Builder(MainActivity.this).setMessage("Let " + host + " send you notifications?")
                    .setPositiveButton("Allow", (d, w) -> {
                        if (Engine.mayNotify(MainActivity.this)) {
                            out.complete(ContentPermission.VALUE_ALLOW);
                            return;
                        }
                        afterAsking = () -> out.complete(Engine.mayNotify(MainActivity.this) ? ContentPermission.VALUE_ALLOW : ContentPermission.VALUE_DENY);
                        requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 7);
                    })
                    .setNegativeButton("Don’t allow", (d, w) -> out.complete(ContentPermission.VALUE_DENY))
                    .setOnCancelListener(d -> out.complete(ContentPermission.VALUE_PROMPT)).show();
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

    private int asked;

    /** The engine does not ask about addresses the app itself opens: LockGuard is asked here, before anything of the page is fetched. */
    private void open(String url) {
        int mine = ++asked;
        asking.execute(() -> {
            Rules.Answer a = Rules.page(getApplicationContext(), url);
            runOnUiThread(() -> {
                if (mine != asked || isDestroyed()) return; // something else was opened meanwhile
                if (a.allow) session.load(new GeckoSession.Loader().uri(a.url));
                else refuse(url, a.html);
            });
        });
    }

    private void refuse(String url, String html) {
        android.util.Log.i("LockGuardWeb", "refused " + android.net.Uri.parse(url).getHost());
        runOnUiThread(() -> {
            refused = url;
            shown = url;
            bar.setText(url);
            // A moment later: the engine first finishes stopping the refused page, and that would empty this one as well.
            int mine = ++asked;
            bar.postDelayed(() -> {
                if (mine == asked && !isDestroyed()) session.load(new GeckoSession.Loader().data(html.getBytes(java.nio.charset.StandardCharsets.UTF_8), "text/html;charset=utf-8"));
            }, 300);
        });
    }

    private GeckoResult<AllowOrDeny> judge(String url, boolean wholePage) {
        if (url.startsWith("mdmguard:")) {
            if (wholePage) button(url);
            return GeckoResult.deny();
        }
        if (url.startsWith("about:blank") || url.startsWith("about:srcdoc") || url.startsWith("data:") || url.startsWith("blob:")) return GeckoResult.allow();
        if (!url.startsWith("http://") && !url.startsWith("https://")) return GeckoResult.deny();
        GeckoResult<AllowOrDeny> out = new GeckoResult<>();
        asking.execute(() -> {
            Rules.Answer a = Rules.page(getApplicationContext(), url);
            boolean same = a.url.equals(url);
            out.complete(a.allow && same ? AllowOrDeny.ALLOW : AllowOrDeny.DENY);
            if (!wholePage) return;
            if (!a.allow) refuse(url, a.html);
            else if (!same) runOnUiThread(() -> open(a.url)); // SafeSearch put in
        });
        return out;
    }

    private final GeckoSession.NavigationDelegate navigation = new GeckoSession.NavigationDelegate() {
        @Override
        public GeckoResult<AllowOrDeny> onLoadRequest(GeckoSession s, LoadRequest r) {
            return judge(r.uri, true);
        }

        @Override
        public GeckoResult<AllowOrDeny> onSubframeLoadRequest(GeckoSession s, LoadRequest r) {
            return judge(r.uri, false);
        }

        @Override
        public GeckoResult<String> onLoadError(GeckoSession s, String url, WebRequestError e) {
            android.util.Log.w("LockGuardWeb", "did not open: " + e.code + " " + e.category);
            String why = e.category == WebRequestError.ERROR_CATEGORY_SECURITY ? "This site's connection could not be checked, so it was not opened." : "Check the internet and the address, and try again.";
            if (url != null && url.startsWith("http")) shown = url;
            return GeckoResult.fromValue("data:text/html;charset=utf-8," + android.net.Uri.encode("<!doctype html><meta name=viewport content='width=device-width'><meta name=color-scheme content='light dark'><body style='font:18px sans-serif;padding:32px'><h2>The page did not open</h2><p>" + why));
        }

        @Override
        public GeckoResult<GeckoSession> onNewSession(GeckoSession s, String url) {
            open(url); // a link that wants a window of its own opens here
            return null;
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
            if (!bar.hasFocus()) bar.setText(url);
            // Some sites (YouTube) change the page without loading one: those are asked about here.
            if (moved) asking.execute(() -> {
                Rules.Answer a = Rules.page(getApplicationContext(), url);
                if (!a.allow) refuse(url, a.html);
            });
        }
    };

    /** The buttons on LockGuard's own pages. */
    private void button(String url) {
        String what = url.replaceFirst("^mdmguard:/*", "").replaceFirst("[/?#].*$", "");
        String about = refused;
        if (what.equals("request") && about != null) asking.execute(() -> {
            boolean sent = Rules.ask(getApplicationContext(), about);
            runOnUiThread(() -> Toast.makeText(this, sent ? "Asked." : "It could not be sent.", Toast.LENGTH_LONG).show());
        });
        else if (what.equals("back") && canGoBack) session.goBack();
        else open(HOME);
    }

    @Override
    public void onBackPressed() {
        if (canGoBack) session.goBack();
        else moveTaskToBack(true);
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        if (live == this) live = null;
        session.close();
    }
}
