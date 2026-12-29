package com.familymdm.agent;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

import java.security.MessageDigest;
import java.security.SecureRandom;

/**
 * The Administrator screen: the dashboard itself, for this phone only, so the app has every control the dashboard has
 * (and looks the same). Opened after the master code (AdminCodeActivity).
 *  - The app asks its server for a one-time ticket with its own phone login (/agent/admin-ticket) and opens the
 *    dashboard with it; the server signs this screen in to this one phone, for 30 minutes.
 *  - That sign-in also needs a secret only this screen sends (in its user agent, "LGPanel/<key>"), so the in-app
 *    Browser, which shares the app's cookies, can never use it.
 *  - No connection, or a phone used without a dashboard: the phone's own built-in screen opens instead (AdminActivity).
 *  - It closes by itself after 10 minutes without a touch, like the old screen; leaving it signs it out.
 */
public class PanelActivity extends Activity {
    private WebView web;
    private String origin;
    private final String key = randomHex(16);

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (!unlocked()) return;
        // Always the copy kept on the phone (Dash): it opens at once and needs no internet. What is changed here
        // is on the phone straight away and goes up to the dashboard (Raspberry Pi or Cloudflare) when it can.
        // (It used to ask the dashboard for a page first, so a slow or restarting server showed "couldn't load web page".)
        openLocal(null);
        if (true) return;
        LinearLayout wait = new LinearLayout(this);
        wait.setOrientation(LinearLayout.VERTICAL);
        wait.setGravity(Gravity.CENTER);
        wait.addView(new ProgressBar(this));
        TextView t = Ui.body(this, "Opening the dashboard for this phone…", true);
        t.setGravity(Gravity.CENTER);
        Ui.add(wait, t, 12);
        setContentView(wait);
        final String server = Agent.prefs(this).getString("server", "");
        final String token = Agent.prefs(this).getString("token", "");
        new Thread(() -> {
            try {
                JSONObject body = new JSONObject().put("keyHash", sha256(key));
                JSONObject r = Api.post(server + "/agent/admin-ticket", body, token);
                final String url = r.getString("url");
                runOnUiThread(() -> open(url));
            } catch (Exception e) {
                runOnUiThread(() -> openLocal("No internet right now: changes work on the phone at once and go to the dashboard when it is back."));
            }
        }, "panel-ticket").start();
    }

    /** The dashboard as the phone's browser shows it: its phone layout, with the page's own text size whatever the phone's font setting is.
     *  (It was forced to computer width and shrunk to fit, which cut things off; the page has its own "Computer view" under More now.) */
    private static void desktop(WebSettings s) {
        s.setTextZoom(100);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setSupportZoom(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
    }
    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private void open(String url) {
        if (isFinishing() || !url.startsWith("https://")) return;
        Uri u = Uri.parse(url);
        origin = u.getScheme() + "://" + u.getAuthority();
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportMultipleWindows(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setUserAgentString(s.getUserAgentString() + " LGPanel/" + key);
        desktop(s);
        web.addJavascriptInterface(new Bridge(), "LockGuardApp");
        web.setWebChromeClient(new WebChromeClient()); // the dashboard's confirm() and prompt() boxes
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri to = req.getUrl();
                // Stays on the dashboard; nothing else opens in here.
                return !(origin.equals(to.getScheme() + "://" + to.getAuthority()));
            }

            @Override
            public void onPageStarted(WebView view, String u, android.graphics.Bitmap icon) {
            }

            @Override
            public void onPageFinished(WebView view, String u) {
                // A dashboard older than this app (the Pi not updated yet) lacks what the app's own copy has, like the
                // assistant: then the app's own copy opens, and its changes go up to the dashboard afterwards.
                view.evaluateJavascript("(function(){return typeof fuzzyScore==='function'&&typeof assistantReply!=='function'})()", v -> {
                    if ("true".equals(v) && !isFinishing()) { openLocal("This dashboard is an older version: the app's own newer copy opened instead."); return; }
                    // Abe works on the phone: the app's own copy does the understanding, whichever server sent the page;
                    // only the finished changes go to the Pi (or Cloudflare), the same as the page's own buttons.
                    String own = ownAssistant();
                    if (own != null) view.evaluateJavascript(own, null);
                });
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, android.webkit.WebResourceError err) {
                if (req.isForMainFrame()) openLocal("The dashboard did not open (" + err.getDescription() + "): the settings open on the phone instead.");
            }
        });
        setContentView(web);
        web.loadUrl(url);
    }

    /**
     * The same screen with no dashboard or no internet: the dashboard page and its server code, built into the app
     * (web/panel.html -> server.js -> src/index.js), answering for this phone only. Changes are on the phone a moment later;
     * a phone that has a dashboard sends them up when it is back online.
     */
    private static String ownAbe;

    /** Abe (assistant.js) as this app carries it, ready to replace the page's copy: null if it can't be read. */
    private String ownAssistant() {
        if (ownAbe != null) return ownAbe;
        try (java.io.InputStream in = Dash.open(this, "assistant.js")) {
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            byte[] b = new byte[8192];
            for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
            String js = out.toString("UTF-8");
            // The module's own lines (export keywords, the browser-copy line) are taken out: what's left is one function.
            js = js.replaceAll("(?m)^export const ASSISTANT_JS.*$", "").replaceAll("(?m)^export\\s+", "");
            if (!js.contains("function assistantReply(")) return null;
            // Every switch Abe knows, from this app's own copy, for pages from a server that doesn't have the list yet.
            String idx = "";
            try (java.io.InputStream in2 = Dash.open(this, "search-index.js")) {
                java.io.ByteArrayOutputStream o2 = new java.io.ByteArrayOutputStream();
                for (int n; (n = in2.read(b)) > 0; ) o2.write(b, 0, n);
                idx = o2.toString("UTF-8").replaceAll("(?m)^export\\s+", "");
            } catch (Exception ignored) { }
            // How Abe weighs what was said against each setting (trained; scripts/train-abe.mjs).
            String model = "var ABE_MODEL={};";
            try (java.io.InputStream in3 = Dash.open(this, "abe-model.js")) {
                java.io.ByteArrayOutputStream o3 = new java.io.ByteArrayOutputStream();
                for (int n; (n = in3.read(b)) > 0; ) o3.write(b, 0, n);
                model = o3.toString("UTF-8").replaceAll("(?m)^export\\s+", "");
            } catch (Exception ignored) { }
            String finder = idx.contains("SETTINGS_SWITCHES") ? "(function(){" + idx + "\n" + model
                    + "\nwindow.__abeCatalog={index:SETTINGS_INDEX,switches:SETTINGS_SWITCHES,choices:typeof SETTINGS_CHOICES!=='undefined'?SETTINGS_CHOICES:[],model:ABE_MODEL};"
                    + "\nvar d={};SETTINGS_INDEX.forEach(function(e){d[e[0]+'|'+e[1]+'|'+e[2]]=e[3]||''});"
                    + "window.__abeFindSwitches=function(q){if(typeof fuzzyScore!=='function')return [];var syn=typeof FUZZY_SYN!=='undefined'?FUZZY_SYN:undefined;"
                    + "return SETTINGS_SWITCHES.map(function(e){var x=d[e[0]+'|'+e[1]+'|'+e[2]]||'';return {t:e[0],g:e[1],s:e[2],on:e[3],off:e[4],card:e[5]||'',"
                    + "sc:Math.max(fuzzyScore(q,e[0],syn),e[5]?0.97*fuzzyScore(q,e[5]+' '+e[0],syn):0,x?0.8*fuzzyScore(q,e[0]+' '+x,syn):0)}})"
                    + ".filter(function(x){return x.sc>=0.55}).sort(function(a,b){return b.sc-a.sc||a.t.length-b.t.length}).slice(0,6)};})();" : "";
            ownAbe = finder + "if(typeof assistantReply==='function'){" + "window.assistantReply=(function(){" + js + "\nreturn assistantReply;})();}";
            return ownAbe;
        } catch (Exception e) {
            return null;
        }
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private void openLocal(String why) {
        if (isFinishing()) return;
        if (!Dash.ready(this)) { // not fetched yet, or this phone could not prove that its LockGuard is ours
            classic(null);
            return;
        }
        if (why != null) Say.it(this, why, true);
        if (web != null) {
            web.destroy();
            web = null;
        }
        origin = WebAssets.ORIGIN;
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportMultipleWindows(false);
        s.setUserAgentString(s.getUserAgentString() + " LGPanel/" + key);
        desktop(s);
        web.addJavascriptInterface(new Bridge(), "LockGuardApp");
        web.addJavascriptInterface(new LocalBridge(this, new LocalBridge.Events() {
            @Override
            public void ready() {
            }

            @Override
            public void failed(String why) {
                // Never stuck: the phone's own built-in screen opens instead.
                runOnUiThread(() -> classic("The settings could not open here: the phone's own screen opened instead."));
            }

            @Override
            public void reply(String id, String json) {
            }
        }), "LockGuardLocal");
        web.setWebChromeClient(new WebChromeClient());
        final android.content.Context app = getApplicationContext();
        web.setWebViewClient(new WebViewClient() {
            @Override
            public android.webkit.WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                return WebAssets.answer(app, req);
            }

            @Override
            public void onPageStarted(WebView view, String u, android.graphics.Bitmap icon) {
            }

            @Override
            public void onPageFinished(WebView view, String u) {
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri to = req.getUrl();
                return !(WebAssets.ORIGIN.equals(to.getScheme() + "://" + to.getAuthority()));
            }
        });
        setContentView(web);
        web.loadUrl(WebAssets.ORIGIN + "/web/panel.html");
        // The phone reports to the built-in copy right away (battery, Wi-Fi, apps), so the screen is up to date.
        if (Agent.standalone(this)) AgentService.requestSync();
        else AgentService.requestLocalApply();
    }

    /** The phone's own built-in Administrator screen (works with no internet; also has what only the phone can do). */
    private void classic(String why) {
        if (why != null) Say.it(this, why, true);
        startActivity(new Intent(this, AdminActivity.class));
        finish();
    }

    private boolean unlocked() {
        if (Agent.phoneAdminLocked(this)) { // switched off on the dashboard, maybe while it was open here
            finish();
            return false;
        }
        if (System.currentTimeMillis() > Agent.prefs(this).getLong("adminUntil", 0)) {
            Say.it(this, "Enter the master code again.", true);
            finish();
            return false;
        }
        return true;
    }

    @Override
    public void onUserInteraction() {
        super.onUserInteraction();
        // Ten more minutes from each touch (the old screen closed ten minutes after the code, even mid-use).
        if (System.currentTimeMillis() < Agent.prefs(this).getLong("adminUntil", 0))
            Agent.prefs(this).edit().putLong("adminUntil", System.currentTimeMillis() + 10 * 60 * 1000).apply();
    }

    @Override
    protected void onResume() {
        super.onResume();
        unlocked();
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        // Signed out when the screen closes: the cookie goes, and without this screen's secret it was useless anyway.
        if (origin != null) {
            CookieManager cm = CookieManager.getInstance();
            cm.setCookie(origin, "sess=; Max-Age=0; Path=/");
            cm.flush();
        }
        if (web != null) {
            web.removeJavascriptInterface("LockGuardApp");
            web.destroy();
        }
        super.onDestroy();
    }

    /** What the dashboard page can ask of the app when it runs in here (it shows extra buttons only then). */
    private final class Bridge {
        @JavascriptInterface
        public void close() {
            runOnUiThread(PanelActivity.this::finish);
        }

        /** Abe's "install chess": the phone searches Google Play and hands the matches back to the page (window.__abeStore). */
        @JavascriptInterface
        public void searchStore(String query, String cb) {
            final String q = query == null ? "" : query.trim();
            final String id = cb == null ? "" : cb.replaceAll("[^A-Za-z0-9_]", "");
            new Thread(() -> {
                org.json.JSONArray out = new org.json.JSONArray();
                String err = "";
                try {
                    for (PlayAnon.StoreApp a : StoreClient.search(PanelActivity.this, q)) {
                        if (a == null || a.pkg.isEmpty()) continue;
                        JSONObject o = new JSONObject();
                        o.put("pkg", a.pkg).put("name", a.name).put("dev", a.developer).put("icon", a.iconUrl)
                                .put("rating", a.rating).put("age", a.ageRating).put("downloads", a.downloads)
                                .put("free", a.free).put("installed", installed(a.pkg));
                        out.put(o);
                        if (out.length() >= 7) break;
                    }
                } catch (Exception e) {
                    err = e.getMessage() == null ? "Google Play did not answer" : e.getMessage();
                }
                final String js = "window.__abeStore&&window.__abeStore(" + JSONObject.quote(id) + "," + out + "," + JSONObject.quote(err) + ")";
                runOnUiThread(() -> { if (web != null) web.evaluateJavascript(js, null); });
            }, "abe-store").start();
        }

        /**
         * Abe reading a web page or a web search, on the phone itself (not the Pi): the page's raw text is handed back
         * to the page (window.__abeFetched), where Abe reads and judges it. Public addresses only (PageCheck).
         */
        @JavascriptInterface
        public void abeFetch(String url, String cb) {
            final String u = url == null ? "" : url.trim();
            final String id = cb == null ? "" : cb.replaceAll("[^A-Za-z0-9_]", "");
            new Thread(() -> {
                String text = u.startsWith("http") ? PageCheck.fetch(u, 400_000) : "";
                final String js = "window.__abeFetched&&window.__abeFetched(" + JSONObject.quote(id) + "," + JSONObject.quote(text) + ")";
                runOnUiThread(() -> { if (web != null) web.evaluateJavascript(js, null); });
            }, "abe-fetch").start();
        }

        /**
         * A language model on this phone (Gemini Nano when the phone has it, else the optional Abe AI app): reword a sentence Abe's rules didn't
         * understand into plain commands. Answers window.__abeAi(cb, {text, ms, model} | {error}).
         * Abe AI only answers apps signed with LockGuard's key.
         */
        @JavascriptInterface
        public void abeAiRewrite(String text, String apps, String cb) {
            final String id = cb == null ? "" : cb.replaceAll("[^A-Za-z0-9_]", "");
            final String said = text == null ? "" : text;
            // "apps ## settings": the names the model may use.
            final String[] names = (apps == null ? "" : apps).split("##", 2);
            final String list = names[0].trim(), settings = names.length > 1 ? names[1].trim() : "";
            new Thread(() -> {
                JSONObject o = new JSONObject();
                try {
                    String nano = NanoBrain.state(PanelActivity.this);
                    if ("ready".equals(nano)) {
                        long began = System.currentTimeMillis();
                        try {
                            o.put("text", NanoBrain.rewrite(said, list.length() > 4000 ? list.substring(0, 4000) : list, settings.length() > 3000 ? settings.substring(0, 3000) : settings));
                            o.put("ms", System.currentTimeMillis() - began);
                            o.put("model", "Gemini Nano");
                            answerAbe(id, o);
                            return;
                        } catch (Exception busy) {
                            o = new JSONObject(); // the Abe AI app, if it is here, answers instead
                        }
                    }
                    Bundle ex = new Bundle();
                    ex.putString("apps", list.length() > 4000 ? list.substring(0, 4000) : list);
                    Bundle b = getContentResolver().call(Uri.parse("content://com.familymdm.abeai.brain"), "rewrite", said, ex);
                    if (b == null) o.put("error", nano != null ? "nano-soon" : "not-installed");
                    else {
                        if (b.getString("error") != null) o.put("error", b.getString("error"));
                        o.put("text", b.getString("text", ""));
                        o.put("ms", b.getLong("ms", 0));
                        o.put("model", b.getString("model", ""));
                    }
                } catch (Throwable t) {
                    try { o.put("error", NanoBrain.state(PanelActivity.this) != null ? "nano-soon" : "not-installed"); } catch (Exception ignored) {}
                }
                answerAbe(id, o);
            }, "abe-ai").start();
        }

        private void answerAbe(String id, JSONObject o) {
            final String js = "window.__abeAi&&window.__abeAi(" + JSONObject.quote(id) + "," + o + ")";
            runOnUiThread(() -> { if (web != null) web.evaluateJavascript(js, null); });
        }

        /** The phone's own screen: recovery code, master code, emergency unlock, transfer owner, Settings menu learning. */
        @JavascriptInterface
        public void phoneScreen() {
            runOnUiThread(() -> {
                if (unlocked()) startActivity(new Intent(PanelActivity.this, AdminActivity.class));
            });
        }
    }

    private boolean installed(String pkg) {
        try { getPackageManager().getPackageInfo(pkg, 0); return true; } catch (Exception e) { return false; }
    }

    private static String randomHex(int bytes) {
        byte[] b = new byte[bytes];
        new SecureRandom().nextBytes(b);
        StringBuilder sb = new StringBuilder();
        for (byte x : b) sb.append(String.format("%02x", x));
        return sb.toString();
    }

    private static String sha256(String s) throws Exception {
        byte[] d = MessageDigest.getInstance("SHA-256").digest(s.getBytes("UTF-8"));
        StringBuilder sb = new StringBuilder();
        for (byte x : d) sb.append(String.format("%02x", x));
        return sb.toString();
    }
}
