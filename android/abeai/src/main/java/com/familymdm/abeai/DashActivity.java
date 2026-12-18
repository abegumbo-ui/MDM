package com.familymdm.abeai;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

/**
 * The family dashboard, inside this app: every phone, every setting, and Abe (who asks which phone a request is
 * about). When Abe's rules aren't sure, the page asks the model on this phone through window.AbeAiApp.
 */
public class DashActivity extends Activity {
    private static final int BG = 0xFF0F172A, TEXT = 0xFFF1F5F9, MUTED = 0xFF94A3B8, ACCENT = 0xFF7C3AED;
    private static final int PICK_FILE = 7;
    private WebView web;
    private ValueCallback<Uri[]> fileCb;
    private boolean triedBackup;

    private SharedPreferences prefs() { return Models.prefs(this); }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().setStatusBarColor(Color.BLACK);
        getWindow().setNavigationBarColor(BG);
        SelfUpdate.check(this, null);
        String addr = prefs().getString("dash", "");
        if (addr.isEmpty()) {
            String[] fromLockGuard = lockGuardAddress();
            if (fromLockGuard != null) {
                addr = fromLockGuard[0];
                prefs().edit().putString("dash", addr).putString("dashBackup", fromLockGuard[1]).apply();
            }
        }
        if (addr.isEmpty()) askAddress(null);
        else open(addr);
    }

    /** The dashboard's address from LockGuard on this phone (the Pi first, Cloudflare as the backup), if it's here. */
    private String[] lockGuardAddress() {
        try {
            Bundle r = getContentResolver().call(Uri.parse("content://com.familymdm.agent.provider"), "dashboardAddress", null, null);
            if (r == null) return null;
            String p = clean(r.getString("primary")), bk = clean(r.getString("backup")), s = clean(r.getString("server"));
            String main = !p.isEmpty() ? p : s;
            if (main.isEmpty()) return null;
            return new String[]{main, !bk.isEmpty() && !bk.equals(main) ? bk : ""};
        } catch (Throwable t) {
            return null;
        }
    }

    private static String clean(String u) {
        if (u == null) return "";
        u = u.trim();
        while (u.endsWith("/")) u = u.substring(0, u.length() - 1);
        if (!u.isEmpty() && !u.startsWith("http")) u = "https://" + u;
        return u;
    }

    private Button button(String label, boolean primary, View.OnClickListener l) {
        Button x = new Button(this);
        x.setText(label);
        x.setAllCaps(false);
        x.setTextSize(13);
        x.setTextColor(Color.WHITE);
        GradientDrawable g = new GradientDrawable();
        g.setColor(primary ? ACCENT : 0xFF334155);
        g.setCornerRadius(dp(10));
        x.setBackground(g);
        x.setMinHeight(0);
        x.setMinimumHeight(0);
        x.setPadding(dp(12), dp(6), dp(12), dp(6));
        x.setOnClickListener(l);
        return x;
    }

    /** First time (or "Address"): where the family dashboard is. */
    private void askAddress(String error) {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(BG);
        root.setPadding(dp(20), dp(40), dp(20), dp(20));
        TextView t = new TextView(this);
        t.setText("Your family dashboard");
        t.setTextSize(24);
        t.setTextColor(TEXT);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        root.addView(t);
        TextView s = new TextView(this);
        s.setText((error != null ? error + "\n\n" : "") + "Type the dashboard's address, the same one you open in the browser. You sign in once; then every phone, every setting and Abe are here.");
        s.setTextSize(15);
        s.setTextColor(MUTED);
        s.setPadding(0, dp(8), 0, dp(14));
        root.addView(s);
        EditText in = new EditText(this);
        in.setText(prefs().getString("dash", ""));
        in.setHint("https://…");
        in.setHintTextColor(MUTED);
        in.setTextColor(TEXT);
        in.setSingleLine(true);
        in.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        root.addView(in);
        LinearLayout row = new LinearLayout(this);
        row.setGravity(Gravity.END);
        row.setPadding(0, dp(12), 0, 0);
        row.addView(button("AI model", false, v -> startActivity(new Intent(this, MainActivity.class).putExtra("manage", true))));
        View gap = new View(this);
        row.addView(gap, new LinearLayout.LayoutParams(dp(10), 1));
        row.addView(button("Open", true, v -> {
            String a = clean(in.getText().toString());
            if (a.isEmpty() || !a.startsWith("https://")) { askAddress("That needs to be an https:// address."); return; }
            prefs().edit().putString("dash", a).remove("dashBackup").apply();
            open(a);
        }));
        root.addView(row);
        web = null;
        setContentView(root);
    }

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    private void open(String addr) {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(BG);

        LinearLayout bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(Color.BLACK);
        bar.setPadding(dp(16), dp(8), dp(10), dp(8));
        Button title = button("Abe", true, v -> { if (web != null) web.evaluateJavascript("window.__abeToggle&&window.__abeToggle()", null); });
        title.setText("Abe");
        title.setTextSize(15);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        bar.addView(title, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        bar.addView(new View(this), new LinearLayout.LayoutParams(0, 1, 1));
        bar.addView(button("AI model", false, v -> startActivity(new Intent(this, MainActivity.class).putExtra("manage", true))));
        View gap = new View(this);
        bar.addView(gap, new LinearLayout.LayoutParams(dp(8), 1));
        bar.addView(button("Address", false, v -> askAddress(null)));
        root.addView(bar);

        web = new WebView(this);
        WebSettings ws = web.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setTextZoom(100);
        ws.setUseWideViewPort(true);      // honour the page's own "width=device-width": the phone layout, not a 980 px page
        ws.setLoadWithOverviewMode(false);
        ws.setSupportZoom(false);
        CookieManager.getInstance().setAcceptCookie(true);
        web.addJavascriptInterface(new Bridge(), "AbeAiApp");
        final String host = Uri.parse(addr).getHost();
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                String h = u.getHost();
                String backup = prefs().getString("dashBackup", "");
                if (h != null && (h.equals(host) || (!backup.isEmpty() && h.equals(Uri.parse(backup).getHost())))) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (!r.isForMainFrame()) return;
                // The Pi didn't answer (away from home, or it's off): the Cloudflare backup, once.
                String backup = prefs().getString("dashBackup", "");
                if (!triedBackup && !backup.isEmpty()) { triedBackup = true; v.loadUrl(backup + "/"); return; }
                askAddress("Couldn't reach " + r.getUrl().getHost() + ": " + e.getDescription() + ".");
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                try {
                    startActivityForResult(p.createIntent(), PICK_FILE);
                } catch (Exception e) {
                    fileCb = null;
                    return false;
                }
                return true;
            }
        });
        root.addView(web, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        setContentView(root);
        triedBackup = false;
        web.loadUrl(addr + "/");
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == PICK_FILE && fileCb != null) {
            fileCb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data));
            fileCb = null;
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    /** What the dashboard page can call. Only the model (on this phone) and the model screen: nothing else. */
    private class Bridge {
        @JavascriptInterface
        public void abeAiRewrite(String text, String apps, String cb) {
            final String said = text == null ? "" : text.length() > 800 ? text.substring(0, 800) : text;
            final String list = apps == null ? "" : apps.length() > 4000 ? apps.substring(0, 4000) : apps;
            new Thread(() -> {
                JSONObject o = new JSONObject();
                try {
                    Models.Model m = Models.active(DashActivity.this);
                    if (m == null) o.put("error", "no-model");
                    else {
                        long t0 = System.currentTimeMillis();
                        try {
                            o.put("text", Brain.rewrite(DashActivity.this, said, list));
                            o.put("ms", System.currentTimeMillis() - t0);
                            o.put("model", m.name);
                        } catch (Throwable t) {
                            o.put("error", String.valueOf(t.getMessage()));
                        }
                    }
                } catch (Exception ignored) { }
                final String js = "window.__abeAi&&window.__abeAi(" + JSONObject.quote(cb == null ? "" : cb) + "," + o + ")";
                runOnUiThread(() -> { if (web != null) web.evaluateJavascript(js, null); });
            }, "abe-ai-dash").start();
        }

        @JavascriptInterface
        public String model() {
            Models.Model m = Models.active(DashActivity.this);
            return m == null ? "" : m.name;
        }

        @JavascriptInterface
        public void openModels() {
            runOnUiThread(() -> startActivity(new Intent(DashActivity.this, MainActivity.class).putExtra("manage", true)));
        }
    }
}
